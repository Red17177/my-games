(function (global) {
  'use strict';

  /**
   * 《会大笑的奶蛙》柔体弹簧物理、6 大热区、5 种手势、摇晃检测与五阶情绪状态机
   * 挂载到全局 window.LaughPhysics
   */

  var Cfg = global.LaughConfig || {};

  // ==================== 1. 弹簧阻尼工具 ====================

  function createSpring(stiffness, damping, initial) {
    return {
      value: initial || 0,
      target: initial || 0,
      velocity: 0,
      stiffness: stiffness || 180,
      damping: damping || 12
    };
  }

  function stepSpring(s, dt) {
    var force = (s.target - s.value) * s.stiffness;
    var damp = -s.velocity * s.damping;
    s.velocity += (force + damp) * dt;
    s.value += s.velocity * dt;
    return s.value;
  }

  function impulseSpring(s, dv) {
    s.velocity += dv;
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  // ==================== 2. 舞台坐标与状态初始化 ====================

  var layout = {
    width: 800,
    height: 600,
    cx: 400,
    cy: 340,
    unit: 180,
    floorY: 540
  };

  var callbacks = {
    onInteract: null,
    onLaughTrigger: null,
    onLevelChange: null,
    onEvent: null
  };

  var activePropId = null;
  var wardrobeRef = { head: 'none', belly: 'none', doodle: 'none', held: 'none' };
  var sceneRef = 'white_studio';
  var challengeLockDecay = false;

  // 核心物理与情绪状态
  var state = {
    time: 0,
    heat: 0,
    level: 0,
    prevLevel: 0,
    audioAmp: 0,

    // 特殊阶段计时器
    hypoxiaActive: false,
    hypoxiaTimer: 0,
    hypoxiaTotal: 6.0,
    lv4Timer: 0,
    lv4ModeTimer: 0,
    lv4Mode: 'arch', // 'arch' 仰天捧腹 | 'hunch' 弯腰捧腹
    prevAudioAmp: 0,
    exhaustedTimer: 0,
    dizzyTimer: 0,
    sourSpicyTimer: 0,
    sourSpicyPendingBurst: false,
    headQuestionTimer: 0,
    footSitTimer: 0,
    mouthForcedTimer: 0,
    lastInteractAt: -10,
    lastLaughAt: -10,
    lastTickleSfxAt: -10,
    lastPropTriggerAt: -10,
    lastRubAt: -10,

    // 连击系统
    comboCount: 0,
    lastTapAt: -10,
    rapidTapActive: false,

    // 弹簧阻尼柔体
    springs: {
      bellyX: createSpring(150, 8.5, 0),
      bellyY: createSpring(150, 8.5, 0),
      bellyScaleX: createSpring(190, 9.5, 1),
      bellyScaleY: createSpring(190, 9.5, 1),
      bellyDent: createSpring(240, 11, 0),
      cheekLX: createSpring(220, 10, 0),
      cheekLY: createSpring(220, 10, 0),
      cheekRX: createSpring(220, 10, 0),
      cheekRY: createSpring(220, 10, 0),
      mouthPull: createSpring(210, 12, 0),
      headTilt: createSpring(140, 9.5, 0),       // 左右歪头弧度
      headPitch: createSpring(150, 10.5, 0),     // 仰头(>0)/低头(<0)
      bodyBend: createSpring(145, 10.5, 0),      // 弯腰驼背捧腹程度 (0~1.1)
      leanBack: createSpring(135, 10.0, 0),      // 仰天大幅度后仰程度 (0~1.1)
      bodySquash: createSpring(200, 10, 0),      // 整体挤压(-)/拉伸(+)
      bodyBounceY: createSpring(170, 9.5, 0),    // 上下弹跳位移
      bodyOffsetX: createSpring(140, 10, 0),     // 左右晃动位移
      footDodgeL: createSpring(220, 11, 0),      // 左脚躲避抬起
      footDodgeR: createSpring(220, 11, 0),      // 右脚躲避抬起
      sitProgress: createSpring(95, 10, 0),      // 坐地/扎马步重心下沉进度
      collapseProgress: createSpring(110, 10, 0), // Lv.4 捧腹狂笑高潮强度 (0~1)
      sunglassesSlip: createSpring(160, 10, 0),  // 墨镜滑落程度
      faceSquash: createSpring(210, 12, 0),      // 酸辣皱脸收缩程度
      fanFlutter: createSpring(260, 14, 0)       // 电风扇强风力
    },

    // 肚皮果冻波纹
    bellyRipples: [],

    // 假发独立飞散物理
    wig: {
      detached: false,
      x: 0,
      y: -1.08,
      vx: 0,
      vy: 0,
      angle: 0,
      vAngle: 0,
      timer: 0
    },

    // 紧绷西装崩飞纽扣物理
    buttonsPopped: false,
    buttonsResetTimer: 0,
    flyingButtons: [],

    // 漂浮视觉微特效（问号/羽毛/金星/眼泪/哈哈字/火焰）
    particles: [],

    // 指针与道具交互态
    pointer: {
      isDown: false,
      x: 0,
      y: 0,
      lx: 0,
      ly: 0,
      startX: 0,
      startY: 0,
      startLx: 0,
      startLy: 0,
      prevX: 0,
      prevY: 0,
      downTime: 0,
      totalDist: 0,
      speed: 0,
      rubAccum: 0,
      lastDirX: 0,
      lastDirY: 0,
      dirFlips: 0,
      zone: null,
      gesture: 'none',       // none | tap | rapid_tap | rub | drag | prop_use
      pinchSide: 0,          // -1 左脸颊, +1 右脸颊
      hasTriggeredDrag: false
    },

    // 道具实时反馈（供 renderer 渲染风扇气流、尖叫鸡压缩、麦克风距离等）
    propState: {
      active: false,
      x: 0,
      y: 0,
      lx: 0,
      ly: 0,
      angle: 0,
      squeeze: 0,
      windPower: 0,
      micProximity: 0,
      fanSpin: 0
    },

    // 镜头震动
    cameraShake: 0,

    // 眨眼计时
    blinkTimer: 2.6,
    blinkProgress: 0,

    // 眼睛注视目标（本地偏移 -1~1）
    lookX: 0,
    lookY: 0,

    // 最近一次触发的交互记录
    lastZone: null,
    lastGesture: 'none',
    shakeCooldown: 0
  };

  // ==================== 3. 布局与坐标转换 ====================

  function setLayout(width, height) {
    layout.width = Math.max(320, width || 800);
    layout.height = Math.max(320, height || 600);
    var isPortrait = layout.height > layout.width;
    layout.cx = layout.width * 0.5;
    layout.cy = layout.height * (isPortrait ? 0.56 : 0.57);
    // 统一缩放基数：保证手机竖屏与电脑宽屏下奶蛙完整露脚且不顶住 HUD
    layout.unit = Math.min(layout.width * (isPortrait ? 0.43 : 0.31), layout.height * 0.325);
    layout.floorY = layout.cy + layout.unit * 1.03;
  }

  function screenToLocal(x, y) {
    return {
      lx: (x - layout.cx) / layout.unit,
      ly: (y - layout.cy) / layout.unit
    };
  }

  function localToScreen(lx, ly) {
    return {
      x: layout.cx + lx * layout.unit,
      y: layout.cy + ly * layout.unit
    };
  }

  // ==================== 4. 6 大精细热区碰撞检测 ====================

  function insideEllipse(px, py, cx, cy, rx, ry) {
    var dx = (px - cx) / rx;
    var dy = (py - cy) / ry;
    return (dx * dx + dy * dy) <= 1;
  }

  /**
   * 检测本地坐标落在奶蛙哪个部位
   * 优先级：嘴巴 -> 脸颊 -> 脑袋 -> 脚底板 -> 腋下腰侧 -> 大肚皮
   */
  function hitTestZone(lx, ly) {
    var bend = Math.max(0, state.springs.bodyBend.value);
    var leanBack = state.springs.leanBack ? Math.max(0, state.springs.leanBack.value) : 0;
    var sit = state.springs.sitProgress.value;

    // 根据弯腰/后仰/下蹲修正头部和身体热区中心
    var headOffsetY = bend * 0.28 + leanBack * 0.04 + sit * 0.14;
    var headOffsetX = -bend * 0.26 + leanBack * 0.20 + state.springs.headTilt.value * 0.16;
    var bodyOffsetY = sit * 0.14;

    // 1. 嘴巴（优先级最高，方便扒拉掰嘴）
    if (insideEllipse(lx, ly, headOffsetX, -0.66 + headOffsetY, 0.17, 0.12)) {
      return 'mouth';
    }

    // 2. 左右脸颊（软乎乎可拖拽捏脸）
    if (
      insideEllipse(lx, ly, headOffsetX - 0.21, -0.74 + headOffsetY, 0.13, 0.14) ||
      insideEllipse(lx, ly, headOffsetX + 0.21, -0.74 + headOffsetY, 0.13, 0.14)
    ) {
      return 'cheek';
    }

    // 3. 脑袋（额头/眼睛/头顶）
    if (insideEllipse(lx, ly, headOffsetX, -0.84 + headOffsetY, 0.33, 0.28)) {
      return 'head';
    }

    // 4. 左右脚底板（敏感脚心）
    if (
      insideEllipse(lx, ly, -0.29, 0.87 + bodyOffsetY * 0.3, 0.24, 0.2) ||
      insideEllipse(lx, ly, 0.29, 0.87 + bodyOffsetY * 0.3, 0.24, 0.2)
    ) {
      return 'foot';
    }

    // 5. 左右腋下与腰侧（怕痒区）
    if (
      insideEllipse(lx, ly, -0.49, -0.14 + bodyOffsetY, 0.2, 0.28) ||
      insideEllipse(lx, ly, 0.49, -0.14 + bodyOffsetY, 0.2, 0.28)
    ) {
      return 'armpit';
    }

    // 6. 核心奶油大肚皮（最宽容的交互区）
    if (insideEllipse(lx, ly, 0, 0.06 + bodyOffsetY, 0.56, 0.56)) {
      return 'belly';
    }

    // 腿部区域归类到脚底/肚皮边缘
    if (insideEllipse(lx, ly, 0, 0.62 + bodyOffsetY * 0.5, 0.45, 0.28)) {
      return 'foot';
    }

    return null;
  }

  // ==================== 5. 粒子与物理道具飞散 ====================

  function spawnParticle(type, lx, ly, opts) {
    opts = opts || {};
    state.particles.push({
      type: type, // 'question' | 'ha' | 'tear' | 'feather' | 'star' | 'flame' | 'note' | 'spark' | 'sweat'
      x: lx,
      y: ly,
      vx: opts.vx !== undefined ? opts.vx : randRange(-0.45, 0.45),
      vy: opts.vy !== undefined ? opts.vy : randRange(-1.1, -0.5),
      gravity: opts.gravity !== undefined ? opts.gravity : 1.2,
      size: opts.size || 1,
      rotation: opts.rotation || randRange(-0.4, 0.4),
      vRot: opts.vRot !== undefined ? opts.vRot : randRange(-3, 3),
      alpha: 1,
      life: 0,
      maxLife: opts.maxLife || 1.1,
      text: opts.text || '',
      color: opts.color || '#FFD23F'
    });
    if (state.particles.length > 75) {
      state.particles.shift();
    }
  }

  function addBellyRipple(lx, ly, strength) {
    state.bellyRipples.push({
      lx: clamp(lx, -0.45, 0.45),
      ly: clamp(ly, -0.35, 0.45),
      radius: 0.04,
      maxRadius: 0.34 + (strength || 1) * 0.22,
      alpha: 0.85,
      strength: strength || 1
    });
    if (state.bellyRipples.length > 8) {
      state.bellyRipples.shift();
    }
  }

  function launchWig(windDirX, extraPower) {
    if (wardrobeRef.head !== 'wig' || state.wig.detached) return false;
    var dir = windDirX || (Math.random() > 0.5 ? 1 : -1);
    var p = extraPower || 1;
    state.wig.detached = true;
    state.wig.x = 0;
    state.wig.y = -1.06;
    state.wig.vx = dir * (1.25 + Math.random() * 0.65) * p;
    state.wig.vy = -(1.95 + Math.random() * 0.55) * p;
    state.wig.angle = 0;
    state.wig.vAngle = dir * (8.5 + Math.random() * 4.5);
    state.wig.timer = 4.6;

    emitEvent('wig_flew_off', { dir: dir });
    return true;
  }

  function resetWig() {
    state.wig.detached = false;
    state.wig.x = 0;
    state.wig.y = -1.06;
    state.wig.vx = 0;
    state.wig.vy = 0;
    state.wig.angle = 0;
    state.wig.vAngle = 0;
    state.wig.timer = 0;
  }

  function popSuitButtons() {
    if (wardrobeRef.belly !== 'tight_suit' || state.buttonsPopped) return false;
    state.buttonsPopped = true;
    state.buttonsResetTimer = 5.5;
    state.flyingButtons = [];

    for (var i = 0; i < 3; i++) {
      var side = i === 1 ? (Math.random() > 0.5 ? 1 : -1) : (i === 0 ? -1 : 1);
      state.flyingButtons.push({
        x: 0.01 * side,
        y: -0.05 + i * 0.16,
        vx: side * randRange(1.4, 2.7),
        vy: randRange(-1.7, -0.7),
        angle: 0,
        vAngle: side * randRange(10, 18),
        radius: 0.038,
        life: 0,
        maxLife: 2.6,
        alpha: 1
      });
    }
    state.cameraShake = Math.max(state.cameraShake, 0.35);
    emitEvent('buttons_popped', {});
    return true;
  }

  function emitEvent(name, payload) {
    if (callbacks.onEvent) {
      callbacks.onEvent(name, payload || {});
    }
  }

  // ==================== 6. 情绪状态机与热度管理 ====================

  function addHeat(amount, meta) {
    meta = meta || {};
    var sm = Cfg.STATE_MACHINE || {};
    var now = state.time;

    // 精疲力竭期间，热度上升非常缓慢，直到喘完气
    if (state.exhaustedTimer > 0) {
      amount *= 0.18;
    }

    // 声控陪笑增幅同步下调，避免喊一声直接满笑
    if (meta.gesture === 'voice') {
      amount *= 0.45;
    }

    // 连击加成
    var comboMult = 1 + Math.min(state.comboCount, 15) * 0.05;
    comboMult = Math.min(sm.maxComboMultiplier || 1.75, comboMult);
    var delta = amount * (meta.ignoreCombo ? 1 : comboMult);

    state.lastInteractAt = now;

    if (!state.hypoxiaActive) {
      state.heat = clamp(state.heat + delta, 0, sm.maxHeat || 100);
    }

    updateEmotionLevel(meta);

    if (callbacks.onInteract) {
      callbacks.onInteract({
        zone: meta.zone || state.lastZone,
        gesture: meta.gesture || state.lastGesture,
        prop: meta.prop || activePropId,
        heatDelta: delta,
        heat: state.heat,
        level: state.level,
        voiceOverride: meta.voiceOverride || null
      });
    }
  }

  function setHeatImmediate(val) {
    state.heat = clamp(val, 0, 100);
    state.hypoxiaActive = false;
    state.exhaustedTimer = 0;
    state.lv4Timer = 0;
    state.lv4ModeTimer = 0;
    state.lv4Mode = 'arch';
    state.prevAudioAmp = 0;
    if (state.springs.leanBack) {
      state.springs.leanBack.target = 0;
      state.springs.leanBack.value = 0;
      state.springs.leanBack.velocity = 0;
    }
    updateEmotionLevel({ silent: true });
  }

  function enterHypoxia() {
    var sm = Cfg.STATE_MACHINE || {};
    state.hypoxiaActive = true;
    state.hypoxiaTotal = randRange(sm.hypoxiaDurationMin || 5.0, sm.hypoxiaDurationMax || 8.0);
    state.hypoxiaTimer = state.hypoxiaTotal;
    state.lv4Timer = 0;
    state.lv4ModeTimer = 0;
    state.lv4Mode = 'arch';
    state.heat = 100;
    state.level = 4;
    state.cameraShake = Math.max(state.cameraShake, 0.72);

    // 进入 Lv.4 瞬间：先猛地大幅度仰头后仰张嘴猛笑（经典仰天捧腹起手势）
    if (state.springs.leanBack) {
      state.springs.leanBack.target = 1.05;
      impulseSpring(state.springs.leanBack, 5.8);
    }
    state.springs.bodyBend.target = 0;
    impulseSpring(state.springs.headPitch, 4.8);
    impulseSpring(state.springs.bellyScaleX, 3.2);
    impulseSpring(state.springs.bellyScaleY, -2.8);
    impulseSpring(state.springs.bellyDent, 3.2);
    impulseSpring(state.springs.bodySquash, 1.9);
    addBellyRipple(-0.18, 0.06, 1.15);
    addBellyRipple(0.18, 0.06, 1.15);

    // 缺氧大笑时如果穿着紧绷西装或假发，立刻崩飞
    popSuitButtons();
    launchWig(Math.random() > 0.5 ? 1 : -1, 1.15);

    emitEvent('hypoxia_start', { duration: state.hypoxiaTotal });
  }

  function updateEmotionLevel(meta) {
    meta = meta || {};
    var sm = Cfg.STATE_MACHINE || {};
    var oldLevel = state.level;

    if (state.hypoxiaActive) {
      state.level = 4;
    } else if (state.heat >= (sm.hypoxiaTriggerThreshold || 99)) {
      enterHypoxia();
    } else if (Cfg.getEmotionLevelByHeat) {
      state.level = Cfg.getEmotionLevelByHeat(state.heat).level;
    } else {
      state.level = state.heat >= 80 ? 3 : (state.heat >= 55 ? 2 : (state.heat >= 28 ? 1 : 0));
    }

    if (state.level !== oldLevel) {
      state.prevLevel = oldLevel;

      // 升级到 Lv.3 时，紧绷西装有极高概率崩扣，假发也会晃飞
      if (state.level >= 3 && oldLevel < 3) {
        popSuitButtons();
        if (wardrobeRef.head === 'wig' && Math.random() < 0.55) {
          launchWig(Math.random() > 0.5 ? 1 : -1, 0.95);
        }
      }

      if (!meta.silent && callbacks.onLevelChange) {
        callbacks.onLevelChange(state.level, oldLevel, state.heat);
      }
    }
  }

  function requestLaugh(level, options) {
    options = options || {};
    var minGap = options.minGap !== undefined ? options.minGap : 0.42;
    if (!options.force && state.time - state.lastLaughAt < minGap) {
      return false;
    }
    state.lastLaughAt = state.time;

    // 晕笑状态下默认偏爱晕笑声
    var voiceOverride = options.voiceOverride || (state.dizzyTimer > 0.2 ? 'dizzy' : null);

    if (callbacks.onLaughTrigger) {
      callbacks.onLaughTrigger({
        level: Math.max(1, Math.min(4, level || Math.max(1, state.level))),
        voiceOverride: voiceOverride,
        zone: options.zone || state.lastZone,
        gesture: options.gesture || state.lastGesture,
        short: !!options.short,
        forceImmediate: !!options.forceImmediate
      });
    }
    return true;
  }

  // ==================== 7. 5 种手势与 6 大热区互动响应 ====================

  function handleZoneTap(zone, lx, ly) {
    var zonesCfg = Cfg.BODY_ZONES || {};
    var zCfg = zonesCfg[zone] || { tapHeat: 3.5, slapPitch: 1.0 };

    // 连击检测
    var sm = Cfg.STATE_MACHINE || {};
    if (state.time - state.lastTapAt <= (sm.comboWindowSec || 1.1)) {
      state.comboCount = Math.min(20, state.comboCount + 1);
    } else {
      state.comboCount = 1;
    }
    state.lastTapAt = state.time;
    state.rapidTapActive = state.comboCount >= 3;

    var gesture = state.rapidTapActive ? 'rapid_tap' : 'tap';
    state.lastZone = zone;
    state.lastGesture = gesture;

    // 针对 6 大热区的专属物理反馈
    if (zone === 'belly') {
      // 大肚皮：果冻凹陷 + 回弹波纹 + 拍打咚咚闷响
      impulseSpring(state.springs.bellyDent, 7.5);
      impulseSpring(state.springs.bellyScaleX, 2.4);
      impulseSpring(state.springs.bellyScaleY, -2.0);
      impulseSpring(state.springs.bodySquash, -1.8);
      addBellyRipple(lx, ly, 1.15);
      emitEvent('slap', { zone: 'belly', pitch: zCfg.slapPitch, power: 1.0 });

      // 连续猛拍偶发漏气/放屁彩蛋音效
      if (state.comboCount >= 5 && Math.random() < 0.22) {
        emitEvent('prop_sfx', { effect: Math.random() < 0.5 ? 'fart' : 'leak' });
      }
      addHeat(zCfg.tapHeat, { zone: 'belly', gesture: gesture });
      if (state.level >= 1 || state.comboCount >= 2) {
        requestLaugh(Math.max(1, state.level), { zone: 'belly', gesture: gesture });
      }
    } else if (zone === 'head' || zone === 'cheek') {
      // 脑袋/脸颊：轻拍歪头冒问号
      var tiltDir = lx >= 0 ? -1 : 1;
      impulseSpring(state.springs.headTilt, tiltDir * 4.8);
      impulseSpring(state.springs.bodySquash, -1.2);
      state.headQuestionTimer = 1.45;
      spawnParticle('question', lx, ly - 0.16, {
        text: '?',
        vx: tiltDir * 0.28,
        vy: -0.95,
        gravity: 0.4,
        color: '#2D2218',
        maxLife: 1.05
      });
      emitEvent('slap', { zone: zone, pitch: zCfg.slapPitch, power: 0.65 });
      addHeat(zCfg.tapHeat, { zone: zone, gesture: gesture });
      if (state.level >= 2) {
        requestLaugh(state.level, { zone: zone, gesture: gesture, short: true });
      }
    } else if (zone === 'armpit') {
      // 腋下腰侧：怕痒缩肩 + 触发烧水壶鹅叫
      var side = lx < 0 ? -1 : 1;
      impulseSpring(state.springs.headTilt, -side * 5.2);
      impulseSpring(state.springs.bodyOffsetX, -side * 1.4);
      impulseSpring(state.springs.bellyScaleX, -2.2);
      impulseSpring(state.springs.bellyScaleY, 2.2);
      spawnParticle('ha', lx, ly - 0.1, { text: '鹅!!', color: '#FF6B4A', maxLife: 0.9 });
      emitEvent('slap', { zone: 'armpit', pitch: 1.35, power: 0.7 });
      addHeat(zCfg.tapHeat, { zone: 'armpit', gesture: gesture, voiceOverride: 'kettle' });
      requestLaugh(Math.max(1, state.level), {
        zone: 'armpit',
        gesture: gesture,
        voiceOverride: 'kettle',
        minGap: 0.35
      });
    } else if (zone === 'foot') {
      // 脚底板：单脚躲避跳起
      if (lx < 0) {
        impulseSpring(state.springs.footDodgeL, 7.5);
      } else {
        impulseSpring(state.springs.footDodgeR, 7.5);
      }
      impulseSpring(state.springs.bodyBounceY, -2.1);
      impulseSpring(state.springs.headTilt, (lx < 0 ? 1 : -1) * 3.8);
      spawnParticle('ha', lx, ly - 0.15, { text: '痒!!', color: '#FF8C37', maxLife: 0.85 });
      emitEvent('slap', { zone: 'foot', pitch: 1.45, power: 0.72 });
      addHeat(zCfg.tapHeat, { zone: 'foot', gesture: gesture });
      requestLaugh(Math.max(1, state.level), { zone: 'foot', gesture: gesture, minGap: 0.35 });
    } else if (zone === 'mouth') {
      // 点击嘴巴：轻弹一下嘴唇
      impulseSpring(state.springs.mouthPull, 3.6);
      impulseSpring(state.springs.headPitch, 2.4);
      emitEvent('slap', { zone: 'mouth', pitch: 1.05, power: 0.6 });
      addHeat(zCfg.tapHeat, { zone: 'mouth', gesture: gesture });
      requestLaugh(Math.max(1, state.level), { zone: 'mouth', gesture: gesture, short: true });
    }
  }

  function handleZoneRub(zone, lx, ly, dt, speedNorm) {
    var zonesCfg = Cfg.BODY_ZONES || {};
    var zCfg = zonesCfg[zone] || { rubHeatPerSec: 11 };
    state.lastZone = zone;
    state.lastGesture = 'rub';

    var heatGain = zCfg.rubHeatPerSec * dt * (0.7 + speedNorm * 0.45);

    // 搓动挠痒物理反馈
    if (zone === 'belly') {
      impulseSpring(state.springs.bellyX, randRange(-1.8, 1.8));
      impulseSpring(state.springs.bellyY, randRange(-1.5, 1.5));
      impulseSpring(state.springs.bellyScaleX, randRange(-1.2, 1.2));
      if (Math.random() < 0.28) {
        addBellyRipple(lx, ly, 0.85);
      }
      addHeat(heatGain, { zone: 'belly', gesture: 'rub' });
      requestLaugh(Math.max(1, state.level), { zone: 'belly', gesture: 'rub', minGap: 0.48 });
    } else if (zone === 'armpit') {
      // 腋下搓动：疯狂缩脖子 + 鹅叫
      var side = lx < 0 ? -1 : 1;
      impulseSpring(state.springs.headTilt, -side * 2.5);
      impulseSpring(state.springs.bodyOffsetX, -side * 0.85);
      addHeat(heatGain, { zone: 'armpit', gesture: 'rub', voiceOverride: 'kettle' });
      requestLaugh(Math.max(1, state.level), {
        zone: 'armpit',
        gesture: 'rub',
        voiceOverride: 'kettle',
        minGap: 0.45
      });
    } else if (zone === 'foot') {
      // 脚底板摩擦：交替抬脚躲避 + 坐地狂笑
      if (lx < 0) {
        state.springs.footDodgeL.target = 0.85;
        state.springs.footDodgeR.target = 0.15;
      } else {
        state.springs.footDodgeR.target = 0.85;
        state.springs.footDodgeL.target = 0.15;
      }
      state.footSitTimer = Math.min(3.5, state.footSitTimer + dt * 2.8);
      impulseSpring(state.springs.bodyBounceY, randRange(-0.9, 0.4));
      addHeat(heatGain, { zone: 'foot', gesture: 'rub' });
      requestLaugh(Math.max(1, state.level), { zone: 'foot', gesture: 'rub', minGap: 0.42 });
    } else {
      impulseSpring(state.springs.headTilt, randRange(-1.5, 1.5));
      addHeat(heatGain, { zone: zone, gesture: 'rub' });
      requestLaugh(Math.max(1, state.level), { zone: zone, gesture: 'rub', minGap: 0.55 });
    }

    // 搓动挠痒轻刷音效与“哈”粒子
    if (state.time - state.lastTickleSfxAt > 0.14) {
      state.lastTickleSfxAt = state.time;
      emitEvent('prop_sfx', { effect: 'tickle' });
      spawnParticle('ha', lx + randRange(-0.1, 0.1), ly - 0.12, {
        text: zone === 'armpit' ? '鹅!' : '哈!',
        color: zone === 'armpit' ? '#FF6B4A' : '#F4A924',
        maxLife: 0.72
      });
    }
  }

  // ==================== 8. 5 种拖拽道具持续交互判定 ====================

  function handlePropInteraction(lx, ly, dt, isClick) {
    if (!activePropId) return;
    var propCfg = Cfg.findById ? Cfg.findById(Cfg.PROPS, activePropId) : null;
    if (!propCfg) return;

    var zone = hitTestZone(lx, ly);
    var distToCenter = Math.hypot(lx, ly + 0.15);
    var distToMouth = Math.hypot(lx, ly + 0.66);
    var distToHead = Math.hypot(lx, ly + 0.82);

    state.propState.active = true;
    state.propState.lx = lx;
    state.propState.ly = ly;
    state.propState.x = layout.cx + lx * layout.unit;
    state.propState.y = layout.cy + ly * layout.unit;

    if (activePropId === 'feather_duster') {
      // 鸡毛掸子：触碰任何身体热区即可狂挠，腋下/脚心/肚皮额外加成
      if (zone) {
        var mult = (zone === 'armpit' || zone === 'foot' || zone === 'belly') ? 1.25 : 0.9;
        if (isClick) {
          addHeat(propCfg.tapHeat * mult, { zone: zone, gesture: 'prop_use', prop: activePropId });
          impulseSpring(state.springs.bellyX, randRange(-2, 2));
          emitEvent('prop_sfx', { effect: 'tickle' });
          requestLaugh(Math.max(1, state.level), {
            zone: zone,
            gesture: 'prop_use',
            voiceOverride: zone === 'armpit' ? 'kettle' : null
          });
        } else if (state.pointer.speed > 25 && state.time - state.lastRubAt >= 0.032) {
          var featherDt = clamp(state.time - state.lastRubAt, 0.032, 0.08);
          state.lastRubAt = state.time;
          handleZoneRub(zone, lx, ly, featherDt * mult, clamp(state.pointer.speed / 650, 0.35, 1.35));
          if (Math.random() < 0.45) {
            spawnParticle('feather', lx, ly, {
              vx: randRange(-0.5, 0.5),
              vy: randRange(-0.8, -0.2),
              gravity: 0.35,
              color: '#FFF2BD',
              maxLife: 1.25
            });
          }
        }
      }
    } else if (activePropId === 'studio_mic') {
      // 录音棚麦克风：离嘴越近混响越强
      var prox = clamp(1 - distToMouth / 0.95, 0, 1);
      state.propState.micProximity = prox;
      if (isClick && (zone === 'mouth' || distToMouth < 0.45)) {
        emitEvent('prop_sfx', { effect: 'mic_tap' });
        impulseSpring(state.springs.headPitch, 2.5);
        addHeat(propCfg.tapHeat, { zone: 'mouth', gesture: 'prop_use', prop: activePropId });
        requestLaugh(Math.max(1, state.level), { zone: 'mouth', gesture: 'prop_use' });
      } else if (prox > 0.38 && dt > 0) {
        addHeat(propCfg.heatPerSec * prox * dt, {
          zone: 'mouth',
          gesture: 'prop_use',
          prop: activePropId,
          ignoreCombo: true
        });
        if (state.time - state.lastPropTriggerAt > 0.85) {
          state.lastPropTriggerAt = state.time;
          requestLaugh(Math.max(1, state.level), { zone: 'mouth', gesture: 'prop_use' });
        }
      }
    } else if (activePropId === 'industrial_fan') {
      // 工业大风扇：对着奶蛙猛吹 -> 强风力抖动脸皮肚皮、吹飞假发
      var wind = clamp(1.15 - distToCenter * 0.55, 0.25, 1.0);
      state.propState.windPower = wind;
      state.springs.fanFlutter.target = wind;
      var windDir = lx < 0 ? 1 : -1;

      if (dt > 0) {
        // 风吹脸颊肚皮高频震颤
        impulseSpring(state.springs.bellyX, windDir * wind * 28 * dt);
        impulseSpring(state.springs.cheekLX, windDir * wind * 18 * dt);
        impulseSpring(state.springs.cheekRX, windDir * wind * 18 * dt);
        impulseSpring(state.springs.headTilt, windDir * wind * 8 * dt);

        if (Math.random() < 0.55) {
          spawnParticle('spark', lx + windDir * 0.15, ly + randRange(-0.25, 0.25), {
            vx: windDir * randRange(2.4, 3.8),
            vy: randRange(-0.25, 0.25),
            gravity: 0,
            color: '#CBEFFF',
            maxLife: 0.38
          });
        }

        // 对着头部吹时直接吹飞防脱发假发！
        if (wardrobeRef.head === 'wig' && !state.wig.detached && (distToHead < 0.85 || wind > 0.65)) {
          launchWig(windDir, 1.25);
          addHeat(11, { zone: 'head', gesture: 'prop_use', prop: activePropId });
          requestLaugh(Math.max(2, state.level), { zone: 'head', gesture: 'prop_use', force: true });
        } else {
          addHeat(propCfg.heatPerSec * wind * dt, {
            zone: zone || 'belly',
            gesture: 'prop_use',
            prop: activePropId,
            ignoreCombo: true
          });
          if (state.time - state.lastPropTriggerAt > 0.72) {
            state.lastPropTriggerAt = state.time;
            requestLaugh(Math.max(1, state.level), { zone: zone || 'belly', gesture: 'prop_use' });
          }
        }
      }
    } else if (activePropId === 'sour_spicy') {
      // 红辣椒/柠檬：凑近嘴边触发极度皱脸 -> 0.75秒后喷火爆笑
      if ((isClick || distToMouth < 0.36) && state.sourSpicyTimer <= 0 && (zone === 'mouth' || distToMouth < 0.42)) {
        state.sourSpicyTimer = 0.75;
        state.sourSpicyPendingBurst = true;
        state.springs.faceSquash.target = 1.0;
        impulseSpring(state.springs.bodySquash, -3.2);
        emitEvent('prop_sfx', { effect: 'sour_spicy' });
        for (var f = 0; f < 6; f++) {
          spawnParticle('flame', randRange(-0.12, 0.12), -0.66, {
            vx: randRange(-0.9, 0.9),
            vy: randRange(-1.4, -0.4),
            gravity: 0.4,
            color: f % 2 === 0 ? '#FF4D3D' : '#FFD23F',
            maxLife: 0.75
          });
        }
        addHeat(propCfg.tapHeat, { zone: 'mouth', gesture: 'prop_use', prop: activePropId });
      }
    } else if (activePropId === 'rubber_chicken') {
      // 尖叫鸡：按压惨叫，奶蛙当场绷不住
      if (isClick || (state.time - state.lastPropTriggerAt > 0.58 && state.pointer.speed > 45)) {
        state.lastPropTriggerAt = state.time;
        state.propState.squeeze = 1.0;
        emitEvent('prop_sfx', { effect: 'chicken_scream', intensity: 0.9 });
        impulseSpring(state.springs.bodyBounceY, -2.8);
        impulseSpring(state.springs.bellyScaleX, 2.6);
        impulseSpring(state.springs.bellyScaleY, -2.2);
        state.cameraShake = Math.max(state.cameraShake, 0.25);
        spawnParticle('ha', lx, ly - 0.15, { text: '呃啊啊!!', color: '#FFE047', maxLife: 0.9 });
        addHeat(propCfg.tapHeat, { zone: zone || 'belly', gesture: 'prop_use', prop: activePropId });
        requestLaugh(Math.max(1, state.level), { zone: zone || 'belly', gesture: 'prop_use', minGap: 0.32 });
      }
    }
  }

  // ==================== 9. 统一指针（鼠标 + 触屏）输入处理 ====================

  function handlePointerDown(x, y) {
    var pt = screenToLocal(x, y);
    var p = state.pointer;
    p.isDown = true;
    p.x = x;
    p.y = y;
    p.prevX = x;
    p.prevY = y;
    p.startX = x;
    p.startY = y;
    p.lx = pt.lx;
    p.ly = pt.ly;
    p.startLx = pt.lx;
    p.startLy = pt.ly;
    p.downTime = state.time;
    p.totalDist = 0;
    p.speed = 0;
    p.rubAccum = 0;
    p.dirFlips = 0;
    p.lastDirX = 0;
    p.lastDirY = 0;
    p.hasTriggeredDrag = false;
    p.zone = hitTestZone(pt.lx, pt.ly);
    p.pinchSide = pt.lx < 0 ? -1 : 1;

    state.lookX = clamp(pt.lx * 1.1, -1, 1);
    state.lookY = clamp((pt.ly + 0.72) * 1.1, -1, 1);

    if (activePropId) {
      p.gesture = 'prop_use';
      handlePropInteraction(pt.lx, pt.ly, 0.016, true);
      return;
    }

    p.gesture = 'none';

    // 按下瞬间的触觉反馈（肚皮立刻轻微凹陷）
    if (p.zone === 'belly') {
      impulseSpring(state.springs.bellyDent, 3.2);
    }
  }

  function handlePointerMove(x, y) {
    var pt = screenToLocal(x, y);
    state.lookX = clamp(pt.lx * 1.1, -1, 1);
    state.lookY = clamp((pt.ly + 0.72) * 1.1, -1, 1);

    var p = state.pointer;
    if (!p.isDown) {
      // 悬停时更新道具位置，方便桌面端看到手持道具预览
      if (activePropId) {
        state.propState.x = x;
        state.propState.y = y;
        state.propState.lx = pt.lx;
        state.propState.ly = pt.ly;
      }
      return;
    }

    var dx = x - p.prevX;
    var dy = y - p.prevY;
    var stepDist = Math.hypot(dx, dy);
    p.prevX = x;
    p.prevY = y;
    p.x = x;
    p.y = y;
    p.lx = pt.lx;
    p.ly = pt.ly;
    p.totalDist += stepDist;
    p.speed = p.speed * 0.55 + (stepDist * 60) * 0.45;

    // 监测往复方向翻转，识别“快速来回搓动挠痒”
    var dirX = Math.abs(dx) > 2 ? (dx > 0 ? 1 : -1) : 0;
    var dirY = Math.abs(dy) > 2 ? (dy > 0 ? 1 : -1) : 0;
    if ((dirX !== 0 && p.lastDirX !== 0 && dirX !== p.lastDirX) ||
        (dirY !== 0 && p.lastDirY !== 0 && dirY !== p.lastDirY)) {
      p.dirFlips++;
    }
    if (dirX !== 0) p.lastDirX = dirX;
    if (dirY !== 0) p.lastDirY = dirY;

    // 道具持续交互（风扇/麦克风由 update() 按真实帧 dt 持续计热，此处传 0 避免拖动时重复叠加）
    if (activePropId) {
      p.gesture = 'prop_use';
      var propDt = (activePropId === 'industrial_fan' || activePropId === 'studio_mic') ? 0 : 0.016;
      handlePropInteraction(pt.lx, pt.ly, propDt, false);
      return;
    }

    var dragDx = pt.lx - p.startLx;
    var dragDy = pt.ly - p.startLy;
    var dragDist = Math.hypot(dragDx, dragDy);

    // 手势 A：拖拽脸颊捏脸拉长
    if (p.zone === 'cheek' && dragDist > 0.05) {
      p.gesture = 'drag';
      var stretchX = clamp(dragDx * 1.15, -0.34, 0.34);
      var stretchY = clamp(dragDy * 0.95, -0.24, 0.24);
      if (p.pinchSide < 0) {
        state.springs.cheekLX.target = stretchX;
        state.springs.cheekLY.target = stretchY;
      } else {
        state.springs.cheekRX.target = stretchX;
        state.springs.cheekRY.target = stretchY;
      }
      state.springs.headTilt.target = clamp(stretchX * 0.9, -0.35, 0.35);

      if (!p.hasTriggeredDrag && dragDist > 0.14) {
        p.hasTriggeredDrag = true;
        var cheekDragHeat = (Cfg.BODY_ZONES && Cfg.BODY_ZONES.cheek && Cfg.BODY_ZONES.cheek.dragHeat) || 6;
        addHeat(cheekDragHeat, { zone: 'cheek', gesture: 'drag' });
        requestLaugh(Math.max(1, state.level), { zone: 'cheek', gesture: 'drag', short: true });
      }
      return;
    }

    // 手势 B：上下扒拉嘴巴强行掰嘴 -> 触发机械假笑
    if (p.zone === 'mouth' && dragDist > 0.04) {
      p.gesture = 'drag';
      var pull = clamp(Math.abs(dragDy) * 3.2 + Math.abs(dragDx) * 1.2, 0, 1.15);
      state.springs.mouthPull.target = pull;
      state.mouthForcedTimer = 0.6;

      if (!p.hasTriggeredDrag && pull > 0.32) {
        p.hasTriggeredDrag = true;
        var mouthDragHeat = (Cfg.BODY_ZONES && Cfg.BODY_ZONES.mouth && Cfg.BODY_ZONES.mouth.dragHeat) || 7.5;
        addHeat(mouthDragHeat, { zone: 'mouth', gesture: 'drag', voiceOverride: 'robot' });
        spawnParticle('ha', 0, -0.66, { text: '哈·哈·哈', color: '#8ED19D', maxLife: 1.0 });
        requestLaugh(Math.max(1, state.level), {
          zone: 'mouth',
          gesture: 'drag',
          voiceOverride: 'robot',
          force: true
        });
      }
      return;
    }

    // 手势 C：在肚皮 / 腋下 / 脚底板快速搓动挠痒
    var curZone = hitTestZone(pt.lx, pt.ly);
    if (curZone && (p.totalDist > 26 || p.dirFlips >= 1)) {
      p.gesture = 'rub';
      p.rubAccum += stepDist;
      if (p.rubAccum > 18 && state.time - state.lastRubAt >= 0.04) {
        var rubDt = clamp(state.time - state.lastRubAt, 0.04, 0.09);
        state.lastRubAt = state.time;
        p.rubAccum = 0;
        handleZoneRub(curZone, pt.lx, pt.ly, rubDt, clamp(p.speed / 650, 0.35, 1.35));
      }
    }
  }

  function handlePointerUp(x, y) {
    var p = state.pointer;
    if (!p.isDown) return;

    var pt = screenToLocal(x, y);
    var holdDur = state.time - p.downTime;

    // 释放捏脸 -> 弹性啪嗒回弹
    if (p.zone === 'cheek' && p.gesture === 'drag') {
      if (p.pinchSide < 0) {
        impulseSpring(state.springs.cheekLX, -state.springs.cheekLX.value * 9);
        state.springs.cheekLX.target = 0;
        state.springs.cheekLY.target = 0;
      } else {
        impulseSpring(state.springs.cheekRX, -state.springs.cheekRX.value * 9);
        state.springs.cheekRX.target = 0;
        state.springs.cheekRY.target = 0;
      }
      state.springs.headTilt.target = 0;
      emitEvent('pop', { high: true });
    }

    // 释放掰嘴
    if (p.zone === 'mouth' && p.gesture === 'drag') {
      state.springs.mouthPull.target = 0;
    }

    // 释放脚部抬起
    state.springs.footDodgeL.target = 0;
    state.springs.footDodgeR.target = 0;

    // 释放风扇与麦克风持续效果
    if (activePropId === 'industrial_fan') {
      state.propState.windPower = 0;
      state.springs.fanFlutter.target = 0;
    } else if (activePropId === 'studio_mic') {
      state.propState.micProximity = 0;
    }

    // 判定为单击/连点（移动距离小、耗时短、未走道具）
    if (!activePropId && p.totalDist < 22 && holdDur < 0.35 && p.gesture !== 'drag' && p.gesture !== 'rub') {
      var tapZone = hitTestZone(pt.lx, pt.ly) || p.zone;
      if (tapZone) {
        handleZoneTap(tapZone, pt.lx, pt.ly);
      }
    }

    p.isDown = false;
    p.gesture = 'none';
    p.speed = 0;
    state.propState.active = false;
  }

  // ==================== 10. 手机摇一摇（DeviceMotionEvent）与桌面摇晃 ====================

  var motionListening = false;
  var lastMotionX = null;
  var lastMotionY = null;
  var lastMotionZ = null;

  function triggerShake(strength) {
    var sm = Cfg.STATE_MACHINE || {};
    if (state.shakeCooldown > 0) return false;
    state.shakeCooldown = sm.shakeCooldownSec || 0.9;

    var power = clamp(strength || 1.0, 0.6, 1.8);
    state.dizzyTimer = 4.6;
    state.cameraShake = Math.max(state.cameraShake, 0.85 * power);

    impulseSpring(state.springs.headTilt, (Math.random() > 0.5 ? 1 : -1) * 9.5 * power);
    impulseSpring(state.springs.bodyOffsetX, (Math.random() > 0.5 ? 1 : -1) * 3.8 * power);
    impulseSpring(state.springs.bellyX, 4.5 * power);
    impulseSpring(state.springs.bodyBounceY, -3.2 * power);

    // 摇晃过猛直接甩飞假发
    if (wardrobeRef.head === 'wig' && !state.wig.detached) {
      launchWig(Math.random() > 0.5 ? 1 : -1, 1.15);
    }

    // 眼冒金星粒子
    for (var i = 0; i < 6; i++) {
      spawnParticle('star', randRange(-0.28, 0.28), -0.85 + randRange(-0.1, 0.1), {
        vx: randRange(-1.0, 1.0),
        vy: randRange(-1.4, -0.5),
        gravity: 0.65,
        color: '#FFD23F',
        maxLife: 1.3
      });
    }

    state.lastZone = 'head';
    state.lastGesture = 'shake';
    emitEvent('shake', { power: power });
    addHeat((sm.shakeImpulseHeat || 10.5) * power, {
      zone: 'head',
      gesture: 'shake',
      voiceOverride: 'dizzy'
    });
    requestLaugh(Math.max(1, state.level), {
      zone: 'head',
      gesture: 'shake',
      voiceOverride: 'dizzy',
      force: true
    });
    return true;
  }

  function onDeviceMotion(e) {
    var acc = e.accelerationIncludingGravity || e.acceleration;
    if (!acc) return;
    var x = acc.x || 0;
    var y = acc.y || 0;
    var z = acc.z || 0;

    if (lastMotionX !== null) {
      var delta = Math.abs(x - lastMotionX) + Math.abs(y - lastMotionY) + Math.abs(z - lastMotionZ);
      if (delta > 23) {
        triggerShake(clamp(delta / 26, 0.9, 1.6));
      }
    }
    lastMotionX = x;
    lastMotionY = y;
    lastMotionZ = z;
  }

  function initShakeSensor() {
    if (motionListening || typeof global.DeviceMotionEvent === 'undefined') return;
    // iOS 13+ 需要用户手势触发授权，安卓/其他端可直接挂载
    if (typeof global.DeviceMotionEvent.requestPermission === 'function') {
      // 保留到点击摇晃按钮或首次交互时静默尝试请求
      return;
    }
    global.addEventListener('devicemotion', onDeviceMotion, { passive: true });
    motionListening = true;
  }

  function requestMotionPermissionIfNeeded() {
    if (motionListening || typeof global.DeviceMotionEvent === 'undefined') return;
    if (typeof global.DeviceMotionEvent.requestPermission === 'function') {
      global.DeviceMotionEvent.requestPermission()
        .then(function (res) {
          if (res === 'granted' && !motionListening) {
            global.addEventListener('devicemotion', onDeviceMotion, { passive: true });
            motionListening = true;
          }
        })
        .catch(function () {});
    }
  }

  // ==================== 11. 每帧物理与状态机主更新 ====================

  function update(rawDt, audioAmp) {
    var dt = Math.min(0.05, Math.max(0.001, rawDt || 0.016));
    state.time += dt;
    state.audioAmp = clamp(audioAmp || 0, 0, 1.2);

    var sm = Cfg.STATE_MACHINE || {};
    var levelCfg = (Cfg.EMOTION_LEVELS && Cfg.EMOTION_LEVELS[state.level]) || {
      decayPerSec: 6,
      jiggleAmp: 0.2,
      breathSpeed: 2
    };

    // 连击超时自动归零，避免残留高倍率影响后续搓动/道具
    if (state.comboCount > 0 && state.time - state.lastTapAt > (sm.comboWindowSec || 1.1)) {
      state.comboCount = 0;
      state.rapidTapActive = false;
    }

    // 倒计时递减
    if (state.shakeCooldown > 0) state.shakeCooldown = Math.max(0, state.shakeCooldown - dt);
    if (state.dizzyTimer > 0) state.dizzyTimer = Math.max(0, state.dizzyTimer - dt);
    if (state.headQuestionTimer > 0) state.headQuestionTimer = Math.max(0, state.headQuestionTimer - dt);
    if (state.footSitTimer > 0) state.footSitTimer = Math.max(0, state.footSitTimer - dt);
    if (state.mouthForcedTimer > 0) state.mouthForcedTimer = Math.max(0, state.mouthForcedTimer - dt);
    if (state.cameraShake > 0) state.cameraShake = Math.max(0, state.cameraShake - dt * 2.4);
    if (state.propState.squeeze > 0) state.propState.squeeze = Math.max(0, state.propState.squeeze - dt * 4.5);

    // 按住风扇或麦克风但鼠标不动时的持续效果
    if (state.pointer.isDown && (activePropId === 'industrial_fan' || activePropId === 'studio_mic')) {
      handlePropInteraction(state.pointer.lx, state.pointer.ly, dt, false);
    }
    if (activePropId === 'industrial_fan') {
      state.propState.fanSpin += dt * (state.pointer.isDown ? 26 : 6);
    }

    // 酸辣皱脸倒计时结束后瞬间喷笑
    if (state.sourSpicyTimer > 0) {
      state.sourSpicyTimer -= dt;
      if (state.sourSpicyTimer <= 0) {
        state.sourSpicyTimer = 0;
        state.springs.faceSquash.target = 0;
        if (state.sourSpicyPendingBurst) {
          state.sourSpicyPendingBurst = false;
          impulseSpring(state.springs.bodySquash, 3.6);
          impulseSpring(state.springs.headPitch, 4.2);
          state.cameraShake = Math.max(state.cameraShake, 0.35);
          addHeat(9, { zone: 'mouth', gesture: 'prop_use', prop: 'sour_spicy' });
          requestLaugh(Math.max(2, state.level), {
            zone: 'mouth',
            gesture: 'prop_use',
            force: true,
            forceImmediate: true
          });
        }
      }
    }

    // ===== 五阶状态机：Lv.4 缺氧失控 -> 精疲力竭 -> 自然回落 =====
    if (state.hypoxiaActive) {
      state.hypoxiaTimer -= dt;
      // 缺氧狂笑期间每隔 ~0.85s 自动连续爆发缺氧大笑
      if (state.time - state.lastLaughAt > 0.88) {
        requestLaugh(4, { force: true, minGap: 0.5 });
      }
      // 狂飙眼泪粒子
      if (Math.random() < 0.35) {
        var sideT = Math.random() > 0.5 ? 1 : -1;
        spawnParticle('tear', sideT * 0.16, -0.78, {
          vx: sideT * randRange(0.7, 1.5),
          vy: randRange(-1.1, -0.4),
          gravity: 2.5,
          color: '#74D2FF',
          maxLife: 0.85
        });
      }
      if (state.hypoxiaTimer <= 0) {
        state.hypoxiaActive = false;
        state.lv4Timer = 0;
        state.lv4ModeTimer = 0;
        state.lv4Mode = 'arch';
        state.exhaustedTimer = sm.exhaustedDuration || 3.0;
        state.heat = 0;
        updateEmotionLevel({});
        emitEvent('hypoxia_end', {});
      }
    } else if (state.exhaustedTimer > 0) {
      state.exhaustedTimer = Math.max(0, state.exhaustedTimer - dt);
      state.heat = Math.max(0, state.heat - dt * 15);
      updateEmotionLevel({ silent: true });
    } else if (!challengeLockDecay) {
      // 笑点温度计自然衰减
      var idleTime = state.time - state.lastInteractAt;
      if (idleTime > (sm.heatCooldownDelaySec || 0.55) && state.heat > 0) {
        state.heat = Math.max(0, state.heat - (levelCfg.decayPerSec || 6) * dt);
        updateEmotionLevel({});
      }
    }

    // 墨镜滑落逻辑（Lv.2 以上逐渐下滑）
    state.springs.sunglassesSlip.target = state.level >= 3 ? 1.0 : (state.level === 2 ? 0.45 : 0);

    // ===== 姿态弹簧目标（严格对应经典奶蛙五阶形态） =====
    // Lv.0 死鱼眼直立 | Lv.1 憋笑微缩 | Lv.2 弯腰捂肚 | Lv.3 仰天大笑 | Lv.4 仰天捧腹 <-> 弯腰驼背捧腹 随笑声节奏剧烈交替狂笑
    var sp = state.springs;
    var amp = state.audioAmp;
    if (state.hypoxiaActive) {
      // 随笑声节奏在“大幅度仰头后仰猛笑(arch)”与“笑到直不起腰、前倾弯腰驼背狂笑(hunch)”之间剧烈交替联动
      var beatRate = 1 + amp * 0.65;
      state.lv4Timer += dt * beatRate;
      state.lv4ModeTimer += dt * beatRate;

      var strongLaughBeat = amp > 0.54 && state.prevAudioAmp <= 0.54;
      var shouldSwitch = state.lv4ModeTimer >= 0.98 || (state.lv4ModeTimer >= 0.58 && strongLaughBeat);
      if (shouldSwitch) {
        state.lv4ModeTimer = 0;
        state.lv4Mode = state.lv4Mode === 'arch' ? 'hunch' : 'arch';
        if (state.lv4Mode === 'arch') {
          impulseSpring(sp.leanBack, 5.8);
          impulseSpring(sp.headPitch, 4.6);
          impulseSpring(sp.bellyScaleX, 3.0);
          impulseSpring(sp.bellyScaleY, -2.6);
          impulseSpring(sp.bellyDent, 2.8);
          impulseSpring(sp.bodySquash, 1.6);
        } else {
          impulseSpring(sp.bodyBend, 6.2);
          impulseSpring(sp.headPitch, -3.8);
          impulseSpring(sp.bellyScaleX, -2.8);
          impulseSpring(sp.bellyScaleY, 3.0);
          impulseSpring(sp.bellyDent, 3.8);
          impulseSpring(sp.bodySquash, -2.2);
        }
        addBellyRipple(-0.18, 0.06, 1.15);
        addBellyRipple(0.18, 0.06, 1.15);
      }

      sp.collapseProgress.target = 1.0;
      if (state.lv4Mode === 'arch') {
        // 仰天捧腹：大幅度仰头后仰张嘴猛笑，挺出大肚皮，双脚外八稳住重心
        sp.leanBack.target = 1.02 + amp * 0.24;
        sp.bodyBend.target = 0;
        sp.headPitch.target = 1.12 + amp * 0.22;
        sp.sitProgress.target = 0.14;
      } else {
        // 弯腰捧腹：笑到直不起腰，前倾弯腰驼背双手死死捧住大肚皮狂笑
        sp.leanBack.target = 0;
        sp.bodyBend.target = 1.06 + amp * 0.16;
        sp.headPitch.target = -0.24 + amp * 0.14;
        sp.sitProgress.target = 0.28;
      }
    } else if (state.exhaustedTimer > 0) {
      sp.collapseProgress.target = 0;
      sp.leanBack.target = 0;
      sp.bodyBend.target = 0.42;
      sp.headPitch.target = -0.35;
      sp.sitProgress.target = 0.24;
    } else {
      sp.collapseProgress.target = 0;
      sp.sitProgress.target = state.footSitTimer > 0.4 ? 0.85 : 0;

      if (state.level === 0) {
        sp.leanBack.target = 0;
        sp.bodyBend.target = 0;
        sp.headPitch.target = 0;
      } else if (state.level === 1) {
        sp.leanBack.target = 0;
        sp.bodyBend.target = 0.16;
        sp.headPitch.target = -0.06;
      } else if (state.level === 2) {
        // 弯腰捂肚狂笑态
        sp.leanBack.target = 0;
        sp.bodyBend.target = 0.82;
        sp.headPitch.target = -0.18;
      } else if (state.level === 3) {
        // 仰天张大嘴露白牙狂笑态
        sp.leanBack.target = 0.34;
        sp.bodyBend.target = 0.08;
        sp.headPitch.target = 0.88;
      }
    }

    // 音频包络驱动肚皮与身体高频果冻颤动（音画同步核心！）
    var jiggle = (levelCfg.jiggleAmp || 0.2) * (0.25 + amp * 1.45);
    if (state.hypoxiaActive) {
      // Lv.4 捧腹狂笑高潮期：双手高频拍打揉按大肚皮 -> 剧烈果冻晃动 + 全身高频抖动
      var effAmp = Math.max(amp, 0.28 + Math.abs(Math.sin(state.time * 20)) * 0.24);
      var hf4 = Math.sin(state.time * 48);
      var hf4b = Math.cos(state.time * 36);
      var slapWave = Math.sin(state.time * 30);
      impulseSpring(sp.bellyScaleX, hf4 * effAmp * 30 * dt);
      impulseSpring(sp.bellyScaleY, -hf4 * effAmp * 28 * dt);
      impulseSpring(sp.bellyX, hf4b * effAmp * 18 * dt);
      impulseSpring(sp.bellyY, hf4 * effAmp * 20 * dt);
      impulseSpring(sp.bellyDent, Math.max(0, slapWave) * effAmp * 14 * dt);
      impulseSpring(sp.bodyBounceY, -Math.abs(hf4) * effAmp * 10.5 * dt);
      impulseSpring(sp.bodySquash, -hf4 * effAmp * 5.8 * dt);
      if (effAmp > 0.24 && Math.random() < 0.28 * effAmp) {
        var palmSide = Math.random() > 0.5 ? 1 : -1;
        addBellyRipple(palmSide * randRange(0.12, 0.24), randRange(-0.04, 0.14), 0.95 + effAmp * 0.75);
      }
    } else if (amp > 0.06) {
      var hf = Math.sin(state.time * 42);
      var hf2 = Math.cos(state.time * 34);
      impulseSpring(sp.bellyScaleX, hf * amp * 16 * dt);
      impulseSpring(sp.bellyScaleY, -hf * amp * 14 * dt);
      impulseSpring(sp.bellyY, hf2 * amp * 11 * dt);
      impulseSpring(sp.bodyBounceY, -Math.abs(hf) * amp * 6.5 * dt);
      if (state.level >= 3 && Math.random() < 0.22 * amp) {
        var tearSide = Math.random() > 0.5 ? 1 : -1;
        spawnParticle('tear', tearSide * 0.16, -0.78, {
          vx: tearSide * randRange(0.55, 1.1),
          vy: randRange(-0.9, -0.35),
          gravity: 2.3,
          color: '#74D2FF',
          maxLife: 0.75
        });
      }
    }

    state.prevAudioAmp = amp;

    // 憋笑 Lv.1 时肩部和肚皮微弱抽搐
    if (state.level === 1 && !state.pointer.isDown) {
      var twitch = Math.sin(state.time * 26) * 0.04;
      sp.bellyScaleX.target = 1 + twitch;
      sp.bellyScaleY.target = 1 - twitch;
    } else if (state.hypoxiaActive) {
      var wave = Math.sin(state.time * 22) * (0.065 + amp * 0.06);
      sp.bellyScaleX.target = 1 + wave;
      sp.bellyScaleY.target = 1 - wave * 0.9;
    } else {
      sp.bellyScaleX.target = 1 + Math.sin(state.time * (levelCfg.breathSpeed || 2)) * 0.025 * (1 + jiggle);
      sp.bellyScaleY.target = 1 - Math.sin(state.time * (levelCfg.breathSpeed || 2)) * 0.02 * (1 + jiggle);
    }

    // 晕笑摇晃晃头 / Lv.4 高潮轻微晃头抽搐
    if (state.dizzyTimer > 0) {
      sp.headTilt.target = Math.sin(state.time * 6.5) * 0.34;
    } else if (state.hypoxiaActive) {
      sp.headTilt.target = Math.sin(state.time * 14.5) * (0.12 + amp * 0.08);
    } else if (!state.pointer.isDown) {
      sp.headTilt.target = state.headQuestionTimer > 0 ? 0.26 : 0;
    }

    // 步进所有弹簧
    for (var key in sp) {
      if (Object.prototype.hasOwnProperty.call(sp, key)) {
        stepSpring(sp[key], dt);
      }
    }

    // 自然眨眼
    state.blinkTimer -= dt;
    if (state.blinkTimer <= 0) {
      state.blinkProgress += dt * 9.5;
      if (state.blinkProgress >= Math.PI) {
        state.blinkProgress = 0;
        state.blinkTimer = randRange(2.2, 4.8);
      }
    }

    // 更新肚皮波纹
    for (var r = state.bellyRipples.length - 1; r >= 0; r--) {
      var rip = state.bellyRipples[r];
      rip.radius += dt * 1.15;
      rip.alpha -= dt * 1.9;
      if (rip.alpha <= 0 || rip.radius >= rip.maxRadius) {
        state.bellyRipples.splice(r, 1);
      }
    }

    // 更新假发飞散物理
    if (state.wig.detached) {
      var w = state.wig;
      w.vy += 4.6 * dt; // 重力
      w.x += w.vx * dt;
      w.y += w.vy * dt;
      w.angle += w.vAngle * dt;
      // 地板碰撞弹跳
      if (w.y > 0.96) {
        w.y = 0.96;
        w.vy = -w.vy * 0.44;
        w.vx *= 0.76;
        w.vAngle *= 0.65;
      }
      // 屏幕左右边界反弹
      var maxX = (layout.width * 0.46) / layout.unit;
      if (w.x > maxX) { w.x = maxX; w.vx = -Math.abs(w.vx) * 0.6; }
      if (w.x < -maxX) { w.x = -maxX; w.vx = Math.abs(w.vx) * 0.6; }

      w.timer -= dt;
      if (w.timer <= 0) {
        resetWig();
      }
    }

    // 更新崩飞的西装纽扣物理
    if (state.buttonsPopped) {
      state.buttonsResetTimer -= dt;
      for (var b = state.flyingButtons.length - 1; b >= 0; b--) {
        var btn = state.flyingButtons[b];
        btn.life += dt;
        btn.vy += 5.4 * dt;
        btn.x += btn.vx * dt;
        btn.y += btn.vy * dt;
        btn.angle += btn.vAngle * dt;
        if (btn.y > 1.0) {
          btn.y = 1.0;
          btn.vy = -btn.vy * 0.5;
          btn.vx *= 0.8;
        }
        btn.alpha = clamp(1 - btn.life / btn.maxLife, 0, 1);
        if (btn.life >= btn.maxLife) {
          state.flyingButtons.splice(b, 1);
        }
      }
      if (state.buttonsResetTimer <= 0 && state.level < 3) {
        state.buttonsPopped = false;
      }
    }

    // 更新漂浮粒子
    for (var pi = state.particles.length - 1; pi >= 0; pi--) {
      var pt = state.particles[pi];
      pt.life += dt;
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rotation += pt.vRot * dt;
      pt.alpha = clamp(1 - pt.life / pt.maxLife, 0, 1);
      if (pt.life >= pt.maxLife) {
        state.particles.splice(pi, 1);
      }
    }
  }

  // ==================== 12. 外部同步与暴露 API ====================

  function setCallbacks(cb) {
    cb = cb || {};
    callbacks.onInteract = typeof cb.onInteract === 'function' ? cb.onInteract : callbacks.onInteract;
    callbacks.onLaughTrigger = typeof cb.onLaughTrigger === 'function' ? cb.onLaughTrigger : callbacks.onLaughTrigger;
    callbacks.onLevelChange = typeof cb.onLevelChange === 'function' ? cb.onLevelChange : callbacks.onLevelChange;
    callbacks.onEvent = typeof cb.onEvent === 'function' ? cb.onEvent : callbacks.onEvent;
  }

  function setActiveProp(propId) {
    activePropId = propId || null;
    state.propState.windPower = 0;
    state.propState.micProximity = 0;
    state.springs.fanFlutter.target = 0;
  }

  function getActiveProp() {
    return activePropId;
  }

  function syncAppearance(wardrobe, sceneId) {
    if (wardrobe) {
      if (wardrobe.head !== wardrobeRef.head) {
        resetWig();
      }
      if (wardrobe.belly !== wardrobeRef.belly) {
        state.buttonsPopped = false;
        state.flyingButtons = [];
      }
      wardrobeRef = {
        head: wardrobe.head || 'none',
        belly: wardrobe.belly || 'none',
        doodle: wardrobe.doodle || 'none',
        held: wardrobe.held || 'none'
      };
    }
    if (sceneId) {
      sceneRef = sceneId;
    }
  }

  function setChallengeDecayLock(locked) {
    challengeLockDecay = !!locked;
  }

  function getState() {
    return state;
  }

  function getLayout() {
    return layout;
  }

  global.LaughPhysics = {
    setLayout: setLayout,
    getLayout: getLayout,
    screenToLocal: screenToLocal,
    localToScreen: localToScreen,
    hitTestZone: hitTestZone,
    handlePointerDown: handlePointerDown,
    handlePointerMove: handlePointerMove,
    handlePointerUp: handlePointerUp,
    triggerShake: triggerShake,
    initShakeSensor: initShakeSensor,
    requestMotionPermissionIfNeeded: requestMotionPermissionIfNeeded,
    addHeat: addHeat,
    setHeatImmediate: setHeatImmediate,
    requestLaugh: requestLaugh,
    launchWig: launchWig,
    resetWig: resetWig,
    popSuitButtons: popSuitButtons,
    spawnParticle: spawnParticle,
    setCallbacks: setCallbacks,
    setActiveProp: setActiveProp,
    getActiveProp: getActiveProp,
    syncAppearance: syncAppearance,
    setChallengeDecayLock: setChallengeDecayLock,
    update: update,
    getState: getState
  };
})(window);
