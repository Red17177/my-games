/* 奶蛙跳一跳 · 核心主控脚本（js/game.js）
 * - 触屏/鼠标/空格蓄力与防长按菜单拦截
 * - 2.5D 等轴测跳跃物理、空中前翻、边缘滑落与前后 Z 层级坠落
 * - 精准中心翻倍（2/4/8/16/32）+ 连中 >=2 奶蛙捧腹大笑 + 彩蛋方块 1.5s 停留奖励
 * - PlayroomStore 排行榜成绩提交与弹窗联动
 */
(function (global) {
  'use strict';

  var CFG = global.NaiwaJumpConfig;
  var AUDIO = global.NaiwaJumpAudio;
  var RENDERER = global.NaiwaJumpRenderer;

  if (!CFG || !AUDIO || !RENDERER) return;

  var clamp = CFG.clamp;
  var lerp = CFG.lerp;

  // ==================== DOM 引用 ====================
  var dom = {
    stageWrap: null,
    canvas: null,
    hudScore: null,
    hudBest: null,
    hudComboBadge: null,
    hudComboText: null,
    btnMute: null,
    btnRestart: null,
    gameToast: null,
    gameToastIcon: null,
    gameToastText: null,
    holdHint: null,
    startOverlay: null,
    startBestVal: null,
    btnStart: null,
    btnStartLeaderboard: null,
    gameOverModal: null,
    overBadge: null,
    newRecordBadge: null,
    overTitle: null,
    overSummary: null,
    finalScore: null,
    finalMaxCombo: null,
    finalBest: null,
    btnPlayAgain: null,
    btnOverLeaderboard: null
  };

  // ==================== 渲染与主循环状态 ====================
  var ctx = null;
  var view = null;
  var dpr = 1;
  var rafId = 0;
  var lastFrameMs = 0;
  var pausedByHidden = false;
  var toastTimer = null;
  var scorePopTimer = null;

  // ==================== 游戏运行状态 ====================
  var phase = 'start'; // 'start' | 'playing' | 'gameover'
  var elapsedTime = 0;

  var score = 0;
  var bestScore = 0;
  var jumps = 0;
  var centerCombo = 0;
  var maxCenterCombo = 0;
  var bonusCount = 0;
  var isNewRecordThisRun = false;
  var hasJumpedOnce = false;

  // 背景柔光缓变（随跳数平滑过渡）
  var bgPhase = 0;
  var bgPhaseTarget = 0;

  // 方块队列与生成器记忆
  var blocks = [];
  var currentIndex = 0;
  var lastDir = 'x';
  var sameDirCount = 0;
  var lastEasterId = null;

  // 镜头平滑追踪
  var camera = {
    x: 0,
    y: 0,
    z: 0,
    zoom: 1,
    targetX: 0,
    targetY: 0,
    targetZ: 0
  };

  // 奶蛙实体
  var frog = {
    x: 0,
    y: 0,
    z: 0,
    groundY: 0,
    facing: 'x',         // 'x' | 'z'
    state: 'idle',       // 'idle' | 'charge' | 'jump' | 'laugh' | 'fall'
    chargeSec: 0,
    chargeRatio: 0,
    jumpProgress: 0,
    flipAngle: 0,
    squashX: 1,
    squashY: 1,
    squashVelX: 0,
    squashVelY: 0,
    laughTimer: 0,
    laughIntensity: 1,
    combo: 0,
    fallTilt: 0
  };

  // 跳跃轨道参数
  var jumpMotion = {
    startX: 0,
    startY: 0,
    startZ: 0,
    endX: 0,
    endY: 0,
    endZ: 0,
    ux: 1,
    uz: 0,
    arcHeight: 100,
    duration: 0.45,
    elapsed: 0,
    doFlip: false,
    flipDir: 1
  };

  // 边缘滑落 & 坠落运动参数
  var fallMotion = {
    mode: 'miss',       // 'miss' | 'slip'
    reason: 'short',    // 'short' | 'over' | 'slip'
    slipElapsed: 0,
    slipDuration: 0.24,
    vx: 0,
    vy: 0,
    vz: 0,
    tiltVel: 0,
    elapsed: 0,
    modalShown: false
  };

  // 蓄力输入源锁定（防止触屏+鼠标+键盘并发冲突）
  var activeInput = null; // null | 'pointer' | 'touch' | 'mouse' | 'key'
  var activePointerId = null;

  // 轻特效对象列表
  var ripples = [];
  var particles = [];
  var floatingTexts = [];

  // ==================== 本地存储与排行榜辅助 ====================
  function readLocalBest() {
    var val = 0;
    try {
      var raw = global.localStorage && global.localStorage.getItem(CFG.STORAGE_KEY);
      if (raw) {
        var parsed = parseInt(raw, 10);
        if (isFinite(parsed) && parsed > 0) val = parsed;
      }
    } catch (e) {}

    // 若 PlayroomStore 中已有历史最高记录，同步取较大值
    try {
      if (global.PlayroomStore && typeof global.PlayroomStore.getPersonalBest === 'function') {
        var pb = global.PlayroomStore.getPersonalBest(CFG.GAME_ID);
        var pbScore = typeof pb === 'number' ? pb : (pb && pb.score ? Number(pb.score) : 0);
        if (isFinite(pbScore) && pbScore > val) val = Math.floor(pbScore);
      }
    } catch (e) {}
    return val;
  }

  function writeLocalBest(val) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(CFG.STORAGE_KEY, String(Math.floor(val)));
      }
    } catch (e) {}
  }

  function openLeaderboard() {
    AUDIO.playUiClick();
    if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
      try {
        global.PlayroomStore.openModal(CFG.GAME_ID);
      } catch (e) {}
    } else {
      showToast('🏆', '排行榜加载中，请稍后再试');
    }
  }

  function submitRunScore() {
    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      try {
        global.PlayroomStore.submitScore('naiwa-jump', score, {
          jumps: jumps,
          maxCenterCombo: maxCenterCombo,
          bonusCount: bonusCount
        });
      } catch (e) {}
    }
  }

  // ==================== UI 更新辅助 ====================
  function updateHudScore(animatePop) {
    if (dom.hudScore) {
      dom.hudScore.textContent = String(score);
      if (animatePop) {
        dom.hudScore.classList.remove('score-pop');
        // 触发轻量回流重播缩放弹性
        void dom.hudScore.offsetWidth;
        dom.hudScore.classList.add('score-pop');
        if (scorePopTimer) global.clearTimeout(scorePopTimer);
        scorePopTimer = global.setTimeout(function () {
          if (dom.hudScore) dom.hudScore.classList.remove('score-pop');
        }, 160);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      isNewRecordThisRun = true;
      writeLocalBest(bestScore);
    }
    if (dom.hudBest) dom.hudBest.textContent = String(bestScore);
    if (dom.startBestVal) dom.startBestVal.textContent = String(bestScore);
  }

  function updateComboBadge() {
    if (!dom.hudComboBadge || !dom.hudComboText) return;
    if (centerCombo <= 0) {
      dom.hudComboBadge.classList.add('hidden');
      return;
    }
    var pts = CFG.getCenterScore(centerCombo);
    var tier = clamp(centerCombo, 1, 5);
    dom.hudComboBadge.setAttribute('data-tier', String(tier));
    dom.hudComboText.textContent = centerCombo >= 2
      ? ('连心 x' + centerCombo + ' · +' + pts)
      : ('中心 +' + pts);
    dom.hudComboBadge.classList.remove('hidden');
  }

  function updateMuteButton() {
    if (!dom.btnMute) return;
    var muted = AUDIO.isMuted();
    dom.btnMute.textContent = muted ? '🔇' : '🔊';
    dom.btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    dom.btnMute.classList.toggle('is-muted', muted);
  }

  function showToast(icon, text, durationMs) {
    if (!dom.gameToast || !dom.gameToastText) return;
    if (dom.gameToastIcon) dom.gameToastIcon.textContent = icon || '✨';
    dom.gameToastText.textContent = text || '';
    dom.gameToast.classList.remove('hidden');
    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(function () {
      if (dom.gameToast) dom.gameToast.classList.add('hidden');
    }, durationMs || 1900);
  }

  function setHoldHintVisible(show) {
    if (!dom.holdHint) return;
    dom.holdHint.classList.toggle('hidden', !show);
  }

  // ==================== 方块生成与几何判定 ====================
  function createBlockInstance(x, z, typeId, size, isFirst) {
    var def = CFG.getBlockDef(typeId);
    var finalSize = Math.round(size * (def.sizeMul || 1));
    var finalHeight = Math.round(CFG.BLOCK.BASE_HEIGHT * (def.heightMul || 1));
    return {
      x: x,
      z: z,
      size: finalSize,
      height: finalHeight,
      typeId: def.id,
      shape: def.shape,
      material: def.material,
      sinkMul: def.sinkMul || 1,
      sinkY: 0,
      sinkVel: 0,
      dropY: isFirst ? 0 : CFG.BLOCK.DROP_SPAWN_Y,
      dropVel: 0,
      scale: 1,
      isTarget: false,
      showCenterDot: !isFirst,
      centerPulse: 0,
      easterDwell: 0,
      easterProgress: 0,
      easterTriggered: false
    };
  }

  function pickNextDirection() {
    if (sameDirCount >= 2) {
      lastDir = lastDir === 'x' ? 'z' : 'x';
      sameDirCount = 1;
      return lastDir;
    }
    var next = Math.random() < 0.5 ? 'x' : 'z';
    if (next === lastDir) {
      sameDirCount++;
    } else {
      lastDir = next;
      sameDirCount = 1;
    }
    return lastDir;
  }

  function spawnNextBlock() {
    var prev = blocks[blocks.length - 1];
    var prevDef = CFG.getBlockDef(prev.typeId);
    var diff = CFG.getDifficulty(score);
    var dirKey = blocks.length === 1 ? 'x' : pickNextDirection();
    var dir = CFG.ISO.DIRS[dirKey];

    var def = CFG.pickNextBlockDef(score, {
      allowEaster: blocks.length >= 2,
      lastWasEaster: !!prevDef.isEaster,
      lastTypeId: prev.typeId,
      lastEasterId: lastEasterId
    });
    if (def.isEaster) {
      lastEasterId = def.id;
    }

    var baseSize = CFG.BLOCK.BASE_SIZE * diff.sizeScale;
    var nextSize = Math.max(CFG.BLOCK.MIN_SIZE, baseSize * lerp(0.92, 1.06, Math.random()));
    var nextEffectiveRadius = (nextSize * (def.sizeMul || 1)) * 0.5;
    var prevEffectiveRadius = prev.size * 0.5;

    // 保证两块之间至少留有清晰视觉间隙，同时绝不超出最大蓄力可达距离
    var minSafeGap = Math.max(diff.minGap, prevEffectiveRadius + nextEffectiveRadius + 24);
    var maxSafeGap = Math.min(diff.maxGap, CFG.CHARGE.MAX_DIST - 46);
    var gap = lerp(minSafeGap, Math.max(minSafeGap + 24, maxSafeGap), Math.random());

    var nx = prev.x + dir.dx * gap;
    var nz = prev.z + dir.dz * gap;
    var blk = createBlockInstance(nx, nz, def.id, nextSize, false);
    blk.isTarget = true;
    blk.dirFromPrev = dirKey;
    blocks.push(blk);

    // 清理过旧方块，保持绘制列表精简（当前块前最多保留 5 块）
    if (currentIndex > 5) {
      var trim = currentIndex - 5;
      blocks.splice(0, trim);
      currentIndex -= trim;
    }
    return blk;
  }

  function getCurrentBlock() {
    return blocks[currentIndex] || null;
  }

  function getNextBlock() {
    return blocks[currentIndex + 1] || null;
  }

  function updateCameraTarget() {
    var curr = getCurrentBlock();
    var next = getNextBlock();
    if (!curr) return;
    if (next) {
      // 镜头居中偏向当前与目标中点，让起跳与目标红点同时舒展落在视野黄金区
      camera.targetX = lerp(curr.x, next.x, 0.52);
      camera.targetZ = lerp(curr.z, next.z, 0.52);
    } else {
      camera.targetX = curr.x;
      camera.targetZ = curr.z;
    }
    camera.targetY = 0;
  }

  // 与 renderer.js 几何投影 100% 对齐的方块着陆判定
  // 返回 { status: 'center' | 'safe' | 'edge' | 'miss', distToCenter, overflow, outX, outZ }
  function evaluateLandingOnBlock(block, fx, fz) {
    if (!block) {
      return { status: 'miss', distToCenter: 9999, overflow: 999, outX: 0, outZ: 0 };
    }
    var dx = fx - block.x;
    var dz = fz - block.z;
    var distToCenter = Math.hypot(dx, dz);
    var slipMargin = CFG.BLOCK.EDGE_SLIP_MARGIN || 10;

    if (block.shape === 'cylinder' || block.shape === 'donut') {
      // renderer.js 中圆柱/甜甜圈椭圆投影半径为 erx = size * 0.78 * COS30 * s，对应世界半径 size * 0.78 / sqrt(2)
      var worldR = block.size * (0.78 / Math.SQRT2);
      var safeR = worldR - 1.5;
      if (distToCenter <= CFG.BLOCK.CENTER_RADIUS) {
        return { status: 'center', distToCenter: distToCenter, overflow: 0, outX: 0, outZ: 0 };
      }
      if (distToCenter <= safeR) {
        return { status: 'safe', distToCenter: distToCenter, overflow: 0, outX: 0, outZ: 0 };
      }
      if (distToCenter <= worldR + slipMargin) {
        var inv = distToCenter > 0.001 ? 1 / distToCenter : 1;
        return {
          status: 'edge',
          distToCenter: distToCenter,
          overflow: distToCenter - safeR,
          outX: dx * inv,
          outZ: dz * inv
        };
      }
      return { status: 'miss', distToCenter: distToCenter, overflow: distToCenter - worldR, outX: dx, outZ: dz };
    }

    // 方形软陶方块：菱形四顶角精确对应 |dx| <= size * 0.5 && |dz| <= size * 0.5
    var half = block.size * 0.5;
    var safeHalf = half - 1.5;
    var maxAxis = Math.max(Math.abs(dx), Math.abs(dz));

    if (distToCenter <= CFG.BLOCK.CENTER_RADIUS) {
      return { status: 'center', distToCenter: distToCenter, overflow: 0, outX: 0, outZ: 0 };
    }
    if (maxAxis <= safeHalf) {
      return { status: 'safe', distToCenter: distToCenter, overflow: 0, outX: 0, outZ: 0 };
    }
    if (maxAxis <= half + slipMargin) {
      var ox = Math.abs(dx) >= Math.abs(dz) ? (dx >= 0 ? 1 : -1) : 0;
      var oz = Math.abs(dz) > Math.abs(dx) ? (dz >= 0 ? 1 : -1) : 0;
      return {
        status: 'edge',
        distToCenter: distToCenter,
        overflow: maxAxis - safeHalf,
        outX: ox,
        outZ: oz
      };
    }
    return { status: 'miss', distToCenter: distToCenter, overflow: maxAxis - half, outX: dx, outZ: dz };
  }

  // ==================== 特效生成 ====================
  function spawnRipple(x, y, z, color, startR, endR, duration, lineWidth) {
    ripples.push({
      x: x,
      y: y,
      z: z,
      color: color || '#FFD24C',
      startR: startR || 10,
      endR: endR || 64,
      duration: duration || 0.58,
      lineWidth: lineWidth || 3.4,
      age: 0,
      alpha: 0.9
    });
  }

  function spawnParticles(x, y, z, count, opts) {
    var o = opts || {};
    var colors = o.colors || ['#FFE066', '#FFF6BF', '#FF9F5A'];
    var shape = o.shape || 'circle';
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = lerp(o.speedMin || 36, o.speedMax || 115, Math.random());
      particles.push({
        x: x + (Math.random() - 0.5) * (o.spread || 10),
        y: y + Math.random() * 8,
        z: z + (Math.random() - 0.5) * (o.spread || 10),
        vx: Math.cos(ang) * spd,
        vy: lerp(o.vyMin || 65, o.vyMax || 165, Math.random()),
        vz: Math.sin(ang) * spd,
        gravity: o.gravity || 320,
        size: lerp(o.sizeMin || 3.2, o.sizeMax || 6.4, Math.random()),
        color: colors[i % colors.length],
        shape: shape,
        rot: Math.random() * Math.PI * 2,
        rotVel: (Math.random() - 0.5) * 8,
        life: lerp(o.lifeMin || 0.45, o.lifeMax || 0.9, Math.random()),
        maxLife: 0.9,
        alpha: 0.95
      });
      particles[particles.length - 1].maxLife = particles[particles.length - 1].life;
    }
  }

  function spawnFloatingText(x, y, z, text, opts) {
    var o = opts || {};
    floatingTexts.push({
      x: x,
      y: y,
      z: z,
      offsetY: 0,
      riseSpeed: o.riseSpeed || 54,
      text: text,
      color: o.color || '#FFF3A1',
      stroke: o.stroke || 'rgba(72, 46, 22, 0.88)',
      fontSize: o.fontSize || 24,
      life: o.life || 0.95,
      maxLife: o.life || 0.95
    });
  }

  // ==================== 开局与重置 ====================
  function resetRun(targetPhase) {
    AUDIO.stopAll();
    phase = targetPhase || 'playing';

    score = 0;
    jumps = 0;
    centerCombo = 0;
    maxCenterCombo = 0;
    bonusCount = 0;
    isNewRecordThisRun = false;
    hasJumpedOnce = false;
    bgPhase = 0;
    bgPhaseTarget = 0;

    blocks = [];
    currentIndex = 0;
    lastDir = 'x';
    sameDirCount = 1;
    lastEasterId = null;

    ripples = [];
    particles = [];
    floatingTexts = [];
    activeInput = null;
    activePointerId = null;

    var first = createBlockInstance(0, 0, 'porcelain', CFG.BLOCK.FIRST_SIZE, true);
    blocks.push(first);
    var second = spawnNextBlock();
    // 开局第二块已在位，无需高空掉落遮挡首帧构图
    second.dropY = 0;

    frog.x = first.x;
    frog.y = 0;
    frog.z = first.z;
    frog.groundY = 0;
    frog.facing = second.dirFromPrev || 'x';
    frog.state = 'idle';
    frog.chargeSec = 0;
    frog.chargeRatio = 0;
    frog.jumpProgress = 0;
    frog.flipAngle = 0;
    frog.squashX = 1;
    frog.squashY = 1;
    frog.squashVelX = 0;
    frog.squashVelY = 0;
    frog.laughTimer = 0;
    frog.laughIntensity = 1;
    frog.combo = 0;
    frog.fallTilt = 0;

    updateCameraTarget();
    camera.x = camera.targetX;
    camera.y = camera.targetY;
    camera.z = camera.targetZ;

    updateHudScore(false);
    updateComboBadge();

    if (dom.gameToast) dom.gameToast.classList.add('hidden');
    if (dom.gameOverModal) dom.gameOverModal.classList.add('hidden');
    if (dom.startOverlay) {
      dom.startOverlay.classList.toggle('hidden', phase !== 'start');
    }
    setHoldHintVisible(phase === 'playing');
  }

  function startGameFromOverlay() {
    AUDIO.unlock();
    AUDIO.playUiClick();
    if (phase === 'start') {
      phase = 'playing';
      if (dom.startOverlay) dom.startOverlay.classList.add('hidden');
      setHoldHintVisible(true);
    } else {
      resetRun('playing');
    }
  }

  // ==================== 蓄力与起跳控制 ====================
  function canStartCharge() {
    if (phase !== 'playing') return false;
    return frog.state === 'idle' || frog.state === 'laugh';
  }

  function beginCharge(source, pointerId) {
    if (!canStartCharge()) return false;
    if (activeInput !== null) return false;

    AUDIO.unlock();
    // 若正在大笑，玩家随时可按住蓄力顺滑接下一跳
    if (frog.state === 'laugh') {
      AUDIO.stopLaugh();
      frog.laughTimer = 0;
    }

    activeInput = source;
    activePointerId = pointerId != null ? pointerId : null;
    frog.state = 'charge';
    frog.chargeSec = 0;
    frog.chargeRatio = 0;

    var curr = getCurrentBlock();
    var next = getNextBlock();
    if (curr && next) {
      frog.facing = (Math.abs(next.x - curr.x) >= Math.abs(next.z - curr.z)) ? 'x' : 'z';
    }

    AUDIO.startCharge();
    return true;
  }

  function releaseCharge(source, pointerId) {
    if (activeInput === null) return;
    if (source && activeInput !== source) return;
    if (pointerId != null && activePointerId !== null && pointerId !== activePointerId) return;

    activeInput = null;
    activePointerId = null;

    if (phase !== 'playing' || frog.state !== 'charge') {
      AUDIO.stopCharge();
      return;
    }

    var heldSec = Math.max(CFG.CHARGE.MIN_SEC, frog.chargeSec);
    var ratio = CFG.chargeToRatio(heldSec);
    var dist = CFG.chargeToDistance(heldSec);
    var arcH = CFG.chargeToArcHeight(heldSec);
    var dur = CFG.chargeToJumpDuration(heldSec);

    var curr = getCurrentBlock();
    var next = getNextBlock();
    var ux = 1;
    var uz = 0;

    if (next) {
      var toX = next.x - frog.x;
      var toZ = next.z - frog.z;
      var toLen = Math.hypot(toX, toZ);
      if (toLen > 1) {
        ux = toX / toLen;
        uz = toZ / toLen;
      } else {
        var fallbackDir = CFG.ISO.DIRS[frog.facing] || CFG.ISO.DIRS.x;
        ux = fallbackDir.dx;
        uz = fallbackDir.dz;
      }
    }

    // 释放当前方块下沉回弹速度
    if (curr) {
      curr.sinkVel = -curr.sinkY * 14;
    }

    jumpMotion.startX = frog.x;
    jumpMotion.startY = frog.y;
    jumpMotion.startZ = frog.z;
    jumpMotion.endX = frog.x + ux * dist;
    jumpMotion.endY = 0;
    jumpMotion.endZ = frog.z + uz * dist;
    jumpMotion.ux = ux;
    jumpMotion.uz = uz;
    jumpMotion.arcHeight = arcH;
    jumpMotion.duration = dur;
    jumpMotion.elapsed = 0;
    jumpMotion.doFlip = ratio >= CFG.CHARGE.FLIP_THRESHOLD;
    jumpMotion.flipDir = frog.facing === 'z' ? -1 : 1;

    frog.state = 'jump';
    frog.jumpProgress = 0;
    frog.flipAngle = 0;
    frog.chargeSec = 0;
    frog.chargeRatio = 0;
    // 起跳瞬间轻微纵向拉长
    frog.squashX = 0.84;
    frog.squashY = 1.20;

    if (!hasJumpedOnce) {
      hasJumpedOnce = true;
      setHoldHintVisible(false);
    }

    // 起跳柔白小尘烟
    spawnParticles(jumpMotion.startX, 2, jumpMotion.startZ, 6, {
      colors: ['#FFFDF8', '#F2E5D2', '#FFE8A3'],
      speedMin: 22,
      speedMax: 68,
      vyMin: 24,
      vyMax: 72,
      sizeMin: 2.6,
      sizeMax: 5.0,
      lifeMin: 0.25,
      lifeMax: 0.45
    });

    AUDIO.playJump(ratio);
  }

  function cancelActiveCharge() {
    if (activeInput === null) return;
    activeInput = null;
    activePointerId = null;
    AUDIO.stopCharge();
    if (frog.state === 'charge') {
      frog.state = 'idle';
      frog.chargeSec = 0;
      frog.chargeRatio = 0;
    }
  }

  // ==================== 落地结算与彩蛋触发 ====================
  function triggerFall(mode, reason, outX, outZ, baseTiltSign) {
    frog.state = 'fall';
    frog.laughTimer = 0;
    frog.flipAngle = 0;
    frog.fallTilt = 0;

    fallMotion.mode = mode; // 'slip' | 'miss'
    fallMotion.reason = reason;
    fallMotion.slipElapsed = 0;
    fallMotion.slipDuration = 0.24;
    fallMotion.elapsed = 0;
    fallMotion.modalShown = false;

    if (mode === 'slip') {
      // 踩在最外沿：先沿外侧歪斜滑倒，再坠落
      var oLen = Math.hypot(outX || 0, outZ || 0) || 1;
      fallMotion.vx = (outX / oLen) * 86;
      fallMotion.vz = (outZ / oLen) * 86;
      fallMotion.vy = 26;
      fallMotion.tiltVel = (baseTiltSign || 1) * 5.2;
      AUDIO.playLand('porcelain');
    } else {
      // 直接踩空：沿跳跃惯性继续下坠
      fallMotion.vx = jumpMotion.ux * 72;
      fallMotion.vz = jumpMotion.uz * 72;
      fallMotion.vy = -48;
      fallMotion.tiltVel = (baseTiltSign || 1) * 3.8;
      AUDIO.playFall();
    }
  }

  function handleJumpLanding() {
    var curr = getCurrentBlock();
    var next = getNextBlock();
    var fx = jumpMotion.endX;
    var fz = jumpMotion.endZ;

    frog.x = fx;
    frog.z = fz;
    frog.y = 0;
    frog.groundY = 0;
    frog.flipAngle = 0;
    frog.jumpProgress = 1;

    var resNext = evaluateLandingOnBlock(next, fx, fz);
    var resCurr = evaluateLandingOnBlock(curr, fx, fz);

    // 1. 成功落在目标方块上（中心或普通）
    if (next && (resNext.status === 'center' || resNext.status === 'safe')) {
      next.isTarget = false;
      next.dropY = 0;
      next.sinkY = 7.5 * (next.sinkMul || 1);
      next.sinkVel = 0;

      currentIndex++;
      jumps++;
      // 每 10 跳完整流转一个暖瓷色板主题
      bgPhaseTarget = jumps / 10;

      // 落地弹性微扁
      frog.squashX = 1.24;
      frog.squashY = 0.78;
      frog.groundY = -next.sinkY;
      frog.y = frog.groundY;

      var nextDef = CFG.getBlockDef(next.typeId);
      AUDIO.playLand(nextDef.material);

      if (resNext.status === 'center') {
        centerCombo++;
        if (centerCombo > maxCenterCombo) maxCenterCombo = centerCombo;
        var pts = CFG.getCenterScore(centerCombo);
        score += pts;
        next.centerPulse = 1.0;

        AUDIO.playCenterHit(centerCombo);

        // 双层金色靶心扩散光圈
        spawnRipple(next.x, 1, next.z, '#FFD447', 10, 74, 0.62, 4.0);
        spawnRipple(next.x, 1.5, next.z, '#FFF7CC', 6, 48, 0.44, 2.4);

        // 金色星芒粒子
        spawnParticles(next.x, 6, next.z, 12 + Math.min(10, centerCombo * 2), {
          colors: ['#FFE052', '#FFF8C7', '#FFA940', '#FF7B54'],
          shape: 'star',
          speedMin: 48,
          speedMax: 145,
          vyMin: 90,
          vyMax: 195,
          sizeMin: 3.6,
          sizeMax: 6.8,
          lifeMin: 0.52,
          lifeMax: 0.95
        });

        spawnFloatingText(next.x, 76, next.z, '中心 +' + pts, {
          color: centerCombo >= 2 ? '#FFE45E' : '#FFF7C4',
          stroke: '#6B360B',
          fontSize: centerCombo >= 3 ? 30 : 26,
          life: 1.05
        });

        // 连续中心 >= 2：触发奶蛙捧腹大笑态 + 播放真实奶蛙笑声
        if (CFG.shouldTriggerLaugh(centerCombo)) {
          frog.state = 'laugh';
          frog.laughTimer = CFG.SCORING.LAUGH_DURATION_SEC;
          frog.laughIntensity = clamp(0.95 + (centerCombo - 2) * 0.14, 0.95, 1.4);
          frog.combo = centerCombo;

          AUDIO.playLaugh(centerCombo, CFG.SCORING.LAUGH_DURATION_SEC);
          spawnRipple(next.x, 2, next.z, '#FF9E44', 14, 96, 0.78, 4.6);
          showToast('😂', '连续 ' + centerCombo + ' 次靶心！奶蛙捧腹大笑 +' + pts, 2100);
        } else {
          frog.state = 'idle';
          frog.laughTimer = 0;
        }
      } else {
        // 普通安全命中
        centerCombo = 0;
        score += CFG.SCORING.NORMAL_POINTS;
        frog.state = 'idle';
        frog.laughTimer = 0;

        spawnRipple(fx, 1, fz, 'rgba(255, 250, 238, 0.92)', 8, 42, 0.46, 2.6);
        spawnParticles(fx, 4, fz, 7, {
          colors: ['#FFFDF6', '#F3E5CE', '#FFE499'],
          speedMin: 28,
          speedMax: 78,
          vyMin: 45,
          vyMax: 110,
          sizeMin: 2.6,
          sizeMax: 4.8,
          lifeMin: 0.35,
          lifeMax: 0.62
        });
        spawnFloatingText(fx, 68, fz, '+1', {
          color: '#FFFDF7',
          stroke: 'rgba(84, 58, 34, 0.85)',
          fontSize: 22,
          life: 0.82
        });
      }

      updateHudScore(true);
      updateComboBadge();

      // 生成下一块目标平台并更新朝向与镜头
      var spawned = spawnNextBlock();
      frog.facing = spawned.dirFromPrev || 'x';
      updateCameraTarget();
      return;
    }

    // 2. 蓄力偏短仍安全落回当前方块（原地小跳，不加分）
    if (curr && (resCurr.status === 'center' || resCurr.status === 'safe')) {
      curr.sinkY = 5.5 * (curr.sinkMul || 1);
      curr.sinkVel = 0;
      frog.state = 'idle';
      frog.squashX = 1.18;
      frog.squashY = 0.84;
      frog.groundY = -curr.sinkY;
      frog.y = frog.groundY;

      var currDef = CFG.getBlockDef(curr.typeId);
      AUDIO.playLand(currDef.material);
      spawnRipple(fx, 1, fz, 'rgba(255, 248, 234, 0.8)', 6, 32, 0.36, 2.0);
      return;
    }

    // 3. 踩在目标方块或当前方块的最外沿 -> 边缘滑落
    var tiltSign = frog.facing === 'z' ? -1 : 1;
    if (next && resNext.status === 'edge') {
      var projDir = (resNext.outX - resNext.outZ) >= 0 ? 1 : -1;
      triggerFall('slip', 'slip', resNext.outX, resNext.outZ, projDir);
      return;
    }
    if (curr && resCurr.status === 'edge') {
      var currProjDir = (resCurr.outX - resCurr.outZ) >= 0 ? 1 : -1;
      triggerFall('slip', 'slip', resCurr.outX, resCurr.outZ, currProjDir);
      return;
    }

    // 4. 彻底踩空：判断是跳短还是跳过了头，用于结算幽默提示
    var missReason = 'short';
    if (curr && next) {
      var segDist = Math.hypot(next.x - curr.x, next.z - curr.z);
      var jumpedDist = Math.hypot(fx - curr.x, fz - curr.z);
      missReason = jumpedDist > segDist ? 'over' : 'short';
    }
    triggerFall('miss', missReason, jumpMotion.ux, jumpMotion.uz, tiltSign);
  }

  function triggerEasterReward(block, def) {
    block.easterTriggered = true;
    block.easterProgress = 1;
    block.sinkY = 6 * (block.sinkMul || 1);
    block.centerPulse = 1.0;

    bonusCount++;
    score += def.bonus || 5;
    updateHudScore(true);

    AUDIO.playEasterBonus(def.id);
    showToast(def.toastIcon || '🎁', def.toastText || (def.name + ' +' + def.bonus), 2200);

    // 彩蛋专属粒子配色与形状
    var pOpts = {
      colors: ['#FFE052', '#FFF8C4', '#FF9F5A'],
      shape: 'star',
      speedMin: 55,
      speedMax: 150,
      vyMin: 110,
      vyMax: 215,
      sizeMin: 4.0,
      sizeMax: 7.2,
      lifeMin: 0.65,
      lifeMax: 1.15
    };
    if (def.id === 'manhole') {
      pOpts.colors = ['#FFFFFF', '#EDF2F7', '#FFE58A'];
      pOpts.shape = 'circle';
    } else if (def.id === 'rubik') {
      pOpts.colors = ['#FF8C7A', '#FFD859', '#A7DA87', '#8BC8F2', '#FFF9EE'];
      pOpts.shape = 'square';
    } else if (def.id === 'convenience_store') {
      pOpts.colors = ['#FFE58A', '#EB5C4B', '#FFFBF2', '#82C776'];
    }

    spawnRipple(block.x, 1.5, block.z, '#FFB72B', 14, 88, 0.72, 4.4);
    spawnRipple(block.x, 2.0, block.z, '#FFF7CC', 8, 56, 0.50, 2.6);
    spawnParticles(block.x, 10, block.z, 18, pOpts);
    spawnFloatingText(block.x, 86, block.z, (def.toastIcon || '✨') + ' +' + def.bonus, {
      color: '#FFE052',
      stroke: '#6A360B',
      fontSize: 28,
      life: 1.2
    });
  }

  function showGameOverModal() {
    if (phase === 'gameover') return;
    phase = 'gameover';
    AUDIO.stopCharge();
    setHoldHintVisible(false);

    if (score > bestScore) {
      bestScore = score;
      isNewRecordThisRun = true;
      writeLocalBest(bestScore);
    }

    // 提交全球/本地排行榜
    submitRunScore();

    if (dom.finalScore) dom.finalScore.textContent = String(score);
    if (dom.finalMaxCombo) dom.finalMaxCombo.textContent = maxCenterCombo + ' 连击';
    if (dom.finalBest) dom.finalBest.textContent = String(bestScore);
    if (dom.newRecordBadge) {
      dom.newRecordBadge.classList.toggle('hidden', !(isNewRecordThisRun && score > 0));
    }

    if (dom.overTitle && dom.overSummary) {
      if (fallMotion.reason === 'slip') {
        dom.overTitle.textContent = '脚底一滑踩空边沿！';
        dom.overSummary.textContent = '差那么一丢丢就稳稳站住了，再来一把找回手感～';
      } else if (fallMotion.reason === 'over') {
        dom.overTitle.textContent = '蓄力太猛跳飞啦！';
        dom.overSummary.textContent = '松手稍早一拍就能精准落中靶心红点！';
      } else {
        dom.overTitle.textContent = '差一点点就够到啦！';
        dom.overSummary.textContent = '多按半拍蓄足弹性，连续正心触发奶蛙捧腹大笑～';
      }
      if (score >= 80) {
        dom.overTitle.textContent = '软陶跳跃大师！';
        dom.overSummary.textContent = '累计跳过 ' + jumps + ' 个方块，最高连续靶心 ' + maxCenterCombo + ' 次！';
      }
    }

    if (dom.gameOverModal) {
      dom.gameOverModal.classList.remove('hidden');
    }
  }

  // ==================== 物理与动画帧更新 ====================
  function updateBlocks(dt) {
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];

      // 1. 新生成方块轻盈落下弹跳
      if (b.dropY > 0 || b.dropVel !== 0) {
        b.dropVel -= 1450 * dt;
        b.dropY += b.dropVel * dt;
        if (b.dropY <= 0) {
          b.dropY = 0;
          if (Math.abs(b.dropVel) > 130) {
            b.dropVel = -b.dropVel * 0.24;
          } else {
            b.dropVel = 0;
          }
        }
      }

      // 2. 蓄力下沉与松手阻尼弹性回弹
      var isChargingThis = (i === currentIndex && frog.state === 'charge');
      if (!isChargingThis && (Math.abs(b.sinkY) > 0.05 || Math.abs(b.sinkVel) > 0.05)) {
        var springAcc = -b.sinkY * 180 - b.sinkVel * 16;
        b.sinkVel += springAcc * dt;
        b.sinkY += b.sinkVel * dt;
        if (Math.abs(b.sinkY) < 0.08 && Math.abs(b.sinkVel) < 0.4) {
          b.sinkY = 0;
          b.sinkVel = 0;
        }
      }

      // 3. 靶心命中脉冲自然衰减
      if (b.centerPulse > 0) {
        b.centerPulse = Math.max(0, b.centerPulse - dt * 1.8);
      }
    }
  }

  function updateFrog(dt) {
    var curr = getCurrentBlock();

    // 弹性挤压回归 (1, 1)
    var sxAcc = (1 - frog.squashX) * 140 - frog.squashVelX * 15;
    var syAcc = (1 - frog.squashY) * 140 - frog.squashVelY * 15;
    frog.squashVelX += sxAcc * dt;
    frog.squashVelY += syAcc * dt;
    frog.squashX += frog.squashVelX * dt;
    frog.squashY += frog.squashVelY * dt;

    if (frog.state === 'charge') {
      frog.chargeSec = Math.min(CFG.CHARGE.MAX_SEC, frog.chargeSec + dt);
      frog.chargeRatio = CFG.chargeToRatio(frog.chargeSec);
      AUDIO.updateCharge(frog.chargeRatio);

      if (curr) {
        curr.sinkY = CFG.BLOCK.COMPRESS_MAX_Y * (curr.sinkMul || 1) * frog.chargeRatio;
        curr.sinkVel = 0;
        frog.groundY = RENDERER.getBlockTopY(curr);
        frog.y = frog.groundY;
      }
      return;
    }

    if (frog.state === 'jump') {
      jumpMotion.elapsed += dt;
      var t = clamp(jumpMotion.elapsed / jumpMotion.duration, 0, 1);
      frog.jumpProgress = t;
      frog.x = lerp(jumpMotion.startX, jumpMotion.endX, t);
      frog.z = lerp(jumpMotion.startZ, jumpMotion.endZ, t);
      var baseY = lerp(jumpMotion.startY, jumpMotion.endY, t);
      frog.y = baseY + 4 * jumpMotion.arcHeight * t * (1 - t);
      frog.groundY = 0;

      if (jumpMotion.doFlip) {
        // 缓入缓出 360° 前空翻
        var smoothT = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        frog.flipAngle = jumpMotion.flipDir * smoothT * Math.PI * 2;
      } else {
        frog.flipAngle = 0;
      }

      if (t >= 1) {
        handleJumpLanding();
      }
      return;
    }

    if (frog.state === 'fall') {
      fallMotion.elapsed += dt;
      if (fallMotion.mode === 'slip' && fallMotion.slipElapsed < fallMotion.slipDuration) {
        fallMotion.slipElapsed += dt;
        var st = clamp(fallMotion.slipElapsed / fallMotion.slipDuration, 0, 1);
        frog.x += fallMotion.vx * dt * (0.45 + 0.55 * st);
        frog.z += fallMotion.vz * dt * (0.45 + 0.55 * st);
        frog.y = -st * st * 14;
        frog.fallTilt += fallMotion.tiltVel * dt;
        if (fallMotion.slipElapsed >= fallMotion.slipDuration) {
          AUDIO.playFall();
        }
      } else {
        fallMotion.vy -= 920 * dt;
        frog.x += fallMotion.vx * dt;
        frog.z += fallMotion.vz * dt;
        frog.y += fallMotion.vy * dt;
        frog.fallTilt += fallMotion.tiltVel * dt * 0.65;
      }

      if (!fallMotion.modalShown && (fallMotion.elapsed >= 0.85 || frog.y < -260)) {
        fallMotion.modalShown = true;
        showGameOverModal();
      }
      return;
    }

    // 静止站立或捧腹大笑：紧贴当前方块顶面
    if (curr) {
      frog.groundY = RENDERER.getBlockTopY(curr);
      frog.y = frog.groundY;
    }

    if (frog.state === 'laugh') {
      frog.laughTimer -= dt;
      if (frog.laughTimer <= 0) {
        frog.laughTimer = 0;
        frog.state = 'idle';
      }
    }

    // 彩蛋方块 1.5s 静止停留检测（每个彩蛋方块仅触发一次）
    if (phase === 'playing' && curr && !curr.easterTriggered) {
      var def = CFG.getBlockDef(curr.typeId);
      if (def.isEaster) {
        var dwellTarget = def.dwellSec || CFG.SCORING.EASTER_DWELL_SEC;
        curr.easterDwell += dt;
        curr.easterProgress = clamp(curr.easterDwell / dwellTarget, 0, 1);
        if (curr.easterDwell >= dwellTarget) {
          triggerEasterReward(curr, def);
        }
      }
    }
  }

  function updateEffects(dt) {
    var i;
    for (i = ripples.length - 1; i >= 0; i--) {
      var rp = ripples[i];
      rp.age += dt;
      if (rp.age >= rp.duration) {
        ripples.splice(i, 1);
      }
    }

    for (i = particles.length - 1; i >= 0; i--) {
      var pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      pt.vy -= pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.rot += pt.rotVel * dt;
      if (pt.y < -40) pt.life = 0;
    }

    for (i = floatingTexts.length - 1; i >= 0; i--) {
      var ft = floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        floatingTexts.splice(i, 1);
        continue;
      }
      ft.offsetY += ft.riseSpeed * dt;
      ft.riseSpeed *= Math.pow(0.28, dt);
    }
  }

  function step(dt) {
    elapsedTime += dt;

    // 镜头丝滑追踪
    var camEase = 1 - Math.exp(-7.5 * dt);
    camera.x = lerp(camera.x, camera.targetX, camEase);
    camera.y = lerp(camera.y, camera.targetY, camEase);
    camera.z = lerp(camera.z, camera.targetZ, camEase);

    // 背景柔光随跳数缓变
    var bgEase = 1 - Math.exp(-2.4 * dt);
    bgPhase = lerp(bgPhase, bgPhaseTarget, bgEase);

    updateBlocks(dt);
    updateFrog(dt);
    updateEffects(dt);
  }

  function render() {
    if (!ctx || !view) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    RENDERER.renderScene(ctx, {
      width: view.width,
      height: view.height,
      score: score,
      jumps: jumps,
      bgPhase: bgPhase,
      time: elapsedTime,
      camera: camera,
      blocks: blocks,
      frog: frog,
      ripples: ripples,
      particles: particles,
      floatingTexts: floatingTexts
    }, view);
  }

  function frameLoop(nowMs) {
    rafId = global.requestAnimationFrame(frameLoop);
    if (pausedByHidden) {
      lastFrameMs = nowMs;
      return;
    }
    if (!lastFrameMs) lastFrameMs = nowMs;
    var rawDt = (nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;
    // 帧率保护：限制最大步长避免切回页面穿模
    var dt = clamp(rawDt, 0.001, 0.05);
    step(dt);
    render();
  }

  // ==================== 画布尺寸与响应式 DPR ====================
  function resizeCanvas() {
    if (!dom.canvas || !dom.stageWrap) return;
    var rect = dom.stageWrap.getBoundingClientRect();
    var cssW = Math.max(320, Math.round(rect.width || global.innerWidth || 390));
    var cssH = Math.max(320, Math.round(rect.height || global.innerHeight || 640));
    var isTouchDevice = ('ontouchstart' in global) || (navigator.maxTouchPoints > 0) || cssW <= 768;
    var maxDpr = isTouchDevice ? CFG.PERF.MAX_DPR_MOBILE : CFG.PERF.MAX_DPR_DESKTOP;
    dpr = clamp(global.devicePixelRatio || 1, 1, maxDpr);

    dom.canvas.width = Math.round(cssW * dpr);
    dom.canvas.height = Math.round(cssH * dpr);
    view = RENDERER.computeViewport(cssW, cssH);
    render();
  }

  // ==================== 事件绑定（触屏防长按菜单 + 鼠标 + 键盘） ====================
  function isInteractiveControl(target) {
    if (!target || typeof target.closest !== 'function') return false;
    return !!target.closest('button, a, input, textarea, select, .modal-card, .start-card');
  }

  function bindEvents() {
    var canvas = dom.canvas;
    var stage = dom.stageWrap;

    // 彻底拦截画布与舞台长按右键菜单与选字
    var blockNative = function (e) {
      if (!isInteractiveControl(e.target)) {
        e.preventDefault();
      }
    };
    canvas.addEventListener('contextmenu', blockNative);
    canvas.addEventListener('selectstart', blockNative);
    stage.addEventListener('contextmenu', blockNative);
    stage.addEventListener('selectstart', blockNative);

    // 显式以 { passive: false } 拦截画布 touchstart/touchmove，杜绝手机端长按菜单和拖拽滚动
    canvas.addEventListener('touchstart', function (e) {
      e.preventDefault();
      if (typeof global.PointerEvent === 'undefined') {
        beginCharge('touch', null);
      }
    }, { passive: false });

    canvas.addEventListener('touchmove', function (e) {
      e.preventDefault();
    }, { passive: false });

    if (typeof global.PointerEvent !== 'undefined') {
      canvas.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        if (beginCharge('pointer', e.pointerId)) {
          try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
        }
      });

      var onPointerRelease = function (e) {
        if (activeInput === 'pointer' && activePointerId === e.pointerId) {
          releaseCharge('pointer', e.pointerId);
        }
      };
      canvas.addEventListener('pointerup', onPointerRelease);
      canvas.addEventListener('pointercancel', onPointerRelease);
      global.addEventListener('pointerup', onPointerRelease);
    } else {
      // 无 PointerEvent 旧环境兼容
      canvas.addEventListener('touchend', function (e) {
        e.preventDefault();
        releaseCharge('touch', null);
      }, { passive: false });

      canvas.addEventListener('touchcancel', function () {
        cancelActiveCharge();
      }, { passive: false });

      canvas.addEventListener('mousedown', function (e) {
        if (e.button !== 0) return;
        e.preventDefault();
        beginCharge('mouse', null);
      });

      global.addEventListener('mouseup', function () {
        releaseCharge('mouse', null);
      });
    }

    // PC 键盘控制（Space 蓄力跳跃，M 静音，R 重开）
    global.addEventListener('keydown', function (e) {
      var code = e.code || e.key;
      if (code === 'Space' || code === ' ') {
        e.preventDefault();
        if (e.repeat) return;
        if (phase === 'start') {
          startGameFromOverlay();
          return;
        }
        if (phase === 'gameover') {
          AUDIO.playUiClick();
          resetRun('playing');
          return;
        }
        beginCharge('key', null);
      } else if ((code === 'KeyM' || code === 'm' || code === 'M') && !e.repeat) {
        AUDIO.toggleMute();
        updateMuteButton();
      } else if ((code === 'KeyR' || code === 'r' || code === 'R') && !e.repeat) {
        if (phase !== 'start') {
          AUDIO.playUiClick();
          resetRun('playing');
        }
      }
    });

    global.addEventListener('keyup', function (e) {
      var code = e.code || e.key;
      if (code === 'Space' || code === ' ') {
        e.preventDefault();
        releaseCharge('key', null);
      }
    });

    // 顶栏与弹窗按钮
    if (dom.btnStart) {
      dom.btnStart.addEventListener('click', startGameFromOverlay);
    }
    if (dom.btnPlayAgain) {
      dom.btnPlayAgain.addEventListener('click', function () {
        AUDIO.unlock();
        AUDIO.playUiClick();
        resetRun('playing');
      });
    }
    if (dom.btnRestart) {
      dom.btnRestart.addEventListener('click', function () {
        AUDIO.unlock();
        AUDIO.playUiClick();
        resetRun('playing');
      });
    }
    if (dom.btnMute) {
      dom.btnMute.addEventListener('click', function () {
        AUDIO.unlock();
        AUDIO.toggleMute();
        updateMuteButton();
        if (!AUDIO.isMuted()) AUDIO.playUiClick();
      });
    }
    if (dom.btnStartLeaderboard) {
      dom.btnStartLeaderboard.addEventListener('click', openLeaderboard);
    }
    if (dom.btnOverLeaderboard) {
      dom.btnOverLeaderboard.addEventListener('click', openLeaderboard);
    }

    // 窗口缩放、失焦与切后台节电暂停
    global.addEventListener('resize', resizeCanvas);
    global.addEventListener('orientationchange', function () {
      global.setTimeout(resizeCanvas, 120);
    });
    global.addEventListener('blur', function () {
      cancelActiveCharge();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        pausedByHidden = true;
        cancelActiveCharge();
        AUDIO.stopAll();
      } else {
        pausedByHidden = false;
        lastFrameMs = 0;
      }
    });
  }

  // ==================== 启动入口 ====================
  function cacheDom() {
    dom.stageWrap = document.getElementById('stageWrap');
    dom.canvas = document.getElementById('gameCanvas');
    dom.hudScore = document.getElementById('hudScore');
    dom.hudBest = document.getElementById('hudBest');
    dom.hudComboBadge = document.getElementById('hudComboBadge');
    dom.hudComboText = document.getElementById('hudComboText');
    dom.btnMute = document.getElementById('btnMute');
    dom.btnRestart = document.getElementById('btnRestart');
    dom.gameToast = document.getElementById('gameToast');
    dom.gameToastIcon = document.getElementById('gameToastIcon');
    dom.gameToastText = document.getElementById('gameToastText');
    dom.holdHint = document.getElementById('holdHint');
    dom.startOverlay = document.getElementById('startOverlay');
    dom.startBestVal = document.getElementById('startBestVal');
    dom.btnStart = document.getElementById('btnStart');
    dom.btnStartLeaderboard = document.getElementById('btnStartLeaderboard');
    dom.gameOverModal = document.getElementById('gameOverModal');
    dom.overBadge = document.getElementById('overBadge');
    dom.newRecordBadge = document.getElementById('newRecordBadge');
    dom.overTitle = document.getElementById('overTitle');
    dom.overSummary = document.getElementById('overSummary');
    dom.finalScore = document.getElementById('finalScore');
    dom.finalMaxCombo = document.getElementById('finalMaxCombo');
    dom.finalBest = document.getElementById('finalBest');
    dom.btnPlayAgain = document.getElementById('btnPlayAgain');
    dom.btnOverLeaderboard = document.getElementById('btnOverLeaderboard');
  }

  function init() {
    cacheDom();
    if (!dom.canvas) return;
    ctx = dom.canvas.getContext('2d', { alpha: false });
    bestScore = readLocalBest();
    updateMuteButton();

    resizeCanvas();
    resetRun('start');
    bindEvents();

    lastFrameMs = 0;
    rafId = global.requestAnimationFrame(frameLoop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.NaiwaJumpGame = {
    reset: function () { resetRun('playing'); },
    getState: function () {
      return {
        phase: phase,
        score: score,
        bestScore: bestScore,
        jumps: jumps,
        centerCombo: centerCombo,
        maxCenterCombo: maxCenterCombo,
        bonusCount: bonusCount,
        frogState: frog.state
      };
    }
  };
})(window);
