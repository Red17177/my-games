/* =========================================================
   雷霆摔车王 (Thunder Crash) — 主循环、双键输入、受难计分、慢动作与榜单接入
   挂载：window.TCGame
   规范：纯原生 JS，严禁 ES Module，60FPS 固定步长与切后台休眠保护
   ========================================================= */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'thunder_crash_records_v1';
  var GAME_ID = 'thunder-crash';
  var RIDER_CENTER_PROP = 'com';

  var HITSTOP_DURATION = 0.06;
  var HITSTOP_COOLDOWN = 0.45;
  var SLOWMO_SCALE = 0.24;
  var SLOWMO_DURATION = 0.55;
  var SLOWMO_COOLDOWN = 1.95;
  var SETTLE_WAIT_SEC = 7.0;
  var SETTLE_COUNTDOWN_SHOW_SEC = 1.5;
  var SETTLE_RIDER_SPEED_THRESHOLD = 28;
  var SETTLE_BIKE_SPEED_THRESHOLD = 26;
  var SETTLE_BIKE_OMEGA_THRESHOLD = 0.9;
  var END_ROUND_LOCK_SEC = 0.9;
  var END_ROUND_KEY_MIN_SEC = 1.2;
  var RIDER_CORE_NODES = ['head', 'neck', 'hip', 'elbowL', 'elbowR', 'kneeL', 'kneeR'];

  var FIXED_DT = 1 / 60;
  var MAX_FRAME_DT = 0.05;
  var MAX_SIM_STEPS = 5;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function hypot(x, y) {
    return Math.sqrt(x * x + y * y);
  }

  function getRiderCenter(rider) {
    if (!rider) return null;
    return rider[RIDER_CENTER_PROP] || null;
  }

  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function isMobileDevice() {
    if (typeof navigator === 'undefined') return false;
    var ua = navigator.userAgent || '';
    var coarse = typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    return coarse || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  }

  function formatInt(n) {
    var val = Math.max(0, Math.round(Number(n) || 0));
    return String(val).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function extractDataUrl(res) {
    if (typeof res === 'string' && res.indexOf('data:image/') === 0) {
      return res;
    }
    if (res && typeof res === 'object') {
      if (typeof res.dataUrl === 'string' && res.dataUrl.indexOf('data:image/') === 0) {
        return res.dataUrl;
      }
      if (typeof res.src === 'string' && res.src.indexOf('data:image/') === 0) {
        return res.src;
      }
      if (typeof res.url === 'string' && res.url.indexOf('data:image/') === 0) {
        return res.url;
      }
    }
    return '';
  }

  function normalizePartName(part) {
    if (!part) return 'torso';
    var p = String(part);
    if (p === 'head') return 'head';
    if (p === 'neck') return 'neck';
    if (p === 'hip') return 'pelvis';
    if (p === 'elbowL' || p === 'elbowR') return 'elbow';
    if (p === 'handL' || p === 'handR') return 'hand';
    if (p === 'kneeL' || p === 'kneeR') return 'knee';
    if (p === 'footL' || p === 'footR') return 'foot';
    return p.toLowerCase();
  }

  function getPartLabel(part) {
    var norm = normalizePartName(part);
    switch (norm) {
      case 'head': return '爆头撞击';
      case 'neck': return '折颈重创';
      case 'pelvis': return '尾椎重摔';
      case 'elbow': return '肘部刮擦';
      case 'hand': return '撑地挫伤';
      case 'knee': return '膝盖磕碰';
      case 'foot': return '脚踝扭伤';
      default: return '躯干重击';
    }
  }

  // -------------------- 独立本地纪录存储（严禁回传旧缓存） --------------------
  function createEmptyRecords() {
    return {
      version: 1,
      lastMapId: 'rooftop',
      bestScore: 0,
      bestByMap: {
        rooftop: 0,
        quarry: 0,
        freight: 0,
        trampoline: 0,
        boulder: 0
      },
      runs: []
    };
  }

  function loadRecords() {
    var base = createEmptyRecords();
    try {
      if (!global.localStorage) return base;
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return base;
      if (typeof parsed.lastMapId === 'string' && parsed.lastMapId) {
        base.lastMapId = parsed.lastMapId;
      }
      if (typeof parsed.bestScore === 'number' && isFinite(parsed.bestScore)) {
        base.bestScore = Math.max(0, Math.floor(parsed.bestScore));
      }
      if (parsed.bestByMap && typeof parsed.bestByMap === 'object') {
        var keys = Object.keys(parsed.bestByMap);
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          var val = Number(parsed.bestByMap[k]);
          if (isFinite(val) && val > 0) {
            base.bestByMap[k] = Math.floor(val);
          }
        }
      }
      if (Array.isArray(parsed.runs)) {
        base.runs = parsed.runs.slice(0, 15);
      }
    } catch (_err) {
      return base;
    }
    return base;
  }

  function saveRecords(rec) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(rec));
      }
    } catch (_err) {
      // 忽略隐私模式或配额异常
    }
  }

  // -------------------- 主游戏控制器 --------------------
  function createGameController() {
    var dom = {};
    var canvas = null;
    var ctx = null;
    var renderer = null;

    var records = loadRecords();
    var currentMapId = records.lastMapId || 'rooftop';
    var currentMap = null;
    var world = null;

    var phase = 'menu'; // 'menu' | 'ride' | 'ragdoll' | 'result'
    var running = false;
    var rafId = 0;
    var lastFrameMs = 0;
    var accumulator = 0;
    var isHidden = false;
    var initialized = false;

    // 移动端横屏状态（支持原生 orientation.lock + CSS 90° 虚拟横屏双保险）
    var virtualLandscape = false;
    var nativeLandscapeLocked = false;
    var tipDismissed = false;
    var resizeTimer1 = 0;
    var resizeTimer2 = 0;

    // 严格 2 键输入源（键盘 / PC 鼠标 / 触屏多指独立 Set 追踪）
    var inputState = {
      key1Key: false,
      key1Mouse: false,
      key2Key: false,
      key2Mouse: false,
      leftPointers: new Set(),
      rightPointers: new Set(),
      mouseLeftPointers: new Set(),
      mouseRightPointers: new Set()
    };

    // 局内计分与状态机
    var run = null;

    // 顿帧、慢动作、爆炸镜头拉远与抖动
    var hitStopTimer = 0;
    var hitStopCooldown = 0;
    var pendingSlowMoDuration = 0;
    var slowMoTimer = 0;
    var slowMoCooldown = 0;
    var blastCameraTimer = 0;
    var camZoomMult = 1.0;
    var lastAppliedCamZoomMult = 1.0;
    var shakeIntensity = 0;
    var simTime = 0;

    // 浮动弹窗（世界坐标，供 TCRenderer 渲染或在降级模式绘制）
    var popups = [];
    var pendingPolaroid = null;
    var lastShutterMs = 0;

    // HUD 脏检查缓存，避免 60FPS 重复写 DOM
    var hudCache = {
      score: -1,
      combo: -1,
      comboClass: '',
      comboBarPct: -1,
      highlightMultText: '',
      highlightMultVisible: false,
      highlightMultClass: '',
      encoreVisible: false,
      encoreText: '',
      touchPhase: '',
      leftLabel: '',
      endRoundLocked: false,
      leftPressed: false,
      rightPressed: false,
      chargeState: '',
      chargeWidth: ''
    };

    function getConfig() {
      return global.TCConfig || null;
    }

    function getAudio() {
      return global.TCAudio || null;
    }

    function getScoringConfig() {
      var cfg = getConfig();
      var sc = cfg && cfg.SCORING ? cfg.SCORING : {};
      var bonus = sc.BONUS || {};
      var comboCfg = sc.COMBO || {};
      var mats = sc.MATERIAL_MULTIPLIERS || {};
      var blastMults = (Array.isArray(bonus.MULTI_BLAST_MULTS) && bonus.MULTI_BLAST_MULTS.length)
        ? bonus.MULTI_BLAST_MULTS
        : [1.0, 1.5, 2.0, 2.5];
      return {
        minImpactSpeed: typeof sc.MIN_IMPACT_SPEED === 'number' ? sc.MIN_IMPACT_SPEED : 110,
        baseSpeedFactor: typeof sc.BASE_SPEED_FACTOR === 'number' ? sc.BASE_SPEED_FACTOR : 1.35,
        boneCrackSpeed: typeof sc.BONE_CRACK_SPEED === 'number' ? sc.BONE_CRACK_SPEED : 315,
        heavyImpactSpeed: typeof sc.HEAVY_IMPACT_SPEED === 'number' ? sc.HEAVY_IMPACT_SPEED : 380,
        limbSlowMoSpeed: typeof sc.LIMB_SLOWMO_SPEED === 'number'
          ? sc.LIMB_SLOWMO_SPEED
          : (typeof sc.limbSlowMoSpeed === 'number' ? sc.limbSlowMoSpeed : 580),
        hitCooldownPerPart: typeof sc.HIT_COOLDOWN_PER_PART === 'number' ? sc.HIT_COOLDOWN_PER_PART : 0.14,
        materials: {
          concrete: typeof mats.concrete === 'number' ? mats.concrete : 1.0,
          metal: typeof mats.metal === 'number' ? mats.metal : 1.25,
          wood: typeof mats.wood === 'number' ? mats.wood : 0.95,
          glass: typeof mats.glass === 'number' ? mats.glass : 1.35,
          barrel: typeof mats.barrel === 'number' ? mats.barrel : 1.3,
          sharp: typeof mats.sharp === 'number' ? mats.sharp : 1.65,
          bike: typeof mats.bike === 'number' ? mats.bike : 1.4,
          trampoline: typeof mats.trampoline === 'number' ? mats.trampoline : 1.1,
          boulder: typeof mats.boulder === 'number' ? mats.boulder : 1.25,
          explosion: 1.5
        },
        bonus: {
          sharpCrit: typeof bonus.SHARP_CRIT === 'number' ? bonus.SHARP_CRIT : 1800,
          bikeFollowup: typeof bonus.BIKE_FOLLOWUP === 'number' ? bonus.BIKE_FOLLOWUP : 3000,
          chainObject: Math.max(1200, typeof bonus.CHAIN_OBJECT === 'number' ? bonus.CHAIN_OBJECT : 1200),
          woodShatter: typeof bonus.WOOD_SHATTER === 'number' ? Math.max(500, bonus.WOOD_SHATTER) : 500,
          glassShatter: typeof bonus.GLASS_SHATTER === 'number' ? bonus.GLASS_SHATTER : 1800,
          glassStreakWindow: typeof bonus.GLASS_STREAK_WINDOW === 'number' ? bonus.GLASS_STREAK_WINDOW : 1.5,
          glassStreakStep: typeof bonus.GLASS_STREAK_STEP === 'number' ? bonus.GLASS_STREAK_STEP : 900,
          barrelExplode: typeof bonus.BARREL_EXPLODE === 'number' ? Math.max(2800, bonus.BARREL_EXPLODE) : 2800,
          mutualExplosion: typeof bonus.MUTUAL_EXPLOSION === 'number' ? Math.max(6000, bonus.MUTUAL_EXPLOSION) : 6000,
          multiBlastWindow: typeof bonus.MULTI_BLAST_WINDOW === 'number' ? bonus.MULTI_BLAST_WINDOW : 2.5,
          multiBlastStepBonus: typeof bonus.MULTI_BLAST_STEP_BONUS === 'number' ? bonus.MULTI_BLAST_STEP_BONUS : 4000,
          multiBlastMults: blastMults
        },
        comboWindow: typeof comboCfg.WINDOW === 'number' ? comboCfg.WINDOW : 1.3,
        comboMin: typeof comboCfg.MIN_MULT === 'number' ? comboCfg.MIN_MULT : 1,
        comboMax: typeof comboCfg.MAX_MULT === 'number' ? comboCfg.MAX_MULT : 8
      };
    }

    function getHighlightConfig() {
      var cfg = getConfig();
      var hl = cfg && cfg.HIGHLIGHTS ? cfg.HIGHLIGHTS : {};
      var p = hl.PARAMS || {};
      var defaultMultTable = {
        aerial_fireworks: [0.45, 0.18, 0.08],
        double_crush: [0.35, 0.14, 0.06],
        midair_reunion: [0.30, 0.12, 0.05],
        revive_ambush: [0.22, 0.10, 0.04],
        multi_spin_slam: [0.08],
        pinball_bounce: [0.08],
        glass_chain: [0.08]
      };
      var defaultMeta = {
        aerial_fireworks: { tier: 'T0', name: '空中放烟花' },
        double_crush: { tier: 'T0', name: '双层夹击' },
        midair_reunion: { tier: 'T1', name: '天命重逢' },
        revive_ambush: { tier: 'T1', name: '诈尸补刀' },
        multi_spin_slam: { tier: 'T2', name: '人形电风扇' },
        pinball_bounce: { tier: 'T2', name: '滚筒洗衣机' },
        glass_chain: { tier: 'T2', name: '破窗速通' }
      };
      var pinBonuses = (Array.isArray(p.PINBALL_BONUSES) && p.PINBALL_BONUSES.length >= 2)
        ? p.PINBALL_BONUSES
        : [600, 200];
      var pinSteps = (Array.isArray(p.PINBALL_COMBO_STEPS) && p.PINBALL_COMBO_STEPS.length >= 2)
        ? p.PINBALL_COMBO_STEPS
        : [2, 1];
      return {
        maxGlobalMult: typeof hl.MAX_GLOBAL_MULT === 'number' ? hl.MAX_GLOBAL_MULT : 2.60,
        multTable: hl.MULT_TABLE || defaultMultTable,
        meta: hl.META || defaultMeta,
        defaultMeta: defaultMeta,
        midairCritMatMult: typeof p.MIDAIR_CRIT_MAT_MULT === 'number' ? p.MIDAIR_CRIT_MAT_MULT : 1.85,
        fireworksCritMatMult: typeof p.FIREWORKS_CRIT_MAT_MULT === 'number' ? p.FIREWORKS_CRIT_MAT_MULT : 2.20,
        doubleCrushMaxMergedSpeed: typeof p.DOUBLE_CRUSH_MAX_MERGED_SPEED === 'number' ? p.DOUBLE_CRUSH_MAX_MERGED_SPEED : 1800,
        encoreDuration: typeof p.ENCORE_DURATION === 'number' ? p.ENCORE_DURATION : 3.5,
        encoreComboRatio: typeof p.ENCORE_COMBO_RATIO === 'number' ? p.ENCORE_COMBO_RATIO : 0.65,
        encoreLocalMult: typeof p.ENCORE_LOCAL_MULT === 'number' ? p.ENCORE_LOCAL_MULT : 1.25,
        spinMultMax: typeof p.SPIN_MULT_MAX === 'number' ? p.SPIN_MULT_MAX : 2.60,
        pinballBonuses: pinBonuses,
        pinballComboSteps: pinSteps,
        shatterMomentumSec: typeof p.SHATTER_MOMENTUM_SEC === 'number' ? p.SHATTER_MOMENTUM_SEC : 1.6,
        shatterMomentumBase: typeof p.SHATTER_MOMENTUM_BASE === 'number' ? p.SHATTER_MOMENTUM_BASE : 1.15,
        shatterMomentumStep: typeof p.SHATTER_MOMENTUM_STEP === 'number' ? p.SHATTER_MOMENTUM_STEP : 0.10,
        shatterMomentumMax: typeof p.SHATTER_MOMENTUM_MAX === 'number' ? p.SHATTER_MOMENTUM_MAX : 1.45,
        shatterHardHitSpeed: typeof p.SHATTER_HARD_HIT_SPEED === 'number' ? p.SHATTER_HARD_HIT_SPEED : 180
      };
    }

    function createFreshRunStats() {
      return {
        scoringActive: false,
        rawScore: 0,
        score: 0,
        highlightMult: 1.0,
        highlightCounts: {},
        highlightOrder: [],
        highlightHighestTier: '',
        encoreTimer: 0,
        shatterMomentumTimer: 0,
        shatterMomentumMult: 1.0,
        breakableChainCount: 0,
        breakableChainTimer: 0,
        combo: 1,
        maxCombo: 1,
        comboTimer: 0,
        hitCount: 0,
        concreteHits: 0,
        metalHits: 0,
        glassBroken: 0,
        woodBroken: 0,
        sharpCrits: 0,
        bikeFollowups: 0,
        chainHits: 0,
        explosionsHit: 0,
        explosionsTriggered: 0,
        blastChainCount: 0,
        blastChainTimer: 0,
        glassChainCount: 0,
        glassChainTimer: 0,
        shoeLostL: false,
        shoeLostR: false,
        mutualExplosion: false,
        overloadEject: false,
        perfectEject: false,
        resonantEject: false,
        twitchCount: 0,
        chainBonus: 0,
        bikeBonus: 0,
        specialBonus: 0,
        postEjectTime: 0,
        settleTimer: 0,
        settled: false,
        // 防误触：跳车后前 0.9s 锁定，且左键需松开后重新按下（fresh press）才触发结束本轮
      endRoundArmed: false,
      endRoundLeftDown: false,
      endRoundKeyDown: false,
      endRoundCanvasDown: false,
      endRoundCooldown: 0,
      lastHitFeedText: '',
      lastHitFeedAt: -999,
      wasChargingAudio: false,
        bikeFollowupCd: 0,
        movableBonusCd: {},
        partScoreCd: {},
        peakMoment: {
          score: 0,
          dataUrl: '',
          caption: '',
          x: 0,
          y: 0
        }
      };
    }

    // -------------------- 安全音频唤醒 --------------------
    function safeUnlockAudio() {
      try {
        var audio = getAudio();
        if (audio && typeof audio.unlock === 'function') {
          var res = audio.unlock();
          if (res && typeof res.catch === 'function') {
            res.catch(function () { /* 忽略移动端手势限制 */ });
          }
        }
      } catch (_err) {
        // 绝不因音频上下文限制抛错中断按键逻辑
      }
    }

    // -------------------- 输入汇总 --------------------
    function getActiveInput() {
      if (phase !== 'ride' && phase !== 'ragdoll') {
        return { throttle: false, charge: false };
      }
      var key1 = inputState.key1Key || inputState.key1Mouse || inputState.mouseLeftPointers.size > 0 || inputState.leftPointers.size > 0;
      var key2 = inputState.key2Key || inputState.key2Mouse || inputState.mouseRightPointers.size > 0 || inputState.rightPointers.size > 0;
      return {
        throttle: Boolean(key1),
        charge: Boolean(key2)
      };
    }

    function clearAllInputs() {
      inputState.key1Key = false;
      inputState.key1Mouse = false;
      inputState.key2Key = false;
      inputState.key2Mouse = false;
      inputState.leftPointers.clear();
      inputState.rightPointers.clear();
      inputState.mouseLeftPointers.clear();
      inputState.mouseRightPointers.clear();
      if (dom.btnTouchLeft) dom.btnTouchLeft.classList.remove('is-pressed');
      if (dom.btnTouchRight) dom.btnTouchRight.classList.remove('is-pressed');
      hudCache.leftPressed = false;
      hudCache.rightPressed = false;
    }

    // -------------------- 渲染器适配层 --------------------
    function initRenderer() {
      if (!canvas) return;
      ctx = canvas.getContext('2d');
      var R = global.TCRenderer;
      if (!R) {
        renderer = null;
        return;
      }

      try {
        if (typeof R.createRenderer === 'function') {
          renderer = R.createRenderer(canvas, { skipInitialResize: true });
        } else if (typeof R.create === 'function') {
          renderer = R.create(canvas, getConfig());
        } else if (typeof R === 'function') {
          renderer = new R(canvas, getConfig());
        } else if (typeof R === 'object') {
          renderer = R;
          if (typeof renderer.init === 'function') {
            renderer.init(canvas, getConfig());
          }
        }
      } catch (_err) {
        renderer = null;
      }
    }

    function getStageCssSize() {
      var vw = Math.max(1, Math.round(global.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 960));
      var vh = Math.max(1, Math.round(global.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 540));

      // 优先读取未受 transform 旋转影响的真实布局宽高 clientWidth / clientHeight
      var host = dom.appShell || canvas;
      var cw = host && host.clientWidth ? Math.round(host.clientWidth) : 0;
      var ch = host && host.clientHeight ? Math.round(host.clientHeight) : 0;

      if (cw >= 120 && ch >= 120) {
        return { width: cw, height: ch };
      }
      if (virtualLandscape) {
        return { width: Math.max(vw, vh), height: Math.min(vw, vh) };
      }
      return { width: vw, height: vh };
    }

    function resizeCanvas() {
      if (!canvas) return;
      var cfg = getConfig();
      var maxDpr = isMobileDevice()
        ? Math.min(2, (cfg && cfg.CANVAS && cfg.CANVAS.MAX_DPR_MOBILE) ? cfg.CANVAS.MAX_DPR_MOBILE : 1.5)
        : Math.min(2, (cfg && cfg.CANVAS && cfg.CANVAS.MAX_DPR_DESKTOP) ? cfg.CANVAS.MAX_DPR_DESKTOP : 2);
      var dpr = clamp(global.devicePixelRatio || 1, 1, maxDpr);
      var size = getStageCssSize();
      var cssW = Math.max(240, size.width);
      var cssH = Math.max(200, size.height);

      if (renderer && typeof renderer.resize === 'function') {
        try {
          renderer.resize(cssW, cssH, dpr);
          if (world) {
            renderFrame(0, 0, []);
          }
          return;
        } catch (_err) {
          // 降级到默认尺寸适配
        }
      }

      var targetW = Math.max(1, Math.round(cssW * dpr));
      var targetH = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      if (world) {
        renderFrame(0, 0, []);
      }
    }

    function scheduleResizePass() {
      resizeCanvas();
      updateOrientationUI();
      if (resizeTimer1) {
        global.clearTimeout(resizeTimer1);
        resizeTimer1 = 0;
      }
      if (resizeTimer2) {
        global.clearTimeout(resizeTimer2);
        resizeTimer2 = 0;
      }
      resizeTimer1 = global.setTimeout(function () {
        resizeTimer1 = 0;
        resizeCanvas();
        updateOrientationUI();
      }, 120);
      resizeTimer2 = global.setTimeout(function () {
        resizeTimer2 = 0;
        resizeCanvas();
        updateOrientationUI();
      }, 350);
    }

    function notifyRendererMapReset() {
      if (!renderer) return;
      try {
        if (typeof renderer.reset === 'function') {
          renderer.reset(world);
        } else if (typeof renderer.setMap === 'function') {
          renderer.setMap(currentMap, world);
        }
      } catch (_err) {
        // noop
      }
    }

    function rendererHasPopupApi() {
      if (!renderer) return false;
      return typeof renderer.addPopup === 'function' ||
        typeof renderer.spawnPopup === 'function' ||
        typeof renderer.pushPopup === 'function' ||
        typeof renderer.addFloatingText === 'function';
    }

    function forwardPopupToRenderer(popup) {
      if (!renderer) return false;
      try {
        if (typeof renderer.addPopup === 'function') {
          renderer.addPopup(popup.text, popup.x, popup.y, popup.color, popup);
          return true;
        }
        if (typeof renderer.spawnPopup === 'function') {
          renderer.spawnPopup(popup);
          return true;
        }
        if (typeof renderer.pushPopup === 'function') {
          renderer.pushPopup(popup);
          return true;
        }
        if (typeof renderer.addFloatingText === 'function') {
          renderer.addFloatingText(
            popup.x,
            popup.y,
            popup.text,
            popup.kind || popup.color,
            { scale: popup.scale, life: popup.life }
          );
          return true;
        }
      } catch (_err) {
        return false;
      }
      return false;
    }

    function addShake(amount) {
      var val = Math.max(0, Number(amount) || 0);
      if (val > shakeIntensity) {
        shakeIntensity = Math.min(28, val);
      }
      if (!renderer) return;
      try {
        if (typeof renderer.triggerShake === 'function') {
          renderer.triggerShake(val, 0.22);
        } else if (typeof renderer.addShake === 'function') {
          renderer.addShake(val);
        } else if (typeof renderer.shake === 'function') {
          renderer.shake(val);
        }
      } catch (_err) {
        // noop
      }
    }

    function forwardEventToRenderer(ev) {
      if (!renderer) return;
      try {
        if (typeof renderer.onEvent === 'function') {
          renderer.onEvent(ev, world);
        } else if (typeof renderer.handleEvent === 'function') {
          renderer.handleEvent(ev, world);
        } else if (typeof renderer.pushEvent === 'function') {
          renderer.pushEvent(ev, world);
        }
      } catch (_err) {
        // noop
      }
    }

    function pushPopup(text, x, y, opts) {
      var o = opts || {};
      var center = getRiderCenter(world ? world.rider : null);
      var popup = {
        text: String(text || ''),
        x: Number(x) || (center ? center.x : 0),
        y: (Number(y) || (center ? center.y : 0)) - 14,
        vx: (Math.random() - 0.5) * 28,
        vy: o.big ? -78 : -54,
        color: o.color || '#f5c518',
        bg: o.bg || '#111317',
        scale: o.big ? 1.28 : 1.0,
        big: Boolean(o.big),
        kind: o.kind || 'score',
        life: o.duration || (o.big ? 1.35 : 0.92),
        maxLife: o.duration || (o.big ? 1.35 : 0.92)
      };
      if (forwardPopupToRenderer(popup)) {
        return;
      }
      popups.push(popup);
      if (popups.length > 26) {
        popups.shift();
      }
    }

    // -------------------- 播报栏与慢动作与拍立得抓拍 --------------------
    function pushHitFeedEntry(text, styleOrColor) {
      if (!text) return;
      var clean = String(text).replace(/^[【\[]+|[】\]]+$/g, '').trim();
      if (!clean) return;
      if (run && clean === run.lastHitFeedText && (simTime - run.lastHitFeedAt) < 0.18) {
        return;
      }
      if (run) {
        run.lastHitFeedText = clean;
        run.lastHitFeedAt = simTime;
      }
      if (renderer && typeof renderer.pushHitFeed === 'function') {
        try {
          renderer.pushHitFeed(clean, styleOrColor);
          return;
        } catch (_errFeed) {
          // 降级直写 #hitFeed
        }
      }
      if (dom.hitFeed && typeof document !== 'undefined') {
        while (dom.hitFeed.children.length >= 3 && dom.hitFeed.firstElementChild) {
          dom.hitFeed.removeChild(dom.hitFeed.firstElementChild);
        }
        var el = document.createElement('div');
        el.className = 'hit-feed-item';
        el.textContent = clean;
        dom.hitFeed.appendChild(el);
      }
    }

    function emitHighlightFxToRenderer(ev) {
      if (!renderer || !ev) return;
      try {
        if (typeof renderer.emitEventFX === 'function') {
          renderer.emitEventFX(ev, world, null);
        } else {
          forwardEventToRenderer(ev);
        }
      } catch (_err) {
        // noop
      }
    }

    function triggerSlowMo(reason, withHitStop) {
      var isExplosion = reason === 'mutual_explosion' ||
        reason === 'explosion' ||
        reason === 'explosion_hit' ||
        reason === 'blast_chain' ||
        reason === 'chain_explosion';
      var isHighlightPriority = reason === 'highlight_t0' || reason === 'highlight_t1';
      var wantHitStop = Boolean(withHitStop) ||
        isExplosion ||
        reason === 'highlight_t0' ||
        reason === 'bike_followup' ||
        reason === 'chain_heavy';

      if (slowMoCooldown > 0 && !isExplosion && !isHighlightPriority) {
        return false;
      }

      if (wantHitStop && (isExplosion || isHighlightPriority || hitStopCooldown <= 0)) {
        hitStopTimer = Math.max(hitStopTimer, HITSTOP_DURATION);
        hitStopCooldown = HITSTOP_COOLDOWN;
        pendingSlowMoDuration = Math.max(pendingSlowMoDuration, SLOWMO_DURATION);
        slowMoCooldown = SLOWMO_COOLDOWN;
        if (run) {
          run.settleTimer = 0;
        }
        return true;
      }

      slowMoTimer = Math.max(slowMoTimer, SLOWMO_DURATION);
      slowMoCooldown = SLOWMO_COOLDOWN;
      if (renderer && typeof renderer.triggerSlowMo === 'function') {
        try {
          renderer.triggerSlowMo(SLOWMO_DURATION, SLOWMO_SCALE);
        } catch (_err) {
          // noop
        }
      }
      return true;
    }

    function schedulePeakPolaroid(gain, x, y, caption, forcePriority) {
      if (!run) return;
      var effectiveScore = forcePriority ? Math.max(gain, run.peakMoment.score + 1) : gain;
      if (effectiveScore <= run.peakMoment.score) return;
      if (effectiveScore < 180 && !forcePriority) return;

      if (!pendingPolaroid || effectiveScore > pendingPolaroid.effectiveScore) {
        pendingPolaroid = {
          score: gain,
          effectiveScore: effectiveScore,
          x: x,
          y: y,
          caption: caption || 'PEAK IMPACT'
        };
      }
    }

    function fallbackCaptureCanvas() {
      if (!canvas || canvas.width <= 0 || canvas.height <= 0) return '';
      try {
        var outW = 480;
        var outH = 300;
        var off = document.createElement('canvas');
        off.width = outW;
        off.height = outH;
        var octx = off.getContext('2d');
        if (!octx) return '';

        var srcW = canvas.width;
        var srcH = canvas.height;
        var targetAspect = outW / outH;
        var srcAspect = srcW / srcH;
        var sx = 0;
        var sy = 0;
        var sw = srcW;
        var sh = srcH;
        if (srcAspect > targetAspect) {
          sw = srcH * targetAspect;
          sx = (srcW - sw) * 0.5;
        } else {
          sh = srcW / targetAspect;
          sy = (srcH - sh) * 0.5;
        }
        octx.fillStyle = '#111317';
        octx.fillRect(0, 0, outW, outH);
        octx.drawImage(canvas, sx, sy, sw, sh, 0, 0, outW, outH);
        return off.toDataURL('image/jpeg', 0.84);
      } catch (_err) {
        try {
          return canvas.toDataURL('image/png');
        } catch (_e2) {
          return '';
        }
      }
    }

    function capturePolaroidFrame(focusX, focusY, caption, gain) {
      var dataUrl = '';
      if (renderer && typeof renderer.capturePolaroid === 'function') {
        try {
          var sx = canvas ? canvas.clientWidth * 0.5 : 480;
          var sy = canvas ? canvas.clientHeight * 0.5 : 270;
          if (typeof renderer.worldToScreen === 'function' && typeof focusX === 'number' && typeof focusY === 'number') {
            var sp = renderer.worldToScreen(focusX, focusY);
            if (sp && isFinite(sp.x) && isFinite(sp.y)) {
              sx = sp.x;
              sy = sp.y;
            }
          }
          var res = renderer.capturePolaroid(canvas, sx, sy, {
            caption: caption || 'THUNDER CRASH // 事故高能瞬间',
            scoreText: gain ? ('+' + formatInt(gain)) : ''
          });
          dataUrl = extractDataUrl(res);
        } catch (_err) {
          dataUrl = '';
        }
      }
      if (!dataUrl) {
        dataUrl = fallbackCaptureCanvas();
      }
      return dataUrl;
    }

    function flushPendingPolaroid() {
      if (!pendingPolaroid || !run) return;
      var req = pendingPolaroid;
      pendingPolaroid = null;

      var url = capturePolaroidFrame(req.x, req.y, req.caption, req.score);
      if (url) {
        run.peakMoment.score = req.effectiveScore;
        run.peakMoment.dataUrl = url;
        run.peakMoment.caption = req.caption + ' · +' + formatInt(req.score);
        run.peakMoment.x = req.x;
        run.peakMoment.y = req.y;

        var audio = getAudio();
        var tNow = nowMs();
        if (audio && typeof audio.playCameraShutter === 'function' && (tNow - lastShutterMs > 700)) {
          lastShutterMs = tNow;
          audio.playCameraShutter();
        }
      }
    }

    // -------------------- 计分与物理事件消费 --------------------
    function bumpCombo(scCfg) {
      if (!run) return 1;
      if (run.comboTimer > 0) {
        run.combo = Math.min(scCfg.comboMax, run.combo + 1);
      } else {
        run.combo = scCfg.comboMin;
      }
      run.comboTimer = scCfg.comboWindow;
      if (run.combo > run.maxCombo) {
        run.maxCombo = run.combo;
      }
      var audio = getAudio();
      if (audio && run.combo >= 2 && typeof audio.playComboTick === 'function') {
        audio.playComboTick(run.combo);
      }
      return run.combo;
    }

    function recomputeFinalScore() {
      if (!run) return 0;
      run.score = Math.round(run.rawScore * run.highlightMult);
      return run.score;
    }

    function addScorePoints(points, category) {
      if (!run || !run.scoringActive) return 0;
      var hlCfg = getHighlightConfig();
      var scaled = Number(points) || 0;
      if (run.encoreTimer > 0) {
        scaled *= hlCfg.encoreLocalMult;
      }
      var add = Math.max(0, Math.round(scaled));
      if (add <= 0) return 0;
      run.rawScore += add;
      recomputeFinalScore();
      if (category === 'chain') {
        run.chainBonus += add;
      } else if (category === 'bike') {
        run.bikeBonus += add;
      } else if (category === 'special') {
        run.specialBonus += add;
      }
      return add;
    }

    function getHighlightMeta(id) {
      var hlCfg = getHighlightConfig();
      var key = String(id || '');
      var m = (hlCfg.meta && hlCfg.meta[key]) || (hlCfg.defaultMeta && hlCfg.defaultMeta[key]);
      if (m) {
        return { tier: String(m.tier || 'T2').toUpperCase(), name: String(m.name || key) };
      }
      return { tier: 'T2', name: key || '名场面' };
    }

    function getTierPriority(tier) {
      var t = String(tier || '').toUpperCase();
      if (t === 'T0') return 3;
      if (t === 'T1') return 2;
      if (t === 'T2') return 1;
      return 0;
    }

    function applyHighlightMult(id) {
      var hlCfg = getHighlightConfig();
      var key = String(id || '');
      var meta = getHighlightMeta(key);
      if (!run || !key) {
        return {
          id: key,
          tier: meta.tier,
          name: meta.name,
          count: 0,
          isFirst: false,
          delta: 0,
          mult: run ? run.highlightMult : 1.0,
          capped: false
        };
      }
      var prevCount = run.highlightCounts[key] || 0;
      run.highlightCounts[key] = prevCount + 1;
      if (prevCount === 0) {
        run.highlightOrder.push(key);
      }

      var table = hlCfg.multTable && hlCfg.multTable[key];
      var rawDelta = 0;
      if (Array.isArray(table) && prevCount < table.length) {
        rawDelta = Math.max(0, Number(table[prevCount]) || 0);
      }

      var beforeMult = run.highlightMult;
      var nextMult = Math.min(hlCfg.maxGlobalMult, Math.round((beforeMult + rawDelta) * 10000) / 10000);
      var appliedDelta = Math.max(0, Math.round((nextMult - beforeMult) * 10000) / 10000);
      run.highlightMult = nextMult;

      if (getTierPriority(meta.tier) > getTierPriority(run.highlightHighestTier)) {
        run.highlightHighestTier = meta.tier;
      }

      recomputeFinalScore();
      return {
        id: key,
        tier: meta.tier,
        name: meta.name,
        count: prevCount + 1,
        isFirst: prevCount === 0,
        delta: appliedDelta,
        mult: run.highlightMult,
        capped: run.highlightMult >= hlCfg.maxGlobalMult - 1e-6
      };
    }

    function getTotalHighlightTriggers() {
      if (!run || !run.highlightCounts) return 0;
      var keys = Object.keys(run.highlightCounts);
      var total = 0;
      for (var i = 0; i < keys.length; i++) {
        total += Number(run.highlightCounts[keys[i]]) || 0;
      }
      return total;
    }

    function resolveMovableMass(ev) {
      var mVal = Number(ev && ev.movableMass);
      if (isFinite(mVal) && mVal > 0) {
        return mVal < 16 ? (mVal * 12) : mVal;
      }
      if (world && Array.isArray(world.movables) && ev && ev.movableId !== undefined) {
        for (var idx = 0; idx < world.movables.length; idx++) {
          var mv = world.movables[idx];
          if (mv && mv.id === ev.movableId && typeof mv.mass === 'number' && mv.mass > 0) {
            return mv.mass < 16 ? (mv.mass * 12) : mv.mass;
          }
        }
      }
      var kind = ev && ev.kind ? String(ev.kind) : '';
      if (kind === 'boulder' || kind === 'container') return 120;
      if (kind === 'steel_beam' || kind === 'girder' || kind === 'minecart' || kind === 'pallet_swing') return 90;
      if (kind === 'barrel' || kind === 'cylinder') return 45;
      return 45;
    }

    function handlePhysicsEvents(events) {
      if (!events || !events.length || !run) return;
      var scCfg = getScoringConfig();
      var hlCfg = getHighlightConfig();
      var cfg = getConfig();
      var audio = getAudio();
      var stepHitBaseByPart = {};
      var lastStepHitBase = 0;

      for (var i = 0; i < events.length; i++) {
        var ev = events[i];
        if (!ev || !ev.type) continue;

        forwardEventToRenderer(ev);

        if (ev.type === 'shoe_lost') {
          var rawSide = String(ev.side || '').toLowerCase();
          var isBothShoe = Boolean(ev.both) || rawSide === 'both' || rawSide === 'lr' || rawSide === 'rl';
          var isLeftShoe = rawSide === 'l' || rawSide === 'left';
          var shoeFeedText = '';
          if (isBothShoe) {
            if (!run.shoeLostL || !run.shoeLostR) {
              run.shoeLostL = true;
              run.shoeLostR = true;
              shoeFeedText = '双鞋齐飞';
            }
          } else if (isLeftShoe) {
            if (!run.shoeLostL) {
              var hadRightShoe = run.shoeLostR;
              run.shoeLostL = true;
              shoeFeedText = hadRightShoe ? '双鞋齐飞' : '左鞋飞脱';
            }
          } else {
            if (!run.shoeLostR) {
              var hadLeftShoe = run.shoeLostL;
              run.shoeLostR = true;
              shoeFeedText = hadLeftShoe ? '双鞋齐飞' : '右鞋飞脱';
            }
          }
          if (shoeFeedText) {
            pushHitFeedEntry(shoeFeedText, 'normal');
          }
          continue;
        }

        if (ev.type === 'auto_eject_overload') {
          run.overloadEject = true;
          run.scoringActive = true;
          phase = 'ragdoll';
          addShake(11);
          pushPopup('过载强制弹飞！', ev.x, ev.y - 18, { color: '#ff2a2a', big: true });
          pushHitFeedEntry('过载强制弹飞', 'overload');
          continue;
        }

        if (ev.type === 'perfect_eject') {
          run.perfectEject = true;
          var perfLabel = ev.resonant ? '避震共振·黄金弹射！' : '黄金区完美弹射！';
          pushPopup(perfLabel, ev.x, ev.y - 26, {
            color: '#ffd426',
            big: true
          });
          pushHitFeedEntry(perfLabel, 'perfect');
          continue;
        }

        if (ev.type === 'eject') {
          run.scoringActive = true;
          phase = 'ragdoll';
          if (ev.resonant) run.resonantEject = true;
          if (ev.overload) run.overloadEject = true;
          if (ev.perfect) run.perfectEject = true;

          if (audio) {
            if (typeof audio.stopCharge === 'function') audio.stopCharge();
            if (typeof audio.stopEngine === 'function') audio.stopEngine();
            if (typeof audio.playEject === 'function') {
              audio.playEject(Boolean(ev.perfect), Boolean(ev.overload));
            }
          }
          run.wasChargingAudio = false;
          if (ev.reason === 'flip') {
            pushPopup('翻车甩飞！', ev.x, ev.y - 16, { color: '#f5c518', big: true });
            pushHitFeedEntry('翻车甩飞', 'gold');
          } else if (!ev.perfect && !ev.overload) {
            var ejLabel = ev.resonant ? '避震共振跳车！' : '弹射起飞！';
            pushPopup(ejLabel, ev.x, ev.y - 16, { color: '#ffffff' });
            pushHitFeedEntry(ejLabel, 'normal');
          }
          addShake(ev.perfect ? 9 : 6);
          continue;
        }

        if (ev.type === 'twitch') {
          run.twitchCount += 1;
          if (audio && typeof audio.playClick === 'function') {
            audio.playClick();
          }
          pushPopup('临死抽搐', ev.x, ev.y - 10, { color: '#f4f3ee', duration: 0.6 });
          pushHitFeedEntry('临死抽搐', 'normal');
          continue;
        }

        if (ev.type === 'bike_damage') {
          var bInt = clamp((Number(ev.damage) || 15) / 42, 0.3, 1.0);
          if (audio && typeof audio.playMetalClang === 'function') {
            audio.playMetalClang(bInt);
          }
          addShake(4 + bInt * 5);
          continue;
        }

        if (ev.type === 'trampoline_bounce') {
          var bounceSpd = Math.max(0, Number(ev.speed) || Number(ev.force) || Number(ev.impactSpeed) || 0);
          var bounceInt = typeof ev.intensity === 'number'
            ? clamp(ev.intensity, 0.25, 1.2)
            : clamp(bounceSpd > 0 ? bounceSpd / 520 : 0.72, 0.28, 1.15);
          if (audio) {
            if (typeof audio.playTrampolineBounce === 'function') {
              audio.playTrampolineBounce(bounceInt);
            } else if (typeof audio.playImpact === 'function') {
              audio.playImpact(bounceInt, false);
            }
          }
          addShake(clamp(bounceInt * 5.5, 2, 7));
          continue;
        }

        if (ev.type === 'cylinder_hiss') {
          if (audio && typeof audio.playSharpCrit === 'function') {
            audio.playSharpCrit(0.42);
          }
          pushPopup('高压泄漏！', ev.x, ev.y - 16, { color: '#ff2a2a', duration: 0.75 });
          pushHitFeedEntry('高压泄漏', 'chain');
          continue;
        }

        if (ev.type === 'breakable_shatter') {
          if (audio) {
            if (ev.material === 'glass') {
              if (typeof audio.playGlassShatter === 'function') {
                audio.playGlassShatter(0.95);
              } else if (typeof audio.playImpact === 'function') {
                audio.playImpact(0.8, false);
              }
            } else if (typeof audio.playWoodBreak === 'function') {
              audio.playWoodBreak(clamp((Number(ev.force) || 260) / 360, 0.55, 1.1));
            } else if (typeof audio.playImpact === 'function') {
              audio.playImpact(0.8, false);
            }
          }
          addShake(ev.material === 'glass' ? 6 : 5);

          // 严格锁定：跳车后才计分
          if (run.scoringActive) {
            if (ev.material === 'glass') {
              run.glassBroken += 1;
              if (run.glassChainTimer > 0) {
                run.glassChainCount += 1;
              } else {
                run.glassChainCount = 1;
              }
              run.glassChainTimer = scCfg.bonus.glassStreakWindow;
              var glassCombo = bumpCombo(scCfg);
              var glassStreakExtra = Math.max(0, run.glassChainCount - 1) * scCfg.bonus.glassStreakStep;
              var glassComboFactor = 1 + Math.max(0, glassCombo - 1) * 0.25;
              var rawGlassPts = Math.round((scCfg.bonus.glassShatter + glassStreakExtra) * glassComboFactor);
              var gPts = addScorePoints(rawGlassPts, 'chain');
              var glassPopupText = run.glassChainCount === 2
                ? ('【玻璃二连穿】 +' + gPts)
                : (run.glassChainCount === 3
                  ? ('【玻璃三连穿】 +' + gPts)
                  : (run.glassChainCount >= 4
                    ? ('【玻璃' + run.glassChainCount + '连穿】 +' + gPts)
                    : ('碎玻璃 +' + gPts)));
              var glassFeedText = run.glassChainCount === 2
                ? ('玻璃二连穿 +' + gPts)
                : (run.glassChainCount === 3
                  ? ('玻璃三连穿 +' + gPts)
                  : (run.glassChainCount >= 4
                    ? ('玻璃' + run.glassChainCount + '连穿 +' + gPts)
                    : ('玻璃大碎裂 +' + gPts)));
              pushPopup(glassPopupText, ev.x, ev.y, {
                color: run.glassChainCount >= 2 ? '#ffd426' : '#ffffff',
                big: run.glassChainCount >= 2,
                kind: 'chain'
              });
              pushHitFeedEntry(glassFeedText, 'chain');
              if (ev.large || (Number(ev.shards) || 0) >= 16 || run.glassChainCount >= 3) {
                triggerSlowMo('glass_shatter');
              }
              schedulePeakPolaroid(
                gPts,
                ev.x,
                ev.y,
                run.glassChainCount >= 2 ? ('玻璃' + run.glassChainCount + '连穿') : '玻璃爆裂',
                false
              );
            } else {
              run.woodBroken += 1;
              bumpCombo(scCfg);
              var wPts = addScorePoints(scCfg.bonus.woodShatter, 'chain');
              pushPopup('木板撞断 +' + wPts, ev.x, ev.y, { color: '#f5c518', kind: 'chain' });
              pushHitFeedEntry('木板撞断 +' + wPts, 'chain');
            }

            // 破窗速通 & 破势余威（对玻璃/木板统一计数，只增不削）
            if (run.breakableChainTimer > 0) {
              run.breakableChainCount += 1;
            } else {
              run.breakableChainCount = 1;
            }
            run.breakableChainTimer = scCfg.bonus.glassStreakWindow;

            if (run.breakableChainCount >= 2) {
              run.comboTimer = scCfg.comboWindow;
              run.shatterMomentumTimer = hlCfg.shatterMomentumSec;
              var momentumStep = Math.max(0, run.breakableChainCount - 2);
              run.shatterMomentumMult = Math.min(
                hlCfg.shatterMomentumMax,
                Math.round((hlCfg.shatterMomentumBase + momentumStep * hlCfg.shatterMomentumStep) * 100) / 100
              );
              if ((run.highlightCounts.glass_chain || 0) === 0) {
                var gcRes = applyHighlightMult('glass_chain');
                emitHighlightFxToRenderer({
                  type: 'highlight',
                  id: 'glass_chain',
                  tier: 'T2',
                  x: ev.x,
                  y: ev.y,
                  count: run.breakableChainCount
                });
                pushPopup('【' + gcRes.name + '】 ×' + gcRes.mult.toFixed(2), ev.x, ev.y - 24, {
                  color: '#7ae9ff',
                  big: true,
                  kind: 't2'
                });
                pushHitFeedEntry(
                  gcRes.name + ' ×' + gcRes.mult.toFixed(2) + ' · 破势×' + run.shatterMomentumMult.toFixed(2),
                  't2'
                );
              }
            }
          }
          continue;
        }

        if (ev.type === 'highlight') {
          if (!run.scoringActive) continue;
          var hlId = String(ev.id || ev.kind || '').toLowerCase();

          if (hlId === 'aerial_fireworks' || hlId === 'midair_reunion') {
            var isFireworks = hlId === 'aerial_fireworks';
            var relSpd = Math.max(Number(ev.relSpeed) || Number(ev.speed) || 0, scCfg.minImpactSpeed);
            var hlPart = String(ev.part || ev.bodyPart || 'torso');
            var hlNormPart = normalizePartName(hlPart);
            var hlBodyMult = cfg && typeof cfg.getBodyMultiplier === 'function'
              ? cfg.getBodyMultiplier(hlNormPart)
              : 1.0;
            var hlMatMult = isFireworks ? hlCfg.fireworksCritMatMult : hlCfg.midairCritMatMult;
            var hlCombo = bumpCombo(scCfg);
            var hlBase = Math.round(relSpd * scCfg.baseSpeedFactor * hlBodyMult * hlMatMult * hlCombo);
            if (run.shatterMomentumTimer > 0 && run.shatterMomentumMult > 1.0 && relSpd >= hlCfg.shatterHardHitSpeed) {
              hlBase = Math.round(hlBase * run.shatterMomentumMult);
              run.shatterMomentumTimer = 0;
              run.shatterMomentumMult = 1.0;
            }
            var hlPts = addScorePoints(hlBase, 'special');
            run.hitCount += 1;
            var hlRes = applyHighlightMult(hlId);
            var hlTone = isFireworks ? 't0' : 't1';
            var hlMultStr = '×' + hlRes.mult.toFixed(2);
            if (audio) {
              if (typeof audio.playSharpCrit === 'function') audio.playSharpCrit(1.05);
              if (typeof audio.playBoneCrack === 'function') audio.playBoneCrack(1.0);
            }
            addShake(isFireworks ? 20 : 15);
            if (isFireworks) {
              blastCameraTimer = Math.max(blastCameraTimer, 2.6);
            }
            triggerSlowMo(isFireworks ? 'highlight_t0' : 'highlight_t1', true);
            pushPopup('【' + hlRes.name + '】 ' + hlMultStr + ' +' + hlPts, ev.x, ev.y - 26, {
              color: isFireworks ? '#ff2a2a' : '#ff7a18',
              big: true,
              kind: hlTone,
              duration: 1.55
            });
            pushHitFeedEntry(hlRes.name + ' ' + hlMultStr + ' +' + hlPts, hlTone);
            schedulePeakPolaroid(
              hlPts + (isFireworks ? 4000 : 3200),
              ev.x,
              ev.y,
              hlRes.name + ' · ' + hlMultStr,
              true
            );
            continue;
          }

          if (hlId === 'double_crush') {
            var crushSpd = clamp(
              Number(ev.mergedSpeed) || Number(ev.speed) || 0,
              scCfg.minImpactSpeed,
              hlCfg.doubleCrushMaxMergedSpeed
            );
            var dcPart = String(ev.part || ev.bodyPart || 'torso');
            var dcNormPart = normalizePartName(dcPart);
            var dcBodyMult = cfg && typeof cfg.getBodyMultiplier === 'function'
              ? cfg.getBodyMultiplier(dcNormPart)
              : 1.0;
            var dcCombo = bumpCombo(scCfg);
            var dcBase = Math.round(crushSpd * scCfg.baseSpeedFactor * dcBodyMult * 1.5 * dcCombo);
            if (run.shatterMomentumTimer > 0 && run.shatterMomentumMult > 1.0 && crushSpd >= hlCfg.shatterHardHitSpeed) {
              dcBase = Math.round(dcBase * run.shatterMomentumMult);
              run.shatterMomentumTimer = 0;
              run.shatterMomentumMult = 1.0;
            }
            var dcPts = addScorePoints(dcBase, 'special');
            run.hitCount += 1;
            var dcRes = applyHighlightMult('double_crush');
            var dcMultStr = '×' + dcRes.mult.toFixed(2);
            if (audio) {
              if (typeof audio.playBoneCrack === 'function') audio.playBoneCrack(1.1);
              if (typeof audio.playMetalClang === 'function') audio.playMetalClang(1.0);
            }
            addShake(18);
            triggerSlowMo('highlight_t0', true);
            pushPopup('【' + dcRes.name + '】 ' + dcMultStr + ' +' + dcPts, ev.x, ev.y - 26, {
              color: '#ff2a2a',
              big: true,
              kind: 't0',
              duration: 1.55
            });
            pushHitFeedEntry(dcRes.name + ' ' + dcMultStr + ' +' + dcPts, 't0');
            schedulePeakPolaroid(dcPts + 3800, ev.x, ev.y, dcRes.name + ' · ' + dcMultStr, true);
            continue;
          }

          if (hlId === 'revive_ambush') {
            var revivedCombo = clamp(
              Math.round(run.maxCombo * hlCfg.encoreComboRatio),
              2,
              scCfg.comboMax
            );
            run.combo = Math.max(run.combo, revivedCombo);
            run.comboTimer = scCfg.comboWindow;
            if (run.combo > run.maxCombo) {
              run.maxCombo = run.combo;
            }
            run.encoreTimer = Math.max(run.encoreTimer, hlCfg.encoreDuration);
            var rvRes = applyHighlightMult('revive_ambush');
            var rvMultStr = '×' + rvRes.mult.toFixed(2);
            if (audio) {
              if (typeof audio.playComboTick === 'function') audio.playComboTick(run.combo);
              if (typeof audio.playSharpCrit === 'function') audio.playSharpCrit(0.85);
            }
            addShake(12);
            triggerSlowMo('highlight_t1', false);
            pushPopup('【' + rvRes.name + '】 ENCORE ' + rvMultStr, ev.x, ev.y - 24, {
              color: '#ff7a18',
              big: true,
              kind: 't1',
              duration: 1.5
            });
            pushHitFeedEntry(rvRes.name + ' · Combo x' + run.combo + ' ' + rvMultStr, 't1');
            schedulePeakPolaroid(
              Math.max(2200, Math.round(run.rawScore * 0.15)),
              ev.x,
              ev.y,
              rvRes.name + ' · ' + rvMultStr,
              true
            );
            continue;
          }

          if (hlId === 'multi_spin_slam') {
            var spinTurns = Math.max(2, Number(ev.turns) || 2);
            var spinMult = Math.min(
              hlCfg.spinMultMax,
              1.0 + 0.60 * Math.pow(Math.max(0, spinTurns - 1), 0.72)
            );
            var spPart = String(ev.part || ev.bodyPart || 'torso');
            var spNormPart = normalizePartName(spPart);
            var spBodyMult = cfg && typeof cfg.getBodyMultiplier === 'function'
              ? cfg.getBodyMultiplier(spNormPart)
              : 1.0;
            var slamSpd = Math.max(Number(ev.impactSpd) || Number(ev.speed) || 0, scCfg.minImpactSpeed);
            var matchedBase = stepHitBaseByPart[spPart] || lastStepHitBase || 0;
            var spinRefBase = matchedBase > 0
              ? matchedBase
              : Math.round(slamSpd * scCfg.baseSpeedFactor * spBodyMult * scCfg.materials.concrete * Math.max(1, run.combo));
            var spinExtraRaw = Math.max(0, Math.round(spinRefBase * (spinMult - 1)));
            var spinExtra = addScorePoints(spinExtraRaw, 'special');
            var spRes = applyHighlightMult('multi_spin_slam');
            if (audio && typeof audio.playBoneCrack === 'function') {
              audio.playBoneCrack(0.95);
            }
            addShake(10);
            pushPopup(
              '【' + spRes.name + ' ' + spinTurns.toFixed(1) + '圈】 ×' + spinMult.toFixed(2) + (spinExtra > 0 ? (' +' + spinExtra) : ''),
              ev.x,
              ev.y - 22,
              { color: '#ffd426', big: true, kind: 't2' }
            );
            pushHitFeedEntry(
              spRes.name + ' ' + spinTurns.toFixed(1) + '圈 ×' + spinMult.toFixed(2) + (spinExtra > 0 ? (' +' + spinExtra) : ''),
              't2'
            );
            continue;
          }

          if (hlId === 'pinball_bounce') {
            var zc = Math.max(1, Number(ev.zoneCount) || 1);
            var pbComboStep = zc === 1
              ? (Number(hlCfg.pinballComboSteps[0]) || 2)
              : (Number(hlCfg.pinballComboSteps[1]) || 1);
            var pbBonusRaw = zc === 1
              ? (Number(hlCfg.pinballBonuses[0]) || 600)
              : (Number(hlCfg.pinballBonuses[1]) || 200);
            var prevCombo = run.comboTimer > 0 ? run.combo : 1;
            run.combo = Math.min(scCfg.comboMax, prevCombo + pbComboStep);
            run.comboTimer = scCfg.comboWindow;
            if (run.combo > run.maxCombo) {
              run.maxCombo = run.combo;
            }
            var pbPts = addScorePoints(pbBonusRaw, 'chain');
            var pbRes = applyHighlightMult('pinball_bounce');
            if (audio && typeof audio.playComboTick === 'function') {
              audio.playComboTick(run.combo);
            }
            addShake(8);
            pushPopup('【' + pbRes.name + '】 Combo+' + pbComboStep + ' +' + pbPts, ev.x, ev.y - 20, {
              color: '#ffd426',
              big: true,
              kind: 't2'
            });
            pushHitFeedEntry(pbRes.name + ' Combo+' + pbComboStep + ' +' + pbPts, 't2');
            continue;
          }
          continue;
        }

        if (ev.type === 'bike_hit_rider') {
          if (audio) {
            if (typeof audio.playMetalClang === 'function') audio.playMetalClang(1.0);
            if (typeof audio.playBoneCrack === 'function') audio.playBoneCrack(1.0);
          }
          addShake(16);

          if (run.scoringActive && run.bikeFollowupCd <= 0) {
            run.bikeFollowupCd = (cfg && cfg.BIKE && cfg.BIKE.FOLLOWUP_COOLDOWN) ? cfg.BIKE.FOLLOWUP_COOLDOWN : 0.65;
            run.bikeFollowups += 1;
            bumpCombo(scCfg);
            var bikePts = addScorePoints(scCfg.bonus.bikeFollowup, 'bike');
            pushPopup('【爱车背刺 +' + bikePts + '】', ev.x, ev.y - 20, {
              color: '#ff2a2a',
              big: true,
              kind: 'bike'
            });
            pushHitFeedEntry('爱车补刀 +' + bikePts, 'bike');
            triggerSlowMo('bike_followup');
            schedulePeakPolaroid(bikePts + 1500, ev.x, ev.y, '爱车背刺补刀', true);
          }
          continue;
        }

        if (ev.type === 'movable_hit_rider') {
          if (audio) {
            if ((ev.kind === 'barrel' || ev.kind === 'boulder') && typeof audio.playBarrelRoll === 'function') {
              audio.playBarrelRoll(0.95);
            } else if (typeof audio.playImpact === 'function') {
              audio.playImpact(0.9, true);
            }
          }
          addShake(11);

          var mKey = String(ev.movableId || ev.kind || 'mov');
          if (run.scoringActive && (run.movableBonusCd[mKey] || 0) <= 0) {
            run.movableBonusCd[mKey] = 0.55;
            run.chainHits += 1;
            var movCombo = bumpCombo(scCfg);
            var movSpeed = Math.max(0, Number(ev.speed) || Number(ev.force) || 0);
            var movMass = resolveMovableMass(ev);
            var baseChain = Math.max(1200, scCfg.bonus.chainObject || 1200);
            var impulseBonus = clamp(Math.round(movSpeed * movMass * 0.06), 0, 8000);
            var movComboFactor = 1 + Math.max(0, movCombo - 1) * 0.35;
            var rawChainPts = Math.round((baseChain + impulseBonus) * movComboFactor);
            var chainPts = addScorePoints(rawChainPts, 'chain');
            var isHeavyCrush = chainPts >= 1800 || impulseBonus >= 550;
            var movPopupText = isHeavyCrush
              ? ('【重物暴砸 +' + chainPts + '】')
              : ('【连锁祸端 +' + chainPts + '】');
            pushPopup(movPopupText, ev.x, ev.y - 16, {
              color: isHeavyCrush ? '#ff7a18' : '#ffd426',
              big: true,
              kind: 'chain'
            });
            pushHitFeedEntry((isHeavyCrush ? '重物暴砸 +' : '可动物重砸 +') + chainPts, 'chain');
            if (movSpeed >= 220) {
              triggerSlowMo('chain_heavy');
            }
            schedulePeakPolaroid(
              chainPts + Math.round(movSpeed),
              ev.x,
              ev.y,
              isHeavyCrush ? '重物暴砸定格' : '连锁重物砸中',
              chainPts >= 3200
            );
          }
          continue;
        }

        if (ev.type === 'explosion') {
          if (audio && typeof audio.playExplosion === 'function') {
            audio.playExplosion(1.15);
          }
          addShake(24);
          run.explosionsTriggered += 1;

          // 连环爆破计数（2.5s 模拟时间窗口，在 decayRunTimers 中按模拟时间衰减）
          if (run.blastChainTimer > 0) {
            run.blastChainCount += 1;
          } else {
            run.blastChainCount = 1;
          }
          run.blastChainTimer = scCfg.bonus.multiBlastWindow;

          // 检查骑手是否在爆炸波及范围内
          var rCenter = getRiderCenter(world ? world.rider : null);
          var blastDist = rCenter ? hypot(rCenter.x - ev.x, rCenter.y - ev.y) : 9999;
          var blastRadius = (Number(ev.radius) || 420) * 1.18;
          var hitRider = blastDist <= blastRadius;

          if (hitRider) {
            blastCameraTimer = Math.max(blastCameraTimer, 3.0);
          } else if (blastDist <= blastRadius * 1.8) {
            blastCameraTimer = Math.max(blastCameraTimer, 2.0);
          }

          if (run.scoringActive) {
            if (hitRider) {
              run.mutualExplosion = true;
              run.explosionsHit += 1;
            }
            var blastCombo = bumpCombo(scCfg);
            var blastComboFactor = 1 + Math.max(0, blastCombo - 1) * 0.25;
            var blastBase = hitRider ? scCfg.bonus.mutualExplosion : scCfg.bonus.barrelExplode;
            var multTable = scCfg.bonus.multiBlastMults;
            var chainIdx = Math.min(multTable.length - 1, Math.max(0, run.blastChainCount - 1));
            var chainMult = Number(multTable[chainIdx]) || 1.0;
            var chainLevel = Math.max(0, run.blastChainCount - 1);
            var chainExtra = chainLevel * scCfg.bonus.multiBlastStepBonus;
            var rawBlastPts = Math.round(blastBase * blastComboFactor * chainMult + chainExtra);
            var blastPts = addScorePoints(rawBlastPts, 'special');

            if (run.blastChainCount >= 2) {
              var isSuperChain = run.blastChainCount >= 3;
              var blastPopup = isSuperChain
                ? ('【超级连环爆破！】 +' + blastPts)
                : ('【二连爆破！】 +' + blastPts);
              var blastFeed = isSuperChain
                ? ('超级连环爆破 x' + run.blastChainCount + ' +' + blastPts)
                : ('二连爆破 +' + blastPts);
              pushPopup(blastPopup, ev.x, ev.y - 28, {
                color: '#ff2a2a',
                big: true,
                kind: 'explosion',
                duration: 1.6
              });
              pushHitFeedEntry(blastFeed, 'explosion');
              triggerSlowMo('blast_chain', true);
              schedulePeakPolaroid(
                blastPts + 3000 * chainLevel,
                ev.x,
                ev.y,
                isSuperChain ? '超级连环爆破定格' : '二连爆破定格',
                true
              );
            } else if (hitRider) {
              pushPopup('【人车同归 +' + blastPts + '】', ev.x, ev.y - 26, {
                color: '#ff2a2a',
                big: true,
                kind: 'explosion',
                duration: 1.5
              });
              pushHitFeedEntry('爆炸·人车同归 +' + blastPts, 'explosion');
              triggerSlowMo('mutual_explosion', true);
              schedulePeakPolaroid(blastPts + 2500, ev.x, ev.y, '人车同归大爆炸', true);
            } else {
              pushPopup('【高压引爆 +' + blastPts + '】', ev.x, ev.y - 20, {
                color: '#ffd426',
                big: true,
                kind: 'explosion'
              });
              pushHitFeedEntry('剧烈爆炸 +' + blastPts, 'explosion');
              if (blastDist <= blastRadius * 1.8) {
                triggerSlowMo('explosion', true);
              }
              schedulePeakPolaroid(blastPts, ev.x, ev.y, '连环爆破现场', false);
            }
          } else if (hitRider || run.blastChainCount >= 2) {
            triggerSlowMo(run.blastChainCount >= 2 ? 'blast_chain' : 'explosion', true);
          }
          continue;
        }

        if (ev.type === 'hit') {
          // 严格锁定：离开车座前不计任何分
          if (!run.scoringActive) continue;

          var speed = Number(ev.speed) || Number(ev.force) || 0;
          var isSharp = Boolean(ev.sharp);
          var minSpd = isSharp ? 62 : scCfg.minImpactSpeed;
          if (speed < minSpd) continue;

          var partKey = String(ev.part || ev.node || 'torso');
          if ((run.partScoreCd[partKey] || 0) > 0) continue;
          run.partScoreCd[partKey] = scCfg.hitCooldownPerPart;

          var normPart = normalizePartName(partKey);
          var bodyMult = cfg && typeof cfg.getBodyMultiplier === 'function'
            ? cfg.getBodyMultiplier(normPart)
            : 1.0;

          var matKey = isSharp ? 'sharp' : String(ev.material || 'concrete').toLowerCase();
          var matMult = typeof scCfg.materials[matKey] === 'number' ? scCfg.materials[matKey] : 1.0;

          var comboMult = bumpCombo(scCfg);
          var basePts = Math.round(speed * scCfg.baseSpeedFactor * bodyMult * matMult * comboMult);
          if (run.shatterMomentumTimer > 0 && run.shatterMomentumMult > 1.0 && speed >= hlCfg.shatterHardHitSpeed) {
            basePts = Math.round(basePts * run.shatterMomentumMult);
            run.shatterMomentumTimer = 0;
            run.shatterMomentumMult = 1.0;
          }
          stepHitBaseByPart[partKey] = basePts;
          lastStepHitBase = basePts;
          var gained = addScorePoints(basePts, 'base');
          run.hitCount += 1;

          if (ev.material === 'concrete') run.concreteHits += 1;
          if (ev.material === 'metal' || ev.source === 'rotor') run.metalHits += 1;

          var isHeadOrSpine = normPart === 'head' || normPart === 'neck' || normPart === 'spine' || normPart === 'pelvis';
          var isHeavyImpact = speed >= scCfg.heavyImpactSpeed;

          // 尖锐物暴击加分
          var critBonus = 0;
          if (isSharp) {
            run.sharpCrits += 1;
            critBonus = addScorePoints(scCfg.bonus.sharpCrit, 'special');
            pushPopup('【尖锐暴击 +' + (gained + critBonus) + '】', ev.x, ev.y - 16, {
              color: '#ff2a2a',
              big: true,
              kind: 'crit'
            });
            pushHitFeedEntry('尖锐暴击 +' + (gained + critBonus), 'crit');
            if (audio && typeof audio.playSharpCrit === 'function') {
              audio.playSharpCrit(clamp(speed / 360, 0.55, 1.1));
            }
          } else {
            var isBoneCrack = speed >= scCfg.boneCrackSpeed || (normPart === 'head' && speed >= 240);
            var intensity = clamp(speed / 440, 0.25, 1.15);
            if (audio) {
              if (ev.material === 'metal' || ev.source === 'rotor') {
                if (typeof audio.playMetalClang === 'function') audio.playMetalClang(intensity);
                if (isBoneCrack && typeof audio.playBoneCrack === 'function') audio.playBoneCrack(intensity);
              } else if (typeof audio.playImpact === 'function') {
                audio.playImpact(intensity, isBoneCrack);
              }
            }
            var partLabel = getPartLabel(partKey);
            var tag = gained >= 1200 ? (partLabel + ' +' + gained) : ('+' + gained);
            pushPopup(tag, ev.x, ev.y, {
              color: gained >= 1200 ? '#ffd426' : '#ffffff',
              big: gained >= 1500
            });
            if (isHeavyImpact || isHeadOrSpine || gained >= 1000) {
              pushHitFeedEntry(partLabel + ' +' + gained, (isHeadOrSpine || isHeavyImpact) ? 'crit' : 'normal');
            }
          }

          var totalGain = gained + critBonus;
          addShake(clamp(speed / 48, 3, 15));

          // 爆炸直击、高额连环撞击、头/脊柱重击或尖锐物重击触发 0.06s 顿帧 + 0.55s 慢动作
          // 低倍率四肢（elbow/hand/knee/foot）低中速或仅因高连击分不触发慢镜，仅超高速或尖锐/爆炸重击允许慢镜
          var isLowLimb = normPart === 'elbow' || normPart === 'hand' || normPart === 'knee' || normPart === 'foot';
          var limbSlowMoMin = scCfg.limbSlowMoSpeed || 580;
          var allowHitSlowMo = isLowLimb
            ? (speed >= limbSlowMoMin || (isSharp && speed >= 170))
            : (isHeavyImpact || (isHeadOrSpine && speed >= 260) || (isSharp && speed >= 170) || totalGain >= 1500);

          if (ev.material === 'explosion') {
            blastCameraTimer = Math.max(blastCameraTimer, 3.0);
            triggerSlowMo('explosion_hit', true);
          } else if (allowHitSlowMo) {
            var heavyComboHitStop = totalGain >= 1500 || (isHeavyImpact && run.combo >= 2) || (isSharp && speed >= 210);
            triggerSlowMo('heavy_hit', heavyComboHitStop);
          }

          schedulePeakPolaroid(
            totalGain,
            ev.x,
            ev.y,
            isSharp ? '尖锐暴击定格' : getPartLabel(partKey),
            false
          );
        }
      }
    }

    // -------------------- 喜剧称号生成 --------------------
    function computeComedicTitle(stats) {
      if (!stats) return '工地安全反面教材';
      if (stats.mutualExplosion) {
        return '人车同归爆破专家';
      }
      if (stats.bikeFollowups >= 2) {
        return '爱车亲自送终';
      }
      if (stats.bikeFollowups === 1 && stats.score >= 8500) {
        return '爱车亲自送终';
      }
      if (stats.overloadEject && stats.score < 9000) {
        return '过载早泄选手';
      }
      if (stats.explosionsTriggered >= 2 || stats.explosionsHit >= 1) {
        return '爆破专家';
      }
      if (currentMapId === 'rooftop' && stats.concreteHits >= 6) {
        return '楼梯质检员';
      }
      if (stats.glassBroken >= 4) {
        return '玻璃幕墙拆迁队长';
      }
      if (stats.sharpCrits >= 2) {
        return '钢筋尖刺精准磁铁';
      }
      if (stats.chainHits >= 3) {
        return '工地多米诺祸首';
      }
      if (stats.twitchCount >= 3 && stats.score < 8000) {
        return '临终抽搐艺术家';
      }

      var cfg = getConfig();
      if (cfg && typeof cfg.getComedicTitle === 'function') {
        return cfg.getComedicTitle({
          totalScore: stats.score,
          mutualExplosion: stats.mutualExplosion,
          bikeFollowups: stats.bikeFollowups,
          overloadEject: stats.overloadEject,
          sharpCrits: stats.sharpCrits,
          chainHits: stats.chainHits
        });
      }
      return '工地安全反面教材';
    }

    // -------------------- 结算与榜单提交 --------------------
    function settleRun() {
      if (!run || run.settled || phase === 'result') return;
      run.settled = true;
      phase = 'result';
      clearAllInputs();

      var audio = getAudio();
      if (audio && typeof audio.stopAllLoops === 'function') {
        audio.stopAllLoops();
      }

      // 若整局尚未捕获到定格照片，补拍当前终局惨状一帧
      if (!run.peakMoment.dataUrl) {
        var rCenter = getRiderCenter(world ? world.rider : null) || { x: 0, y: 0 };
        renderFrame(0, 0, []);
        var snap = capturePolaroidFrame(rCenter.x, rCenter.y, '终局定格', run.score);
        if (snap) {
          run.peakMoment.dataUrl = snap;
          run.peakMoment.caption = run.score > 0
            ? ('FINAL REPORT · ' + formatInt(run.score))
            : 'SAFE LANDING // 零伤收场';
        }
      }

      var mapName = getMapName(currentMapId);
      var title = computeComedicTitle(run);
      var totalScore = Math.max(0, Math.round(run.score));

      // 更新独立本地纪录（'thunder_crash_records_v1'）
      var prevBestAll = records.bestScore || 0;
      var prevBestMap = (records.bestByMap && records.bestByMap[currentMapId]) || 0;
      var isNewBest = totalScore > 0 && (totalScore > prevBestAll || totalScore > prevBestMap);

      if (totalScore > prevBestAll) {
        records.bestScore = totalScore;
      }
      if (!records.bestByMap) records.bestByMap = {};
      if (totalScore > prevBestMap) {
        records.bestByMap[currentMapId] = totalScore;
      }
      records.lastMapId = currentMapId;
      if (totalScore > 0) {
        records.runs.push({
          score: totalScore,
          mapId: currentMapId,
          mapName: mapName,
          title: title,
          maxCombo: run.maxCombo,
          hitCount: run.hitCount,
          at: Date.now()
        });
        records.runs.sort(function (a, b) {
          return (b.score - a.score) || (a.at - b.at);
        });
        records.runs = records.runs.slice(0, 10);
      }
      saveRecords(records);

      // 接入 PlayroomStore 云端排行榜（仅上传本局新成绩，绝不回传旧缓存）
      var highlightTotalCount = getTotalHighlightTriggers();
      var roundedRawScore = Math.max(0, Math.round(run.rawScore));
      var finalHighlightMult = Number((run.highlightMult || 1.0).toFixed(2));
      if (totalScore > 0 && global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
        try {
          var res = global.PlayroomStore.submitScore(GAME_ID, totalScore, {
            mapId: currentMapId,
            mapName: mapName,
            title: title,
            maxCombo: run.maxCombo,
            hitCount: run.hitCount,
            chainBonus: run.chainBonus,
            bikeBonus: run.bikeBonus,
            specialBonus: run.specialBonus,
            rawScore: roundedRawScore,
            highlightMult: finalHighlightMult,
            highlightCount: highlightTotalCount,
            badge: mapName + ' · ' + title
          });
          if (res && res.isPersonalBest) {
            isNewBest = true;
          }
        } catch (_err) {
          // 离线或商店未就绪时不影响结算弹窗
        }
      }

      // 填充 #resultModal DOM
      if (dom.resultMapName) dom.resultMapName.textContent = mapName;
      if (dom.resultTitle) dom.resultTitle.textContent = '《' + title + '》';
      if (dom.polaroidCaption) {
        dom.polaroidCaption.textContent = run.peakMoment.caption || ('ACCIDENT REPORT // ' + mapName);
      }
      if (dom.polaroidImg) {
        if (run.peakMoment.dataUrl) {
          dom.polaroidImg.setAttribute('src', run.peakMoment.dataUrl);
        } else {
          dom.polaroidImg.removeAttribute('src');
        }
      }
      if (dom.resultTotalScore) dom.resultTotalScore.textContent = formatInt(totalScore);
      if (dom.resultMaxCombo) dom.resultMaxCombo.textContent = 'x' + run.maxCombo;
      if (dom.resultHitCount) dom.resultHitCount.textContent = run.hitCount + ' 次';
      if (dom.resultChainBonus) dom.resultChainBonus.textContent = '+' + formatInt(run.chainBonus);
      if (dom.resultBikeBonus) dom.resultBikeBonus.textContent = '+' + formatInt(run.bikeBonus);
      if (dom.resultSpecialBonus) dom.resultSpecialBonus.textContent = '+' + formatInt(run.specialBonus);
      if (dom.resultMultSummary) {
        dom.resultMultSummary.textContent = formatInt(roundedRawScore) + ' × ' + finalHighlightMult.toFixed(2);
      }
      if (dom.resultHighlightBadges && typeof document !== 'undefined') {
        dom.resultHighlightBadges.innerHTML = '';
        var hlOrder = Array.isArray(run.highlightOrder) ? run.highlightOrder : [];
        if (hlOrder.length === 0) {
          dom.resultHighlightBadges.classList.add('is-empty');
          var emptyBadge = document.createElement('span');
          emptyBadge.className = 'highlight-badge is-empty';
          emptyBadge.textContent = '本局暂未触发名场面';
          dom.resultHighlightBadges.appendChild(emptyBadge);
        } else {
          dom.resultHighlightBadges.classList.remove('is-empty');
          for (var hi = 0; hi < hlOrder.length; hi++) {
            var hId = hlOrder[hi];
            var hMeta = getHighlightMeta(hId);
            var hCnt = run.highlightCounts[hId] || 1;
            var tierCls = hMeta.tier === 'T0' ? 'tier-t0' : (hMeta.tier === 'T1' ? 'tier-t1' : 'tier-t2');
            var badgeEl = document.createElement('span');
            badgeEl.className = 'highlight-badge ' + tierCls;
            badgeEl.textContent = hMeta.name + (hCnt > 1 ? (' ×' + hCnt) : '');
            dom.resultHighlightBadges.appendChild(badgeEl);
          }
        }
      }
      if (dom.resultNewBest) {
        dom.resultNewBest.classList.toggle('hidden', !isNewBest);
      }

      if (dom.touchControls) dom.touchControls.classList.add('hidden');
      if (dom.resultModal) dom.resultModal.classList.remove('hidden');
    }

    // -------------------- 地图与对局流程 --------------------
    function isValidMapId(mapId) {
      if (typeof mapId !== 'string' || !mapId) return false;
      var cfg = getConfig();
      if (cfg && Array.isArray(cfg.MAPS) && cfg.MAPS.length > 0) {
        for (var i = 0; i < cfg.MAPS.length; i++) {
          if (cfg.MAPS[i] && cfg.MAPS[i].id === mapId) return true;
        }
      }
      if (global.TCMaps && typeof global.TCMaps.list === 'function') {
        var list = global.TCMaps.list();
        if (Array.isArray(list)) {
          for (var j = 0; j < list.length; j++) {
            if (list[j] && list[j].id === mapId) return true;
          }
        }
      }
      return false;
    }

    function resolveValidMapId(mapId) {
      return isValidMapId(mapId) ? mapId : 'rooftop';
    }

    function getMapName(mapId) {
      var validId = resolveValidMapId(mapId);
      if (currentMap && currentMap.id === validId && currentMap.name) {
        return currentMap.name;
      }
      var cfg = getConfig();
      if (cfg && typeof cfg.getMapMeta === 'function') {
        var meta = cfg.getMapMeta(validId);
        if (meta && meta.name) return meta.name;
      }
      if (global.TCMaps && typeof global.TCMaps.getMap === 'function') {
        var m = global.TCMaps.getMap(validId);
        if (m && m.name) return m.name;
      }
      return '高楼工地天台';
    }

    function loadMapWorld(mapId) {
      var targetId = resolveValidMapId(mapId || currentMapId);
      if (global.TCMaps && typeof global.TCMaps.getMap === 'function') {
        currentMap = global.TCMaps.getMap(targetId);
        currentMapId = resolveValidMapId((currentMap && currentMap.id) || targetId);
      } else {
        currentMapId = targetId;
        currentMap = {
          id: targetId,
          name: getMapName(targetId),
          start: { x: 200, y: 340 },
          bounds: { width: 3400, height: 2200 },
          solids: [],
          rotors: [],
          movables: [],
          decors: []
        };
      }

      if (records.lastMapId !== currentMapId) {
        records.lastMapId = currentMapId;
        saveRecords(records);
      }

      if (global.TCPhysics && typeof global.TCPhysics.createWorld === 'function') {
        world = global.TCPhysics.createWorld(currentMap);
      } else {
        world = null;
      }

      run = createFreshRunStats();
      popups = [];
      pendingPolaroid = null;
      hitStopTimer = 0;
      hitStopCooldown = 0;
      pendingSlowMoDuration = 0;
      slowMoTimer = 0;
      slowMoCooldown = 0;
      blastCameraTimer = 0;
      camZoomMult = 1.0;
      lastAppliedCamZoomMult = 1.0;
      shakeIntensity = 0;
      accumulator = 0;
      simTime = 0;
      resetHudCache();
      notifyRendererMapReset();
      updateMapCardsUI();
      if (dom.hudMapBadge) {
        dom.hudMapBadge.textContent = getMapName(currentMapId);
      }
    }

    function startRun(mapId) {
      var targetId = resolveValidMapId(mapId || currentMapId);
      currentMapId = targetId;
      records.lastMapId = currentMapId;
      saveRecords(records);
      safeUnlockAudio();
      var audio = getAudio();
      if (audio && typeof audio.stopAllLoops === 'function') {
        try {
          audio.stopAllLoops();
        } catch (_errAudio) {
          // noop
        }
      }

      clearAllInputs();
      loadMapWorld(currentMapId);
      phase = 'ride';

      if (dom.startModal) dom.startModal.classList.add('hidden');
      if (dom.resultModal) dom.resultModal.classList.add('hidden');
      if (dom.hud) dom.hud.classList.remove('hidden');
      if (dom.touchControls) dom.touchControls.classList.remove('hidden');

      updateOrientationUI();
      resizeCanvas();
      updateHudAndTouch(true);
      ensureLoopRunning();
    }

    function restartRun() {
      startRun(currentMapId);
    }

    function openStartModal() {
      var audio = getAudio();
      if (audio && typeof audio.stopAllLoops === 'function') {
        audio.stopAllLoops();
      }
      clearAllInputs();
      phase = 'menu';
      loadMapWorld(currentMapId);

      if (dom.resultModal) dom.resultModal.classList.add('hidden');
      if (dom.hud) dom.hud.classList.add('hidden');
      if (dom.touchControls) dom.touchControls.classList.add('hidden');
      if (dom.startModal) dom.startModal.classList.remove('hidden');
      updateMapCardsUI();
      renderFrame(0, 0, []);
    }

    function selectMap(mapId) {
      var validId = resolveValidMapId(mapId);
      currentMapId = validId;
      records.lastMapId = validId;
      saveRecords(records);
      updateMapCardsUI();
      if (dom.hudMapBadge) {
        dom.hudMapBadge.textContent = getMapName(currentMapId);
      }
      if (phase === 'menu') {
        loadMapWorld(currentMapId);
        renderFrame(0, 0, []);
      }
    }

    function updateMapCardsUI() {
      if (!dom.mapCards || !dom.mapCards.length) return;
      for (var i = 0; i < dom.mapCards.length; i++) {
        var btn = dom.mapCards[i];
        var id = btn.getAttribute('data-map-id');
        var selected = id === currentMapId;
        btn.classList.toggle('is-selected', selected);
        btn.setAttribute('aria-checked', selected ? 'true' : 'false');
      }
    }

    // -------------------- 排行榜弹窗（优先云端 PlayroomStore，未注册时本地降级） --------------------
    function closeLocalBoardModal() {
      var existing = document.getElementById('tcLocalLbOverlay');
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
    }

    function openLocalFallbackLeaderboard() {
      closeLocalBoardModal();
      var overlay = document.createElement('div');
      overlay.id = 'tcLocalLbOverlay';
      overlay.className = 'modal-backdrop';
      overlay.style.zIndex = '9999';
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeLocalBoardModal();
      });

      var panel = document.createElement('div');
      panel.className = 'modal-panel';
      panel.style.maxWidth = '560px';
      panel.style.padding = '0 0 18px';

      var bar = document.createElement('div');
      bar.className = 'hazard-bar';
      panel.appendChild(bar);

      var head = document.createElement('div');
      head.style.display = 'flex';
      head.style.justifyContent = 'space-between';
      head.style.alignItems = 'center';
      head.style.padding = '14px 18px 10px';
      head.style.borderBottom = '2px solid #111317';

      var hTitle = document.createElement('div');
      hTitle.style.fontWeight = '900';
      hTitle.style.fontSize = '18px';
      hTitle.textContent = '雷霆摔车王 // 本地受难纪录 TOP 10';
      head.appendChild(hTitle);

      var closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'btn btn-ghost';
      closeBtn.style.minHeight = '34px';
      closeBtn.style.padding = '4px 12px';
      closeBtn.textContent = '关闭';
      closeBtn.addEventListener('click', closeLocalBoardModal);
      head.appendChild(closeBtn);
      panel.appendChild(head);

      var body = document.createElement('div');
      body.style.padding = '12px 18px 0';

      var list = (records && Array.isArray(records.runs)) ? records.runs : [];
      if (!list.length) {
        var empty = document.createElement('div');
        empty.style.padding = '24px 0';
        empty.style.textAlign = 'center';
        empty.style.fontWeight = '700';
        empty.style.color = '#5a616d';
        empty.textContent = '暂无受难纪录，快发车开摔冲榜！';
        body.appendChild(empty);
      } else {
        var dl = document.createElement('div');
        dl.className = 'stat-list';
        for (var i = 0; i < Math.min(10, list.length); i++) {
          var r = list[i];
          var row = document.createElement('div');
          row.className = 'stat-row';

          var left = document.createElement('div');
          left.style.fontWeight = '800';
          left.textContent = '#' + (i + 1) + '  ' + (r.mapName || r.mapId) + ' · 《' + (r.title || '工地反面教材') + '》';

          var right = document.createElement('div');
          right.style.fontFamily = 'var(--font-mono)';
          right.style.fontWeight = '900';
          right.textContent = formatInt(r.score) + ' 分';

          row.appendChild(left);
          row.appendChild(right);
          dl.appendChild(row);
        }
        body.appendChild(dl);
      }

      panel.appendChild(body);
      overlay.appendChild(panel);
      document.body.appendChild(overlay);
    }

    function openLeaderboard() {
      var audio = getAudio();
      if (audio && typeof audio.playClick === 'function') audio.playClick();

      var store = global.PlayroomStore;
      if (store && typeof store.openModal === 'function') {
        var hasCfg = typeof store.getLeaderboardGameConfig === 'function' &&
          Boolean(store.getLeaderboardGameConfig(GAME_ID));
        if (hasCfg) {
          store.openModal(GAME_ID);
          return;
        }
      }
      openLocalFallbackLeaderboard();
    }

    // -------------------- HUD 与触屏双态刷新 --------------------
    function resetHudCache() {
      hudCache.score = -1;
      hudCache.combo = -1;
      hudCache.comboClass = '';
      hudCache.comboBarPct = -1;
      hudCache.highlightMultText = '';
      hudCache.highlightMultVisible = false;
      hudCache.highlightMultClass = '';
      hudCache.encoreVisible = false;
      hudCache.encoreText = '';
      hudCache.touchPhase = '';
      hudCache.leftLabel = '';
      hudCache.endRoundLocked = false;
      hudCache.leftPressed = false;
      hudCache.rightPressed = false;
      hudCache.chargeState = '';
      hudCache.chargeWidth = '';
    }

    function updateMuteButtonUI() {
      if (!dom.btnHudMute) return;
      var audio = getAudio();
      var muted = audio && typeof audio.isMuted === 'function' ? audio.isMuted() : false;
      dom.btnHudMute.classList.toggle('is-muted', muted);
      dom.btnHudMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }

    function updateHudAndTouch(force) {
      if (!run) return;
      var scCfg = getScoringConfig();
      var cfg = getConfig();

      // 1. 分数（未跳车前严格显示 0）
      var displayScore = run.scoringActive ? Math.max(0, Math.round(run.score)) : 0;
      if (force || displayScore !== hudCache.score) {
        hudCache.score = displayScore;
        if (dom.hudScore) dom.hudScore.textContent = formatInt(displayScore);
      }

      // 2. 连击倍率与衰减条
      var displayCombo = run.scoringActive ? run.combo : 1;
      if (force || displayCombo !== hudCache.combo) {
        hudCache.combo = displayCombo;
        if (dom.hudCombo) dom.hudCombo.textContent = 'x' + displayCombo;
        if (dom.hudComboWrap) dom.hudComboWrap.setAttribute('data-combo', String(displayCombo));
      }

      var comboCls = '';
      if (run.scoringActive && run.comboTimer > 0 && displayCombo >= 7) {
        comboCls = 'is-max';
      } else if (run.scoringActive && run.comboTimer > 0 && displayCombo >= 4) {
        comboCls = 'is-hot';
      } else if (run.scoringActive && run.comboTimer > 0 && displayCombo >= 2) {
        comboCls = 'is-active';
      }
      if (force || comboCls !== hudCache.comboClass) {
        hudCache.comboClass = comboCls;
        if (dom.hudComboWrap) {
          dom.hudComboWrap.classList.toggle('is-active', comboCls === 'is-active');
          dom.hudComboWrap.classList.toggle('is-hot', comboCls === 'is-hot');
          dom.hudComboWrap.classList.toggle('is-max', comboCls === 'is-max');
        }
      }

      var barPct = (run.scoringActive && run.comboTimer > 0)
        ? Math.round(clamp(run.comboTimer / Math.max(0.01, scCfg.comboWindow), 0, 1) * 100)
        : 0;
      if (force || barPct !== hudCache.comboBarPct) {
        hudCache.comboBarPct = barPct;
        if (dom.hudComboBar) dom.hudComboBar.style.width = barPct + '%';
      }

      // 2b. 名场面全局倍率胶囊 #hudHighlightMult（脏检查，不空刷 DOM）
      var hlCfg = getHighlightConfig();
      var hlMultVal = run.scoringActive ? (run.highlightMult || 1.0) : 1.0;
      var hlVisible = run.scoringActive && hlMultVal > 1.0001;
      var hlText = '×' + hlMultVal.toFixed(2);
      var hlCls = '';
      if (hlVisible) {
        if (hlMultVal >= hlCfg.maxGlobalMult - 1e-6) {
          hlCls = 'is-max';
        } else if (run.highlightHighestTier === 'T0' || hlMultVal >= 1.70) {
          hlCls = 'is-t0';
        } else if (run.highlightHighestTier === 'T1' || hlMultVal >= 1.25) {
          hlCls = 'is-t1';
        }
      }
      if (force || hlVisible !== hudCache.highlightMultVisible || hlText !== hudCache.highlightMultText || hlCls !== hudCache.highlightMultClass) {
        var multChanged = hlText !== hudCache.highlightMultText;
        hudCache.highlightMultVisible = hlVisible;
        hudCache.highlightMultText = hlText;
        hudCache.highlightMultClass = hlCls;
        if (dom.hudHighlightMult) {
          dom.hudHighlightMult.textContent = hlText;
          dom.hudHighlightMult.classList.toggle('hidden', !hlVisible);
          dom.hudHighlightMult.classList.toggle('is-t1', hlCls === 'is-t1');
          dom.hudHighlightMult.classList.toggle('is-t0', hlCls === 'is-t0');
          dom.hudHighlightMult.classList.toggle('is-max', hlCls === 'is-max');
          if (hlVisible && multChanged && !force) {
            dom.hudHighlightMult.classList.remove('is-pop');
            if (typeof dom.hudHighlightMult.offsetWidth === 'number') {
              void dom.hudHighlightMult.offsetWidth;
            }
            dom.hudHighlightMult.classList.add('is-pop');
          } else if (!hlVisible) {
            dom.hudHighlightMult.classList.remove('is-pop');
          }
        }
      }

      // 2c. 返场加演状态条 #hudEncoreBadge（脏检查，按 0.1s 精度刷新）
      var encoreActive = run.scoringActive && run.encoreTimer > 0;
      var encoreSecLabel = encoreActive ? (Math.ceil(run.encoreTimer * 10) / 10).toFixed(1) : '';
      var encoreText = encoreActive
        ? ('ENCORE · 返场加演 ×' + hlCfg.encoreLocalMult.toFixed(2) + ' (' + encoreSecLabel + 's)')
        : '';
      if (force || encoreActive !== hudCache.encoreVisible || encoreText !== hudCache.encoreText) {
        hudCache.encoreVisible = encoreActive;
        hudCache.encoreText = encoreText;
        if (dom.hudEncoreBadge) {
          dom.hudEncoreBadge.classList.toggle('hidden', !encoreActive);
          if (encoreActive) {
            dom.hudEncoreBadge.textContent = encoreText;
          }
        }
      }

      // 3. 底部双触屏钮骑车 / 跳车双态同步（跳车后左键为「结束本轮」，前 0.9s 半透明锁定；静止满 1.5s 动态显示清爽倒计时）
      var seated = world && world.rider ? Boolean(world.rider.seated) : (phase === 'ride');
      var tPhase = seated ? 'ride' : 'ragdoll';
      var endRoundLocked = !seated && run.postEjectTime < END_ROUND_LOCK_SEC;
      var lMain = seated
        ? ((dom.btnTouchLeft && dom.btnTouchLeft.getAttribute('data-ride-label')) || '油门')
        : '结束本轮';
      if (!seated && phase === 'ragdoll' && run.settleTimer >= SETTLE_COUNTDOWN_SHOW_SEC) {
        var remainSec = Math.max(1, Math.ceil(SETTLE_WAIT_SEC - run.settleTimer));
        lMain = '结束本轮 (' + remainSec + 's)';
      }

      if (force || tPhase !== hudCache.touchPhase) {
        hudCache.touchPhase = tPhase;
        if (dom.touchControls) dom.touchControls.setAttribute('data-phase', tPhase);
        if (dom.btnTouchLeft) {
          var lSub = seated
            ? (dom.btnTouchLeft.getAttribute('data-ride-sub') || 'D / →')
            : 'D / → · 结束';
          if (dom.touchLeftSub && lSub) dom.touchLeftSub.textContent = lSub;
        }
        if (dom.btnTouchRight) {
          var rMain = dom.btnTouchRight.getAttribute(seated ? 'data-ride-label' : 'data-ragdoll-label');
          var rSub = dom.btnTouchRight.getAttribute(seated ? 'data-ride-sub' : 'data-ragdoll-sub');
          if (dom.touchRightLabel && rMain) dom.touchRightLabel.textContent = rMain;
          if (dom.touchRightSub && rSub) dom.touchRightSub.textContent = rSub;
        }
      }

      if (force || lMain !== hudCache.leftLabel) {
        hudCache.leftLabel = lMain;
        if (dom.touchLeftLabel && lMain) dom.touchLeftLabel.textContent = lMain;
      }

      // 4. 按钮按压态 & 蓄力条实时反馈
      var inp = getActiveInput();
      var leftVisualPressed = seated ? inp.throttle : Boolean(inputState.leftPointers.size > 0 || inputState.mouseLeftPointers.size > 0);
      if (force || leftVisualPressed !== hudCache.leftPressed || endRoundLocked !== hudCache.endRoundLocked) {
        hudCache.leftPressed = leftVisualPressed;
        hudCache.endRoundLocked = endRoundLocked;
        if (dom.btnTouchLeft) {
          dom.btnTouchLeft.classList.toggle('is-pressed', leftVisualPressed);
          dom.btnTouchLeft.classList.toggle('is-locked', endRoundLocked);
          dom.btnTouchLeft.setAttribute('aria-disabled', endRoundLocked ? 'true' : 'false');
          dom.btnTouchLeft.style.opacity = endRoundLocked ? '0.45' : '';
          dom.btnTouchLeft.style.pointerEvents = endRoundLocked ? 'none' : '';
        }
      }
      if (force || inp.charge !== hudCache.rightPressed) {
        hudCache.rightPressed = inp.charge;
        if (dom.btnTouchRight) dom.btnTouchRight.classList.toggle('is-pressed', inp.charge);
      }

      var bike = world ? world.bike : null;
      var chargeState = 'idle';
      var fillWidth = '0%';
      if (seated && bike && bike.isCharging) {
        var progress = cfg && typeof cfg.getChargeProgress === 'function'
          ? cfg.getChargeProgress(bike.chargeTime)
          : clamp(bike.chargeRatio || 0, 0, 1);
        fillWidth = Math.round(clamp(progress, 0, 1) * 100) + '%';
        if (bike.overloadWarn) {
          chargeState = 'overload';
        } else if (bike.inPerfectZone) {
          chargeState = 'perfect';
        } else {
          chargeState = 'charging';
        }
      }

      if (force || chargeState !== hudCache.chargeState) {
        hudCache.chargeState = chargeState;
        if (dom.btnTouchRight) {
          dom.btnTouchRight.classList.toggle('is-perfect', chargeState === 'perfect');
          dom.btnTouchRight.classList.toggle('is-optimal', chargeState === 'perfect');
          dom.btnTouchRight.classList.toggle('is-overload', chargeState === 'overload');
        }
      }
      if (force || fillWidth !== hudCache.chargeWidth) {
        hudCache.chargeWidth = fillWidth;
        if (dom.touchChargeFill) dom.touchChargeFill.style.width = fillWidth;
      }
    }

    // -------------------- 物理与演出步进 --------------------
    function decayRunTimers(dt) {
      if (!run) return;
      if (run.comboTimer > 0) {
        run.comboTimer = Math.max(0, run.comboTimer - dt);
        if (run.comboTimer <= 0) {
          run.combo = 1;
        }
      }
      if (run.blastChainTimer > 0) {
        run.blastChainTimer = Math.max(0, run.blastChainTimer - dt);
        if (run.blastChainTimer <= 0) {
          run.blastChainCount = 0;
        }
      }
      if (run.glassChainTimer > 0) {
        run.glassChainTimer = Math.max(0, run.glassChainTimer - dt);
        if (run.glassChainTimer <= 0) {
          run.glassChainCount = 0;
        }
      }
      if (run.encoreTimer > 0) {
        run.encoreTimer = Math.max(0, run.encoreTimer - dt);
      }
      if (run.shatterMomentumTimer > 0) {
        run.shatterMomentumTimer = Math.max(0, run.shatterMomentumTimer - dt);
        if (run.shatterMomentumTimer <= 0) {
          run.shatterMomentumMult = 1.0;
        }
      }
      if (run.breakableChainTimer > 0) {
        run.breakableChainTimer = Math.max(0, run.breakableChainTimer - dt);
        if (run.breakableChainTimer <= 0) {
          run.breakableChainCount = 0;
        }
      }
      if (run.bikeFollowupCd > 0) {
        run.bikeFollowupCd = Math.max(0, run.bikeFollowupCd - dt);
      }
      var mKeys = Object.keys(run.movableBonusCd);
      for (var i = 0; i < mKeys.length; i++) {
        var mk = mKeys[i];
        run.movableBonusCd[mk] -= dt;
        if (run.movableBonusCd[mk] <= 0) delete run.movableBonusCd[mk];
      }
      var pKeys = Object.keys(run.partScoreCd);
      for (var j = 0; j < pKeys.length; j++) {
        var pk = pKeys[j];
        run.partScoreCd[pk] -= dt;
        if (run.partScoreCd[pk] <= 0) delete run.partScoreCd[pk];
      }
    }

    function stepPopups(realDt) {
      for (var i = popups.length - 1; i >= 0; i--) {
        var p = popups[i];
        p.life -= realDt;
        p.x += p.vx * realDt;
        p.y += p.vy * realDt;
        p.vy *= Math.pow(0.28, realDt);
        if (p.life <= 0) {
          popups.splice(i, 1);
        }
      }
    }

    function updateAudioRideLoops(input) {
      var audio = getAudio();
      if (!audio || !world || !world.bike || !world.rider) return;

      if (phase === 'ride' && world.rider.seated) {
        var bike = world.bike;
        var spd = hypot(bike.vx, bike.vy);
        var maxSpd = (getConfig() && getConfig().BIKE && getConfig().BIKE.MAX_SPEED) || 860;
        var speedRatio = clamp(spd / maxSpd, 0, 1.15);
        var rpm = clamp(0.18 + speedRatio * 0.65 + (input.throttle ? 0.34 : 0), 0.14, 1.2);
        if (typeof audio.updateEngine === 'function') {
          audio.updateEngine(rpm, input.throttle, speedRatio);
        }

        if (bike.isCharging) {
          if (!run.wasChargingAudio && typeof audio.startCharge === 'function') {
            audio.startCharge();
          }
          run.wasChargingAudio = true;
          if (typeof audio.playChargeTick === 'function') {
            audio.playChargeTick(bike.chargeTime);
          }
        } else if (run.wasChargingAudio) {
          run.wasChargingAudio = false;
          if (typeof audio.stopCharge === 'function') {
            audio.stopCharge();
          }
        }
      } else {
        if (run && run.wasChargingAudio) {
          run.wasChargingAudio = false;
          if (typeof audio.stopCharge === 'function') audio.stopCharge();
        }
        if (typeof audio.stopEngine === 'function') {
          audio.stopEngine();
        }
      }
    }

    function isLeftEndRoundHeld() {
      return Boolean(
        inputState.key1Key ||
        inputState.key1Mouse ||
        inputState.mouseLeftPointers.size > 0 ||
        inputState.leftPointers.size > 0
      );
    }

    function updateRagdollEndRoundTrigger(rawDt) {
      if (!run || !world || !world.rider || world.rider.seated || phase !== 'ragdoll') return;
      if (run.endRoundCooldown > 0) {
        run.endRoundCooldown = Math.max(0, run.endRoundCooldown - rawDt);
      }

      var touchOrMouseHeld = Boolean(inputState.leftPointers.size > 0 || inputState.mouseLeftPointers.size > 0 || inputState.key1Mouse);
      var keyHeld = Boolean(inputState.key1Key);

      // 跳车后前 0.9s 防误触锁定；若跳车时仍按住，必须先松开再重新按下（fresh press）
      if (run.postEjectTime < END_ROUND_LOCK_SEC) {
        run.endRoundArmed = false;
        run.endRoundLeftDown = touchOrMouseHeld;
        run.endRoundKeyDown = keyHeld;
        return;
      }

      if (!touchOrMouseHeld && !keyHeld) {
        run.endRoundArmed = true;
        run.endRoundLeftDown = false;
        run.endRoundKeyDown = false;
        return;
      }

      if (run.endRoundArmed && run.endRoundCooldown <= 0) {
        var freshLeft = touchOrMouseHeld && !run.endRoundLeftDown;
        var freshKey = keyHeld && !run.endRoundKeyDown && run.postEjectTime >= END_ROUND_KEY_MIN_SEC;
        if (freshLeft || freshKey) {
          run.endRoundCooldown = 0.35;
          settleRun();
        }
      }

      run.endRoundLeftDown = touchOrMouseHeld;
      run.endRoundKeyDown = keyHeld;
    }

    function getRiderCoreMaxSpeed(rider) {
      if (!rider) return 0;
      var maxSpd = 0;
      var rCenter = getRiderCenter(rider);
      if (rCenter) {
        var comSpd = typeof rCenter.speed === 'number'
          ? rCenter.speed
          : hypot(rCenter.vx || 0, rCenter.vy || 0);
        if (comSpd > maxSpd) maxSpd = comSpd;
      }
      var nodes = rider.nodes;
      if (nodes && typeof nodes === 'object') {
        for (var i = 0; i < RIDER_CORE_NODES.length; i++) {
          var nd = nodes[RIDER_CORE_NODES[i]];
          if (!nd) continue;
          var nSpd = hypot(nd.vx || 0, nd.vy || 0);
          if (nSpd > maxSpd) maxSpd = nSpd;
        }
      } else if (Array.isArray(rider.nodeList)) {
        for (var j = 0; j < rider.nodeList.length; j++) {
          var item = rider.nodeList[j];
          if (!item) continue;
          var iSpd = hypot(item.vx || 0, item.vy || 0);
          if (iSpd > maxSpd) maxSpd = iSpd;
        }
      }
      return maxSpd;
    }

    function checkAutoSettle(realDt, frameScoreGain) {
      if (!run || !world || !world.rider || world.rider.seated || phase !== 'ragdoll') return;

      run.postEjectTime += realDt;
      updateRagdollEndRoundTrigger(realDt);
      if (run.settled || phase === 'result') return;

      // 顿帧或存在未完成慢动作衔接时不累加静止计时，防止瞬间误判
      if (hitStopTimer > 0) {
        run.settleTimer = 0;
        return;
      }

      var rider = world.rider;
      var bike = world.bike;
      var motion = typeof world.getMotionState === 'function' ? world.getMotionState() : null;

      // 条件 1：人不动（布娃娃所有核心节点最大速度 < 28 px/s）
      var riderMaxCoreSpeed = getRiderCoreMaxSpeed(rider);
      var riderStill = riderMaxCoreSpeed < SETTLE_RIDER_SPEED_THRESHOLD;

      // 条件 2：车不动（速度与角速度均低于低速阈值，或已爆炸且残骸静止/彻底掉出地图界外）
      var bikeStill = true;
      var anyHissing = false;
      if (motion) {
        bikeStill = !motion.bikeActive;
        anyHissing = Boolean(motion.hasHissingExplosive);
      } else {
        var bounds = world.bounds || { width: 3200, height: 1200 };
        var bikeSpeed = bike ? hypot(bike.vx || 0, bike.vy || 0) : 0;
        var bikeOmega = bike ? Math.abs(bike.omega || 0) : 0;
        var bikeInBounds = Boolean(
          bike &&
          bike.y <= bounds.height + 260 &&
          bike.x >= -180 &&
          bike.x <= bounds.width + 260
        );
        bikeStill = !bikeInBounds || (bikeSpeed <= SETTLE_BIKE_SPEED_THRESHOLD && bikeOmega <= SETTLE_BIKE_OMEGA_THRESHOLD);
        if (world.movables) {
          for (var i = 0; i < world.movables.length; i++) {
            if (world.movables[i].hissing && !world.movables[i].exploded) {
              anyHissing = true;
              break;
            }
          }
        }
      }

      // 条件 3：分数不加（本帧未新增任何受难分数）
      var noScoreGain = !(frameScoreGain > 0);

      // 严格三条件同时满足才用真实时间 rawDt 累加 settleTimer；任意一项打破立刻归零！
      if (riderStill && bikeStill && noScoreGain && !anyHissing) {
        run.settleTimer += realDt;
        if (run.settleTimer >= SETTLE_WAIT_SEC) {
          settleRun();
          return;
        }
      } else {
        run.settleTimer = 0;
      }
    }

    // -------------------- 降级简易绘制（仅当 TCRenderer 未加载时兜底） --------------------
    function renderFallbackScene(renderState) {
      if (!ctx || !canvas || !world) return;
      var w = canvas.width;
      var h = canvas.height;
      ctx.save();
      ctx.fillStyle = '#eae8e0';
      ctx.fillRect(0, 0, w, h);

      var target = typeof world.getCameraTarget === 'function'
        ? world.getCameraTarget()
        : { x: world.bike.x, y: world.bike.y };
      var camX = target.x - w * 0.42;
      var camY = target.y - h * 0.52;
      var sx = shakeIntensity > 0.2 ? (Math.random() - 0.5) * shakeIntensity : 0;
      var sy = shakeIntensity > 0.2 ? (Math.random() - 0.5) * shakeIntensity : 0;

      ctx.translate(-camX + sx, -camY + sy);

      // Solids
      for (var i = 0; i < world.solids.length; i++) {
        var s = world.solids[i];
        if (s.broken) continue;
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle || 0);
        if (s.material === 'glass') {
          ctx.fillStyle = 'rgba(255,255,255,0.72)';
        } else if (s.material === 'wood') {
          ctx.fillStyle = '#c89b62';
        } else if (s.sharp) {
          ctx.fillStyle = '#e53935';
        } else if (s.bounce > 0.7) {
          ctx.fillStyle = '#f5c518';
        } else {
          ctx.fillStyle = s.material === 'metal' ? '#4c535f' : '#2b3038';
        }
        ctx.fillRect(-s.w * 0.5, -s.h * 0.5, s.w, s.h);
        ctx.strokeStyle = '#111317';
        ctx.lineWidth = 2;
        ctx.strokeRect(-s.w * 0.5, -s.h * 0.5, s.w, s.h);
        ctx.restore();
      }

      // Movables
      var sp = global.TCSprites;
      for (var m = 0; m < world.movables.length; m++) {
        var mv = world.movables[m];
        if (mv.removed || mv.exploded) continue;
        if (sp && typeof sp.drawMovable === 'function') {
          sp.drawMovable(ctx, mv);
        } else {
          ctx.save();
          ctx.translate(mv.x, mv.y);
          ctx.rotate(mv.angle || 0);
          ctx.fillStyle = mv.explosive ? '#e53935' : '#f5c518';
          ctx.fillRect(-mv.w * 0.5, -mv.h * 0.5, mv.w, mv.h);
          ctx.restore();
        }
      }

      // Bike & Rider
      if (sp && typeof sp.drawMotorcycle === 'function') {
        sp.drawMotorcycle(ctx, world.bike, renderState);
      }
      if (world.rider.seated) {
        if (sp && typeof sp.drawSeatedRider === 'function') {
          sp.drawSeatedRider(ctx, world.bike, world.bike.chargeRatio || 0, renderState);
        }
      } else if (sp && typeof sp.drawRagdoll === 'function') {
        sp.drawRagdoll(ctx, world.rider, renderState);
      }

      // Fallback popups
      for (var p = 0; p < popups.length; p++) {
        var pop = popups[p];
        var alpha = clamp(pop.life / Math.max(0.05, pop.maxLife), 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = (pop.big ? '900 22px ' : '800 15px ') + 'Consolas, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#111317';
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      ctx.restore();
    }

    function buildRenderState(simDt, realDt, frameEvents) {
      var cfg = getConfig();
      var bike = world ? world.bike : null;
      var rider = world ? world.rider : null;
      var slowActive = slowMoTimer > 0;
      var chargeTime = bike ? (bike.chargeTime || 0) : 0;

      return {
        phase: phase,
        seated: rider ? Boolean(rider.seated) : true,
        dt: simDt,
        realDt: realDt,
        time: simTime,
        timeScale: slowActive ? SLOWMO_SCALE : 1.0,
        slowMo: slowActive,
        slowMoRatio: slowActive ? clamp(slowMoTimer / SLOWMO_DURATION, 0, 1) : 0,
        map: currentMap,
        mapId: currentMapId,
        score: run && run.scoringActive ? run.score : 0,
        rawScore: run && run.scoringActive ? run.rawScore : 0,
        highlightMult: run && run.scoringActive ? run.highlightMult : 1.0,
        encoreActive: Boolean(run && run.scoringActive && run.encoreTimer > 0),
        combo: run && run.scoringActive ? run.combo : 1,
        comboTimer: run ? run.comboTimer : 0,
        comboWindow: getScoringConfig().comboWindow,
        chargeTime: chargeTime,
        chargeRatio: bike ? (bike.chargeRatio || 0) : 0,
        chargeProgress: cfg && typeof cfg.getChargeProgress === 'function'
          ? cfg.getChargeProgress(chargeTime)
          : (bike ? (bike.chargeRatio || 0) : 0),
        chargeZone: bike ? (bike.chargeZone || 'idle') : 'idle',
        inPerfectZone: bike ? Boolean(bike.inPerfectZone) : false,
        overloadWarn: bike ? Boolean(bike.overloadWarn) : false,
        overloadRatio: bike ? (bike.overloadRatio || 0) : 0,
        isCharging: bike ? Boolean(bike.isCharging) : false,
        tucking: rider ? Boolean(rider.tucking) : false,
        twitchCooldown: rider ? (rider.twitchCooldown || 0) : 0,
        settleProgress: run && run.settleTimer > 0 ? clamp(run.settleTimer / SETTLE_WAIT_SEC, 0, 1) : 0,
        shake: shakeIntensity,
        popups: rendererHasPopupApi() ? [] : popups,
        events: frameEvents || [],
        input: getActiveInput()
      };
    }

    function updateBlastCameraZoom(realDt) {
      var targetMult = 1.0;
      if (world && world.rider && !world.rider.seated && phase === 'ragdoll') {
        var rc = getRiderCenter(world.rider);
        var rSpeed = rc ? (rc.speed || hypot(rc.vx || 0, rc.vy || 0)) : 0;
        var rVy = rc ? (rc.vy || 0) : 0;
        var speedPull = rSpeed > 480 ? clamp((rSpeed - 480) / 920, 0, 0.24) : 0;
        var blastPull = blastCameraTimer > 0 ? clamp(blastCameraTimer / 2.2, 0.25, 1) * 0.20 : 0;
        var airtimePull = (rVy < -240 && rSpeed > 520) ? 0.05 : 0;
        // 爆炸慢动作期间抵消渲染器慢镜微拉近，确保完整展示飞跃抛物线与撞击落点
        var slowMoCounter = (blastCameraTimer > 0 && (slowMoTimer > 0 || hitStopTimer > 0)) ? 0.11 : 0;
        var totalPull = Math.max(speedPull, blastPull) + airtimePull + slowMoCounter;
        targetMult = clamp(1.0 - totalPull, 0.64, 1.0);
      }

      var stepDt = clamp(realDt || 0, 0, 0.08);
      if (stepDt > 0) {
        var rate = targetMult < camZoomMult ? 5.2 : 2.4;
        var alpha = 1 - Math.exp(-rate * stepDt);
        camZoomMult += (targetMult - camZoomMult) * alpha;
        if (Math.abs(targetMult - camZoomMult) < 0.001) {
          camZoomMult = targetMult;
        }
      }
    }

    function renderFrame(simDt, realDt, frameEvents) {
      if (!world) return;
      updateBlastCameraZoom(realDt);
      var renderState = buildRenderState(simDt, realDt, frameEvents);
      if (renderer) {
        try {
          var cam = renderer.camera;
          if (cam && cam.initialized && lastAppliedCamZoomMult > 0.01 && lastAppliedCamZoomMult !== 1.0) {
            cam.zoom = cam.zoom / lastAppliedCamZoomMult;
            lastAppliedCamZoomMult = 1.0;
          }
          if (typeof renderer.update === 'function') {
            renderer.update(simDt, world, renderState);
          }
          if (cam && cam.initialized && camZoomMult < 0.999) {
            var baseZoom = cam.zoom;
            var adjustedZoom = clamp(baseZoom * camZoomMult, 0.36, 1.15);
            lastAppliedCamZoomMult = baseZoom > 0.01 ? (adjustedZoom / baseZoom) : 1.0;
            cam.zoom = adjustedZoom;
          } else {
            lastAppliedCamZoomMult = 1.0;
          }
          if (typeof renderer.render === 'function') {
            renderer.render(world, renderState);
            return;
          }
        } catch (_err) {
          // 渲染器异常时降级至基础绘制，避免黑屏卡死
        }
      }
      renderFallbackScene(renderState);
    }

    // -------------------- 60FPS 主循环 --------------------
    function tick(ts) {
      rafId = 0;
      if (!running) return;
      if (isHidden) {
        lastFrameMs = 0;
        return;
      }

      if (!lastFrameMs) {
        lastFrameMs = ts;
      }
      var rawDt = (ts - lastFrameMs) * 0.001;
      lastFrameMs = ts;
      var unscaledRealDt = clamp(rawDt, 0, MAX_FRAME_DT);

      // 顿帧(0.06s)、慢动作(0.55s @ 0.24x)、爆炸镜头计时与冷却严格按未缩放真实时间 rawDt 倒计时
      var inHitStop = false;
      if (hitStopTimer > 0) {
        hitStopTimer = Math.max(0, hitStopTimer - unscaledRealDt);
        if (hitStopTimer > 0) {
          inHitStop = true;
        } else if (pendingSlowMoDuration > 0) {
          slowMoTimer = Math.max(slowMoTimer, pendingSlowMoDuration);
          pendingSlowMoDuration = 0;
          if (renderer && typeof renderer.triggerSlowMo === 'function') {
            try {
              renderer.triggerSlowMo(slowMoTimer, SLOWMO_SCALE);
            } catch (_errSm) {
              // noop
            }
          }
        }
      } else if (slowMoTimer > 0) {
        slowMoTimer = Math.max(0, slowMoTimer - unscaledRealDt);
      }
      if (hitStopCooldown > 0) {
        hitStopCooldown = Math.max(0, hitStopCooldown - unscaledRealDt);
      }
      if (slowMoCooldown > 0) {
        slowMoCooldown = Math.max(0, slowMoCooldown - unscaledRealDt);
      }
      if (blastCameraTimer > 0) {
        blastCameraTimer = Math.max(0, blastCameraTimer - unscaledRealDt);
      }
      if (shakeIntensity > 0) {
        shakeIntensity = Math.max(0, shakeIntensity - unscaledRealDt * 34);
      }

      var timeScale = inHitStop ? 0 : (slowMoTimer > 0 ? SLOWMO_SCALE : 1.0);
      var simDt = 0;
      var frameEvents = [];
      var scoreBeforeFrame = run ? run.score : 0;

      if ((phase === 'ride' || phase === 'ragdoll') && world) {
        var seatedNow = Boolean(world.rider && world.rider.seated);
        var rawInput = getActiveInput();
        var input = seatedNow ? rawInput : { throttle: false, charge: rawInput.charge };

        if (!inHitStop) {
          var scaledDt = unscaledRealDt * timeScale;
          accumulator += scaledDt;
          var steps = 0;

          while (accumulator >= FIXED_DT && steps < MAX_SIM_STEPS) {
            var stepEvents = world.step(FIXED_DT, input);
            simTime += FIXED_DT;
            simDt += FIXED_DT;
            decayRunTimers(FIXED_DT);
            if (stepEvents && stepEvents.length) {
              handlePhysicsEvents(stepEvents);
              for (var e = 0; e < stepEvents.length; e++) {
                frameEvents.push(stepEvents[e]);
              }
            }
            accumulator -= FIXED_DT;
            steps++;
            // 本步刚触发顿帧时立刻定格在撞击/爆炸帧，后续步长顺延到顿帧结束
            if (hitStopTimer > 0) {
              accumulator = 0;
              break;
            }
          }
          if (steps >= MAX_SIM_STEPS && accumulator > FIXED_DT * 2) {
            accumulator = 0;
          }
        }

        // 若因某种原因离开车座未触发 eject 事件，兜底切换状态
        if (phase === 'ride' && world.rider && !world.rider.seated) {
          phase = 'ragdoll';
          run.scoringActive = true;
        }

        var frameScoreGain = run ? (run.score - scoreBeforeFrame) : 0;
        updateAudioRideLoops(input);
        checkAutoSettle(unscaledRealDt, frameScoreGain);
      }

      stepPopups(unscaledRealDt);
      renderFrame(simDt, unscaledRealDt, frameEvents);

      // 在当前帧渲染完成后抓拍最高能瞬间，确保定格图包含真实撞击画面
      if (pendingPolaroid) {
        flushPendingPolaroid();
      }

      updateHudAndTouch(false);

      if (running && !isHidden) {
        rafId = global.requestAnimationFrame(tick);
      }
    }

    function ensureLoopRunning() {
      running = true;
      if (!rafId && !isHidden) {
        lastFrameMs = 0;
        rafId = global.requestAnimationFrame(tick);
      }
    }

    // -------------------- 横屏双保险与竖屏提示条 --------------------
    function isPhysicalPortrait() {
      var vw = global.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 960;
      var vh = global.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 540;
      return vh > vw;
    }

    function isCompactViewport() {
      var vw = global.innerWidth || 960;
      var vh = global.innerHeight || 540;
      return isMobileDevice() || Math.min(vw, vh) <= 540;
    }

    function syncTouchDeviceClass(forceTouch) {
      var hasTouch = Boolean(forceTouch) || isMobileDevice() ||
        ('ontouchstart' in global) ||
        (typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0);
      if (hasTouch) {
        if (document.documentElement) document.documentElement.classList.add('is-touch-device');
        if (dom.appShell) dom.appShell.classList.add('is-touch-device');
      }
    }

    function updateOrientationUI() {
      var portrait = isPhysicalPortrait();

      // 若设备已真实旋转为横屏，自动退出 CSS 90° 虚拟横屏避免双重旋转
      if (!portrait && virtualLandscape) {
        virtualLandscape = false;
        if (dom.appShell) dom.appShell.classList.remove('is-virtual-landscape');
      }

      var showTip = !tipDismissed && !virtualLandscape && portrait && isCompactViewport();
      if (dom.landscapeTipBar) {
        dom.landscapeTipBar.classList.toggle('hidden', !showTip);
      }
      if (dom.appShell) {
        dom.appShell.classList.toggle('tip-dismissed', !showTip);
      }

      var active = Boolean(virtualLandscape || nativeLandscapeLocked);
      var btnLabel = virtualLandscape ? '还原' : '横屏';
      if (dom.btnHudLandscape) {
        dom.btnHudLandscape.classList.toggle('is-active', active);
        dom.btnHudLandscape.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      if (dom.hudLandscapeText) {
        dom.hudLandscapeText.textContent = btnLabel;
      }
      if (dom.btnStartLandscape) {
        dom.btnStartLandscape.classList.toggle('is-active', active);
        dom.btnStartLandscape.setAttribute('aria-pressed', active ? 'true' : 'false');
        dom.btnStartLandscape.textContent = virtualLandscape ? '退出横屏' : '横屏';
      }
    }

    function applyVirtualLandscape(enable) {
      virtualLandscape = Boolean(enable);
      if (dom.appShell) {
        dom.appShell.classList.toggle('is-virtual-landscape', virtualLandscape);
      }
      if (virtualLandscape) {
        tipDismissed = true;
      }
      updateOrientationUI();
      scheduleResizePass();
    }

    function tryExitNativeLandscape() {
      try {
        if (global.screen && global.screen.orientation && typeof global.screen.orientation.unlock === 'function') {
          global.screen.orientation.unlock();
        }
      } catch (_err1) {
        // noop
      }
      try {
        var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
        if (fsEl) {
          var exitFn = document.exitFullscreen || document.webkitExitFullscreen;
          if (typeof exitFn === 'function') {
            var p = exitFn.call(document);
            if (p && typeof p.catch === 'function') p.catch(function () {});
          }
        }
      } catch (_err2) {
        // noop
      }
    }

    function toggleLandscapeMode() {
      clearAllInputs();
      safeUnlockAudio();

      if (virtualLandscape) {
        nativeLandscapeLocked = false;
        tryExitNativeLandscape();
        applyVirtualLandscape(false);
        return;
      }

      if (nativeLandscapeLocked) {
        nativeLandscapeLocked = false;
        tryExitNativeLandscape();
        updateOrientationUI();
        scheduleResizePass();
        return;
      }

      // 已经处于真实横屏时，仅尝试进入全屏，绝不再旋转 90° 变成竖屏
      if (!isPhysicalPortrait()) {
        try {
          var docEl0 = document.documentElement;
          var reqFs0 = docEl0 && (docEl0.requestFullscreen || docEl0.webkitRequestFullscreen);
          if (typeof reqFs0 === 'function') {
            var p0 = reqFs0.call(docEl0);
            if (p0 && typeof p0.catch === 'function') p0.catch(function () {});
          }
        } catch (_errFs0) {
          // noop
        }
        updateOrientationUI();
        scheduleResizePass();
        return;
      }

      // 竖屏状态：优先尝试全屏 + orientation.lock('landscape')，不支持或被拒时自动降级为 CSS 90° 虚拟横屏
      var settledFallback = false;
      function fallbackToVirtual() {
        if (settledFallback) return;
        settledFallback = true;
        if (!isPhysicalPortrait()) {
          nativeLandscapeLocked = true;
          applyVirtualLandscape(false);
        } else {
          nativeLandscapeLocked = false;
          applyVirtualLandscape(true);
        }
      }

      var canLock = Boolean(
        global.screen &&
        global.screen.orientation &&
        typeof global.screen.orientation.lock === 'function'
      );

      if (!canLock) {
        fallbackToVirtual();
        return;
      }

      function attemptOrientationLock() {
        try {
          var lockPromise = global.screen.orientation.lock('landscape');
          if (lockPromise && typeof lockPromise.then === 'function') {
            lockPromise.then(function () {
              global.setTimeout(function () {
                if (!isPhysicalPortrait()) {
                  settledFallback = true;
                  nativeLandscapeLocked = true;
                  tipDismissed = true;
                  updateOrientationUI();
                  scheduleResizePass();
                } else {
                  fallbackToVirtual();
                }
              }, 160);
            }).catch(function () {
              fallbackToVirtual();
            });
          } else {
            global.setTimeout(fallbackToVirtual, 160);
          }
        } catch (_errLock) {
          fallbackToVirtual();
        }
      }

      try {
        var docEl = document.documentElement;
        var reqFs = docEl && (docEl.requestFullscreen || docEl.webkitRequestFullscreen);
        if (typeof reqFs === 'function') {
          var fsRes = reqFs.call(docEl);
          if (fsRes && typeof fsRes.then === 'function') {
            fsRes.then(attemptOrientationLock).catch(attemptOrientationLock);
          } else {
            attemptOrientationLock();
          }
        } else {
          attemptOrientationLock();
        }
      } catch (_errFs) {
        attemptOrientationLock();
      }
    }

    // -------------------- 事件绑定 --------------------
    function isTypingTarget(target) {
      if (!target || !target.tagName) return false;
      var tag = target.tagName.toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    }

    function isInsideInteractiveUI(target) {
      if (!target || typeof target.closest !== 'function') return false;
      return Boolean(
        target.closest('#hud') ||
        target.closest('#touchControls') ||
        target.closest('#landscapeTipBar') ||
        target.closest('.modal-backdrop') ||
        target.closest('button') ||
        target.closest('a')
      );
    }

    function syncTouchPressedImmediate() {
      var inp = getActiveInput();
      hudCache.leftPressed = inp.throttle;
      hudCache.rightPressed = inp.charge;
      if (dom.btnTouchLeft) dom.btnTouchLeft.classList.toggle('is-pressed', inp.throttle);
      if (dom.btnTouchRight) dom.btnTouchRight.classList.toggle('is-pressed', inp.charge);
    }

    function releasePointerId(pointerId) {
      var changed = false;
      if (inputState.leftPointers.delete(pointerId)) changed = true;
      if (inputState.rightPointers.delete(pointerId)) changed = true;
      if (inputState.mouseLeftPointers.delete(pointerId)) changed = true;
      if (inputState.mouseRightPointers.delete(pointerId)) changed = true;
      if (inputState.mouseLeftPointers.size === 0) inputState.key1Mouse = false;
      if (inputState.mouseRightPointers.size === 0) inputState.key2Mouse = false;
      if (changed) {
        syncTouchPressedImmediate();
      }
    }

    function getCanvasRelativeCoords(e) {
      if (!canvas) return { relX: 0.5, relY: 0.5 };
      var rect = canvas.getBoundingClientRect();
      var rw = Math.max(1, rect.width);
      var rh = Math.max(1, rect.height);
      if (virtualLandscape) {
        // 顺时针旋转 90° 后的屏幕坐标逆映射回游戏舞台逻辑方向
        return {
          relX: clamp((e.clientY - rect.top) / rh, 0, 1),
          relY: clamp(1 - (e.clientX - rect.left) / rw, 0, 1)
        };
      }
      return {
        relX: clamp((e.clientX - rect.left) / rw, 0, 1),
        relY: clamp((e.clientY - rect.top) / rh, 0, 1)
      };
    }

    function onKeyDown(e) {
      if (isTypingTarget(e.target)) return;
      safeUnlockAudio();
      var audio = getAudio();

      var code = e.code || '';
      var key = e.key || '';

      // 快捷重开 R
      if ((code === 'KeyR' || key === 'r' || key === 'R') && !e.repeat) {
        if (phase === 'ride' || phase === 'ragdoll' || phase === 'result') {
          e.preventDefault();
          restartRun();
          return;
        }
      }

      // 静音快捷键 M
      if ((code === 'KeyM' || key === 'm' || key === 'M') && !e.repeat) {
        e.preventDefault();
        if (audio && typeof audio.toggleMute === 'function') {
          audio.toggleMute();
          updateMuteButtonUI();
        }
        return;
      }

      // 结算快捷键（弹窗按 Enter 开局/重开）
      if (code === 'Enter' && !e.repeat) {
        if (phase === 'menu') {
          e.preventDefault();
          startRun(currentMapId);
          return;
        }
        if (phase === 'result') {
          e.preventDefault();
          restartRun();
          return;
        }
      }

      // 严格 2 键：键 1 (D / ArrowRight) —— 骑车油门；跳车后满 1.2s 且松开重按即结束本轮
      if (code === 'KeyD' || code === 'ArrowRight' || key === 'd' || key === 'D') {
        if (phase === 'ride' || phase === 'ragdoll') {
          e.preventDefault();
          var wasKey1 = inputState.key1Key;
          inputState.key1Key = true;
          if (phase === 'ragdoll' && run && !wasKey1 && run.endRoundArmed && run.postEjectTime >= END_ROUND_KEY_MIN_SEC && run.endRoundCooldown <= 0) {
            run.endRoundCooldown = 0.35;
            inputState.key1Key = false;
            settleRun();
          }
        }
        return;
      }

      // 严格 2 键：键 2 (Space / J)
      if (code === 'Space' || code === 'KeyJ' || key === ' ' || key === 'j' || key === 'J') {
        if (phase === 'ride' || phase === 'ragdoll') {
          e.preventDefault();
          inputState.key2Key = true;
        }
      }
    }

    function onKeyUp(e) {
      var code = e.code || '';
      var key = e.key || '';
      if (code === 'KeyD' || code === 'ArrowRight' || key === 'd' || key === 'D') {
        inputState.key1Key = false;
      } else if (code === 'Space' || code === 'KeyJ' || key === ' ' || key === 'j' || key === 'J') {
        inputState.key2Key = false;
      }
    }

    function onCanvasPointerDown(e) {
      if (phase !== 'ride' && phase !== 'ragdoll') return;
      if (e.target !== canvas || isInsideInteractiveUI(e.target)) return;

      safeUnlockAudio();

      // PC 鼠标仅在 pointerType === 'mouse' 且位于纯画布区域时生效，彻底隔离触屏兼容事件
      if (e.pointerType === 'mouse') {
        if (e.button === 0) {
          e.preventDefault();
          inputState.key1Mouse = true;
          inputState.mouseLeftPointers.add(e.pointerId);
        } else if (e.button === 2) {
          e.preventDefault();
          inputState.key2Mouse = true;
          inputState.mouseRightPointers.add(e.pointerId);
        } else {
          return;
        }
        if (typeof canvas.setPointerCapture === 'function') {
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch (_errCapM) {
            // noop
          }
        }
        syncTouchPressedImmediate();
        return;
      }

      // 触控/手写笔：将画布下半区左右两侧扩展为热区，避免大拇指按偏失灵
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        syncTouchDeviceClass(true);
        e.preventDefault();
        var pos = getCanvasRelativeCoords(e);
        if (pos.relY >= 0.45) {
          if (pos.relX < 0.5) {
            inputState.leftPointers.add(e.pointerId);
          } else {
            inputState.rightPointers.add(e.pointerId);
          }
          if (typeof canvas.setPointerCapture === 'function') {
            try {
              canvas.setPointerCapture(e.pointerId);
            } catch (_errCapT) {
              // noop
            }
          }
          syncTouchPressedImmediate();
        }
      }
    }

    function onGlobalPointerRelease(e) {
      releasePointerId(e.pointerId);
    }

    function bindTouchButton(btn, pointerSet) {
      if (!btn) return;

      btn.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.pointerType === 'touch') syncTouchDeviceClass(true);
        e.preventDefault();
        e.stopPropagation();
        safeUnlockAudio();
        if (phase !== 'ride' && phase !== 'ragdoll') return;

        // 跳车后左键改为「结束本轮」：前 0.9s 锁定，且需跳车后松开再按下才生效
        if (btn === dom.btnTouchLeft && phase === 'ragdoll') {
          if (run && run.endRoundArmed && run.postEjectTime >= END_ROUND_LOCK_SEC && run.endRoundCooldown <= 0) {
            run.endRoundCooldown = 0.35;
            settleRun();
          }
          return;
        }

        pointerSet.add(e.pointerId);
        if (typeof btn.setPointerCapture === 'function') {
          try {
            btn.setPointerCapture(e.pointerId);
          } catch (_err) {
            // noop
          }
        }
        syncTouchPressedImmediate();
      });

      function onRelease(e) {
        if (e.cancelable) e.preventDefault();
        releasePointerId(e.pointerId);
      }

      btn.addEventListener('pointerup', onRelease);
      btn.addEventListener('pointercancel', onRelease);
      btn.addEventListener('lostpointercapture', onRelease);

      // 兜底阻止老内核移动浏览器的滚动、缩放、长按菜单与兼容 mouse 冒泡
      btn.addEventListener('touchstart', function (e) {
        syncTouchDeviceClass(true);
        if (e.cancelable) e.preventDefault();
      }, { passive: false });
      btn.addEventListener('touchmove', function (e) {
        if (e.cancelable) e.preventDefault();
      }, { passive: false });
      btn.addEventListener('contextmenu', function (e) {
        e.preventDefault();
      });
    }

    function bindDomEvents() {
      // 地图卡片选择
      for (var i = 0; i < dom.mapCards.length; i++) {
        (function (card) {
          card.addEventListener('click', function () {
            safeUnlockAudio();
            var audio = getAudio();
            if (audio && typeof audio.playClick === 'function') audio.playClick();
            var mapId = card.getAttribute('data-map-id');
            if (mapId) selectMap(mapId);
          });
        })(dom.mapCards[i]);
      }

      if (dom.btnStartGame) {
        dom.btnStartGame.addEventListener('click', function () {
          safeUnlockAudio();
          var audio = getAudio();
          if (audio && typeof audio.playClick === 'function') audio.playClick();
          startRun(currentMapId);
        });
      }

      if (dom.btnStartLeaderboard) {
        dom.btnStartLeaderboard.addEventListener('click', openLeaderboard);
      }

      if (dom.btnHudMaps) {
        dom.btnHudMaps.addEventListener('click', function () {
          safeUnlockAudio();
          var audio = getAudio();
          if (audio && typeof audio.playClick === 'function') audio.playClick();
          openStartModal();
        });
      }

      if (dom.btnHudRestart) {
        dom.btnHudRestart.addEventListener('click', function () {
          safeUnlockAudio();
          var audio = getAudio();
          if (audio && typeof audio.playClick === 'function') audio.playClick();
          restartRun();
        });
      }

      if (dom.btnHudMute) {
        dom.btnHudMute.addEventListener('click', function () {
          safeUnlockAudio();
          var audio = getAudio();
          if (audio && typeof audio.toggleMute === 'function') {
            audio.toggleMute();
          }
          updateMuteButtonUI();
        });
      }

      if (dom.btnHudLandscape) {
        dom.btnHudLandscape.addEventListener('click', function () {
          var audio = getAudio();
          if (audio && typeof audio.playClick === 'function') audio.playClick();
          toggleLandscapeMode();
        });
      }

      if (dom.btnStartLandscape) {
        dom.btnStartLandscape.addEventListener('click', function () {
          var audio = getAudio();
          if (audio && typeof audio.playClick === 'function') audio.playClick();
          toggleLandscapeMode();
        });
      }

      if (dom.btnTipLandscape) {
        dom.btnTipLandscape.addEventListener('click', function () {
          var audio = getAudio();
          if (audio && typeof audio.playClick === 'function') audio.playClick();
          toggleLandscapeMode();
        });
      }

      if (dom.btnTipDismiss) {
        dom.btnTipDismiss.addEventListener('click', function () {
          tipDismissed = true;
          updateOrientationUI();
        });
      }

      if (dom.btnResultRestart) {
        dom.btnResultRestart.addEventListener('click', function () {
          safeUnlockAudio();
          var audio = getAudio();
          if (audio && typeof audio.playClick === 'function') audio.playClick();
          restartRun();
        });
      }

      if (dom.btnResultMaps) {
        dom.btnResultMaps.addEventListener('click', function () {
          safeUnlockAudio();
          var audio = getAudio();
          if (audio && typeof audio.playClick === 'function') audio.playClick();
          openStartModal();
        });
      }

      if (dom.btnResultLeaderboard) {
        dom.btnResultLeaderboard.addEventListener('click', openLeaderboard);
      }

      bindTouchButton(dom.btnTouchLeft, inputState.leftPointers);
      bindTouchButton(dom.btnTouchRight, inputState.rightPointers);

      if (dom.touchControls) {
        dom.touchControls.addEventListener('contextmenu', function (e) {
          e.preventDefault();
        });
      }

      if (canvas) {
        canvas.addEventListener('pointerdown', onCanvasPointerDown);
        canvas.addEventListener('pointerup', onGlobalPointerRelease);
        canvas.addEventListener('pointercancel', onGlobalPointerRelease);
        canvas.addEventListener('lostpointercapture', onGlobalPointerRelease);
        canvas.addEventListener('touchstart', function (e) {
          if (phase === 'ride' || phase === 'ragdoll') {
            if (e.cancelable) e.preventDefault();
          }
        }, { passive: false });
        canvas.addEventListener('touchmove', function (e) {
          if (phase === 'ride' || phase === 'ragdoll') {
            if (e.cancelable) e.preventDefault();
          }
        }, { passive: false });
        canvas.addEventListener('contextmenu', function (e) {
          e.preventDefault();
        });
      }

      global.addEventListener('keydown', onKeyDown, { passive: false });
      global.addEventListener('keyup', onKeyUp);
      global.addEventListener('pointerup', onGlobalPointerRelease);
      global.addEventListener('pointercancel', onGlobalPointerRelease);
      global.addEventListener('resize', scheduleResizePass);
      global.addEventListener('orientationchange', scheduleResizePass);
      if (global.visualViewport && typeof global.visualViewport.addEventListener === 'function') {
        global.visualViewport.addEventListener('resize', scheduleResizePass);
      }

      function onWindowLoseFocus() {
        clearAllInputs();
        var audio = getAudio();
        if (audio && typeof audio.stopAllLoops === 'function') {
          audio.stopAllLoops();
        }
      }
      global.addEventListener('blur', onWindowLoseFocus);
      global.addEventListener('pagehide', onWindowLoseFocus);

      document.addEventListener('visibilitychange', function () {
        isHidden = document.visibilityState === 'hidden';
        if (isHidden) {
          clearAllInputs();
          lastFrameMs = 0;
          if (rafId) {
            global.cancelAnimationFrame(rafId);
            rafId = 0;
          }
          var audio = getAudio();
          if (audio && typeof audio.stopAllLoops === 'function') {
            audio.stopAllLoops();
          }
        } else {
          scheduleResizePass();
          if (running && !rafId) {
            lastFrameMs = 0;
            rafId = global.requestAnimationFrame(tick);
          }
        }
      });
    }

    function queryDom() {
      dom.appShell = document.getElementById('app');
      canvas = document.getElementById('gameCanvas');
      dom.landscapeTipBar = document.getElementById('landscapeTipBar');
      dom.btnTipLandscape = document.getElementById('btnTipLandscape');
      dom.btnTipDismiss = document.getElementById('btnTipDismiss');

      dom.hud = document.getElementById('hud');
      dom.hitFeed = document.getElementById('hitFeed');
      dom.hudMapBadge = document.getElementById('hudMapBadge');
      dom.hudScore = document.getElementById('hudScore');
      dom.hudHighlightMult = document.getElementById('hudHighlightMult');
      dom.hudEncoreBadge = document.getElementById('hudEncoreBadge');
      dom.hudComboWrap = document.getElementById('hudComboWrap');
      dom.hudCombo = document.getElementById('hudCombo');
      dom.hudComboBar = document.getElementById('hudComboBar');
      dom.btnHudMaps = document.getElementById('btnHudMaps');
      dom.btnHudRestart = document.getElementById('btnHudRestart');
      dom.btnHudMute = document.getElementById('btnHudMute');
      dom.btnHudLandscape = document.getElementById('btnHudLandscape');
      dom.hudLandscapeText = document.getElementById('hudLandscapeText');

      dom.touchControls = document.getElementById('touchControls');
      dom.btnTouchLeft = document.getElementById('btnTouchLeft');
      dom.touchLeftLabel = document.getElementById('touchLeftLabel');
      dom.touchLeftSub = document.getElementById('touchLeftSub');
      dom.btnTouchRight = document.getElementById('btnTouchRight');
      dom.touchRightLabel = document.getElementById('touchRightLabel');
      dom.touchRightSub = document.getElementById('touchRightSub');
      dom.touchChargeFill = document.getElementById('touchChargeFill');

      dom.startModal = document.getElementById('startModal');
      dom.btnStartLandscape = document.getElementById('btnStartLandscape');
      dom.mapSelectGrid = document.getElementById('mapSelectGrid');
      dom.mapCards = dom.mapSelectGrid
        ? Array.prototype.slice.call(dom.mapSelectGrid.querySelectorAll('.map-card[data-map-id]'))
        : [];
      dom.btnStartGame = document.getElementById('btnStartGame');
      dom.btnStartLeaderboard = document.getElementById('btnStartLeaderboard');

      dom.resultModal = document.getElementById('resultModal');
      dom.polaroidImg = document.getElementById('polaroidImg');
      dom.polaroidPlaceholder = document.getElementById('polaroidPlaceholder');
      dom.resultTitle = document.getElementById('resultTitle');
      dom.polaroidCaption = document.getElementById('polaroidCaption');
      dom.resultMapName = document.getElementById('resultMapName');
      dom.resultNewBest = document.getElementById('resultNewBest');
      dom.resultTotalScore = document.getElementById('resultTotalScore');
      dom.resultMaxCombo = document.getElementById('resultMaxCombo');
      dom.resultHitCount = document.getElementById('resultHitCount');
      dom.resultChainBonus = document.getElementById('resultChainBonus');
      dom.resultBikeBonus = document.getElementById('resultBikeBonus');
      dom.resultSpecialBonus = document.getElementById('resultSpecialBonus');
      dom.resultMultSummary = document.getElementById('resultMultSummary');
      dom.resultHighlightBadges = document.getElementById('resultHighlightBadges');
      dom.btnResultRestart = document.getElementById('btnResultRestart');
      dom.btnResultMaps = document.getElementById('btnResultMaps');
      dom.btnResultLeaderboard = document.getElementById('btnResultLeaderboard');
    }

    function init() {
      if (initialized) return;
      initialized = true;
      queryDom();
      currentMapId = resolveValidMapId(currentMapId);
      if (records.lastMapId !== currentMapId) {
        records.lastMapId = currentMapId;
        saveRecords(records);
      }
      syncTouchDeviceClass(false);
      initRenderer();
      updateOrientationUI();
      resizeCanvas();
      updateMuteButtonUI();
      bindDomEvents();
      loadMapWorld(currentMapId);
      updateMapCardsUI();
      phase = 'menu';
      renderFrame(0, 0, []);
      ensureLoopRunning();
    }

    function getState() {
      var stageSize = getStageCssSize();
      return {
        phase: phase,
        mapId: currentMapId,
        score: run && run.scoringActive ? run.score : 0,
        rawScore: run && run.scoringActive ? run.rawScore : 0,
        highlightMult: run ? run.highlightMult : 1.0,
        highlightCounts: run ? Object.assign({}, run.highlightCounts) : {},
        highlightOrder: run ? run.highlightOrder.slice() : [],
        highlightCount: getTotalHighlightTriggers(),
        encoreTimer: run ? run.encoreTimer : 0,
        shatterMomentumTimer: run ? run.shatterMomentumTimer : 0,
        shatterMomentumMult: run ? run.shatterMomentumMult : 1.0,
        breakableChainCount: run ? run.breakableChainCount : 0,
        breakableChainTimer: run ? run.breakableChainTimer : 0,
        combo: run && run.scoringActive ? run.combo : 1,
        maxCombo: run ? run.maxCombo : 1,
        hitCount: run ? run.hitCount : 0,
        chainBonus: run ? run.chainBonus : 0,
        bikeBonus: run ? run.bikeBonus : 0,
        specialBonus: run ? run.specialBonus : 0,
        hitStopActive: hitStopTimer > 0,
        slowMoActive: slowMoTimer > 0,
        settleTimer: run ? run.settleTimer : 0,
        settleWaitSec: SETTLE_WAIT_SEC,
        seated: world && world.rider ? world.rider.seated : true,
        input: getActiveInput(),
        leftPointerCount: inputState.leftPointers.size,
        rightPointerCount: inputState.rightPointers.size,
        virtualLandscape: virtualLandscape,
        rendererActive: Boolean(renderer),
        canvasWidth: canvas ? canvas.width : 0,
        canvasHeight: canvas ? canvas.height : 0,
        stageWidth: stageSize.width,
        stageHeight: stageSize.height,
        world: world
      };
    }

    return {
      STORAGE_KEY: STORAGE_KEY,
      init: init,
      start: startRun,
      restart: restartRun,
      selectMap: selectMap,
      openStartModal: openStartModal,
      openLeaderboard: openLeaderboard,
      toggleLandscape: toggleLandscapeMode,
      settleNow: settleRun,
      getState: getState,
      getRecords: function () { return loadRecords(); }
    };
  }

  var TCGame = createGameController();
  global.TCGame = TCGame;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        TCGame.init();
      });
    } else {
      TCGame.init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
