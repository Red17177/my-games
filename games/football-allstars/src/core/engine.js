(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  /**
   * Pure simulation engine (NO DOM, NO Canvas, NO window.innerWidth).
   */
  var world = null;
  var rng = null;

  var VALID_DIFFICULTIES = {
    rookie: 'rookie',
    amateur: 'amateur',
    pro: 'pro',
    master: 'master',
    easy: 'rookie',
    normal: 'amateur',
    hard: 'pro',
    legend: 'master'
  };

  var VALID_MODES = {
    '1P_VS_AI': '1P_VS_AI',
    '2P_VS_2P': '2P_VS_2P'
  };

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function createEmptyStats() {
    return {
      blue: { shots: 0, passes: 0, tackles: 0 },
      red: { shots: 0, passes: 0, tackles: 0 }
    };
  }

  function findPlayerById(players, id) {
    if (!Array.isArray(players) || !id) return null;
    for (var i = 0; i < players.length; i++) {
      if (players[i] && players[i].id === id) return players[i];
    }
    return null;
  }

  function normalizeDifficulty(level) {
    if (typeof level === 'string') {
      var key = level.trim().toLowerCase();
      if (VALID_DIFFICULTIES[key]) return VALID_DIFFICULTIES[key];
    }
    return 'amateur';
  }

  function normalizeMode(mode) {
    if (typeof mode === 'string') {
      var key = mode.trim().toUpperCase();
      if (VALID_MODES[key]) return VALID_MODES[key];
    }
    return '1P_VS_AI';
  }

  function pushEvent(evt) {
    if (!world || !evt || !evt.type) return null;
    if (!Array.isArray(world.frameEvents)) {
      world.frameEvents = [];
    }
    // Preserve custom event metadata (e.g. starId, skillId, skillName, hasBall, angle, dirX, dirY)
    var normalized = {};
    for (var key in evt) {
      if (Object.prototype.hasOwnProperty.call(evt, key)) {
        normalized[key] = evt[key];
      }
    }
    normalized.type = String(evt.type);
    normalized.x = typeof evt.x === 'number' && Number.isFinite(evt.x) ? evt.x : 0;
    normalized.y = typeof evt.y === 'number' && Number.isFinite(evt.y) ? evt.y : 0;
    normalized.z = typeof evt.z === 'number' && Number.isFinite(evt.z) ? evt.z : 0;
    normalized.power = typeof evt.power === 'number' && Number.isFinite(evt.power) ? evt.power : 0;
    normalized.team = evt.team || null;
    normalized.playerId = evt.playerId || null;

    world.frameEvents.push(normalized);
    return normalized;
  }

  function ensureP2ControlTarget(w) {
    if (!w) return;
    var players = Array.isArray(w.players) ? w.players : [];
    if (w.controlledPlayerIdP2 && findPlayerById(players, w.controlledPlayerIdP2)) {
      return;
    }
    var preferred = findPlayerById(players, 'red_3');
    if (preferred) {
      w.controlledPlayerIdP2 = preferred.id;
      return;
    }
    for (var i = 0; i < players.length; i++) {
      if (players[i] && players[i].team === 'red' && players[i].role !== 'GK') {
        w.controlledPlayerIdP2 = players[i].id;
        return;
      }
    }
    w.controlledPlayerIdP2 = 'red_3';
  }

  function ensureP1ControlTarget(w) {
    if (!w) return;
    var players = Array.isArray(w.players) ? w.players : [];
    if (w.controlledPlayerId && findPlayerById(players, w.controlledPlayerId)) {
      return;
    }
    var preferred = findPlayerById(players, 'blue_3');
    if (preferred) {
      w.controlledPlayerId = preferred.id;
      return;
    }
    for (var i = 0; i < players.length; i++) {
      if (players[i] && players[i].team === 'blue' && players[i].role !== 'GK') {
        w.controlledPlayerId = players[i].id;
        return;
      }
    }
    w.controlledPlayerId = 'blue_3';
  }

  function applyTeamStars(w, team, starListOrMap) {
    if (!w || !Array.isArray(w.players) || !starListOrMap) return;
    if (!FAS.Roster || typeof FAS.Roster.applyStarToPlayer !== 'function') return;

    var outfield = [];
    for (var i = 0; i < w.players.length; i++) {
      var p = w.players[i];
      if (p && p.team === team && p.role !== 'GK') {
        outfield.push(p);
      }
    }

    if (Array.isArray(starListOrMap)) {
      for (var j = 0; j < outfield.length && j < starListOrMap.length; j++) {
        var starId = starListOrMap[j];
        if (starId !== undefined) {
          FAS.Roster.applyStarToPlayer(outfield[j], starId);
        }
      }
    } else if (typeof starListOrMap === 'object') {
      for (var k = 0; k < outfield.length; k++) {
        var pl = outfield[k];
        if (Object.prototype.hasOwnProperty.call(starListOrMap, pl.role)) {
          FAS.Roster.applyStarToPlayer(pl, starListOrMap[pl.role]);
        } else if (Object.prototype.hasOwnProperty.call(starListOrMap, k)) {
          FAS.Roster.applyStarToPlayer(pl, starListOrMap[k]);
        }
      }
    }
  }

  var ROLE_AI_INDEX = { GK: 0, DF: 1, MF: 2, FW: 3 };

  function cloneAiLevels(levels) {
    if (Array.isArray(levels)) {
      var out = [];
      for (var i = 0; i < levels.length; i++) {
        out.push(levels[i] !== undefined && levels[i] !== null ? normalizeDifficulty(levels[i]) : null);
      }
      return out;
    }
    if (levels && typeof levels === 'object') {
      var copy = {};
      for (var key in levels) {
        if (Object.prototype.hasOwnProperty.call(levels, key)) {
          copy[key] = levels[key] !== undefined && levels[key] !== null ? normalizeDifficulty(levels[key]) : null;
        }
      }
      return copy;
    }
    return null;
  }

  function applyTeamAiLevels(w, team, levelsOrMap, fallbackDifficulty) {
    if (!w || !Array.isArray(w.players)) return;
    var fallback = normalizeDifficulty(fallbackDifficulty || w.aiDifficulty);
    var teamPlayers = [];
    for (var i = 0; i < w.players.length; i++) {
      var p = w.players[i];
      if (p && p.team === team) {
        teamPlayers.push(p);
      }
    }
    for (var j = 0; j < teamPlayers.length; j++) {
      var pl = teamPlayers[j];
      var rawLevel;
      if (Array.isArray(levelsOrMap)) {
        var roleIdx = Object.prototype.hasOwnProperty.call(ROLE_AI_INDEX, pl.role) ? ROLE_AI_INDEX[pl.role] : j;
        rawLevel = levelsOrMap[roleIdx] !== undefined ? levelsOrMap[roleIdx] : levelsOrMap[j];
      } else if (levelsOrMap && typeof levelsOrMap === 'object') {
        if (Object.prototype.hasOwnProperty.call(levelsOrMap, pl.role)) {
          rawLevel = levelsOrMap[pl.role];
        } else if (Object.prototype.hasOwnProperty.call(levelsOrMap, j)) {
          rawLevel = levelsOrMap[j];
        }
      }
      pl.aiLevel = (rawLevel !== undefined && rawLevel !== null && rawLevel !== '')
        ? normalizeDifficulty(rawLevel)
        : fallback;
    }
  }

  function resetAllPlayerSkillsAndGround(w) {
    if (!w || !Array.isArray(w.players)) return;
    for (var i = 0; i < w.players.length; i++) {
      var p = w.players[i];
      if (!p) continue;
      p.z = 0;
      if (typeof p.vz === 'number') p.vz = 0;
      if (FAS.SkillSystem && typeof FAS.SkillSystem.resetPlayerSkill === 'function') {
        FAS.SkillSystem.resetPlayerSkill(p);
      }
    }
  }

  function init(seed) {
    var config = FAS.Config || {};
    var defaultSeed = typeof config.DEFAULT_SEED === 'number' ? config.DEFAULT_SEED : 20261223;
    var activeSeed = typeof seed === 'number' && Number.isFinite(seed) ? seed : defaultSeed;

    if (!FAS.RNG || typeof FAS.RNG.create !== 'function') {
      throw new Error('FAS.RNG.create is required before FAS.Engine.init');
    }
    if (!FAS.State || typeof FAS.State.createWorld !== 'function') {
      throw new Error('FAS.State.createWorld is required before FAS.Engine.init');
    }

    rng = FAS.RNG.create(activeSeed);
    world = FAS.State.createWorld(activeSeed);
    world.time = 0;
    world.aiDifficulty = 'amateur';
    world.mode = '1P_VS_AI';
    world.controlledPlayerId = 'blue_3';
    world.controlledPlayerIdP2 = 'red_3';
    world.frameEvents = [];
    world.stats = createEmptyStats();
    ensureP1ControlTarget(world);
    ensureP2ControlTarget(world);

    if (FAS.MatchRules && typeof FAS.MatchRules.resetMatch === 'function') {
      FAS.MatchRules.resetMatch(world);
    }
    resetAllPlayerSkillsAndGround(world);

    return world;
  }

  /**
   * Start a customized match with chosen mode, difficulty, match duration, star lineups, and per-player AI levels.
   * @param {Object} [options] { mode, difficulty, durationSec, blueStars, redStars, blueAiLevels, redAiLevels, seed }
   * @returns {Object} world
   */
  function startCustomMatch(options) {
    var opts = options && typeof options === 'object' ? options : {};
    var nextSeed = typeof opts.seed === 'number' && Number.isFinite(opts.seed)
      ? opts.seed
      : (world && typeof world.seed === 'number' ? world.seed : undefined);

    if (!world || nextSeed !== undefined) {
      init(nextSeed);
    }

    var mode = opts.mode !== undefined ? normalizeMode(opts.mode) : normalizeMode(world.mode);
    var difficulty = opts.difficulty !== undefined ? normalizeDifficulty(opts.difficulty) : normalizeDifficulty(world.aiDifficulty);
    var durationSec = (typeof opts.durationSec === 'number' && Number.isFinite(opts.durationSec) && opts.durationSec > 0)
      ? opts.durationSec
      : null;
    var savedBlueAiLevels = cloneAiLevels(opts.blueAiLevels);
    var savedRedAiLevels = cloneAiLevels(opts.redAiLevels);

    world.mode = mode;
    world.aiDifficulty = difficulty;
    world.customMatchOptions = {
      mode: mode,
      difficulty: difficulty,
      durationSec: durationSec,
      blueStars: Array.isArray(opts.blueStars) ? opts.blueStars.slice() : (opts.blueStars || null),
      redStars: Array.isArray(opts.redStars) ? opts.redStars.slice() : (opts.redStars || null),
      blueAiLevels: savedBlueAiLevels,
      redAiLevels: savedRedAiLevels
    };

    if (opts.blueStars) {
      applyTeamStars(world, 'blue', opts.blueStars);
    }
    if (opts.redStars) {
      applyTeamStars(world, 'red', opts.redStars);
    }

    if (FAS.MatchRules && typeof FAS.MatchRules.resetMatch === 'function') {
      FAS.MatchRules.resetMatch(world);
    }

    applyTeamAiLevels(world, 'blue', savedBlueAiLevels, difficulty);
    applyTeamAiLevels(world, 'red', savedRedAiLevels, difficulty);

    if (durationSec !== null && world.match) {
      world.match.timeLeftSec = durationSec;
      world.match.totalDurationSec = durationSec;
    }

    world.time = 0;
    world.mode = mode;
    world.aiDifficulty = difficulty;
    world.controlledPlayerId = 'blue_3';
    world.controlledPlayerIdP2 = 'red_3';
    ensureP1ControlTarget(world);
    ensureP2ControlTarget(world);
    world.frameEvents = [];
    world.stats = createEmptyStats();
    world._a1DoubleTapTimerP1 = 0;
    world._a1DoubleTapTimerP2 = 0;
    resetAllPlayerSkillsAndGround(world);
    if (FAS.VFXRenderer && typeof FAS.VFXRenderer.clear === 'function') {
      FAS.VFXRenderer.clear();
    }

    return world;
  }

  function restartMatch() {
    if (!world) {
      return init();
    }
    var savedOpts = world.customMatchOptions || null;
    if (savedOpts) {
      return startCustomMatch(savedOpts);
    }

    var keepDifficulty = normalizeDifficulty(world.aiDifficulty);
    var keepMode = normalizeMode(world.mode);
    var keepAiLevelsById = {};
    if (Array.isArray(world.players)) {
      for (var li = 0; li < world.players.length; li++) {
        var lp = world.players[li];
        if (lp && lp.id && lp.aiLevel) {
          keepAiLevelsById[lp.id] = normalizeDifficulty(lp.aiLevel);
        }
      }
    }
    if (FAS.MatchRules && typeof FAS.MatchRules.resetMatch === 'function') {
      FAS.MatchRules.resetMatch(world);
      world.time = 0;
      world.aiDifficulty = keepDifficulty;
      world.mode = keepMode;
      world.controlledPlayerId = 'blue_3';
      world.controlledPlayerIdP2 = 'red_3';
      ensureP1ControlTarget(world);
      ensureP2ControlTarget(world);
      world.frameEvents = [];
      world.stats = createEmptyStats();
      world._a1DoubleTapTimerP1 = 0;
      world._a1DoubleTapTimerP2 = 0;
      resetAllPlayerSkillsAndGround(world);
    } else {
      init(world.seed);
      world.aiDifficulty = keepDifficulty;
      world.mode = keepMode;
      world._a1DoubleTapTimerP1 = 0;
      world._a1DoubleTapTimerP2 = 0;
    }
    if (Array.isArray(world.players)) {
      for (var ri = 0; ri < world.players.length; ri++) {
        var rp = world.players[ri];
        if (rp && rp.id && keepAiLevelsById[rp.id]) {
          rp.aiLevel = keepAiLevelsById[rp.id];
        }
      }
    }
    if (FAS.VFXRenderer && typeof FAS.VFXRenderer.clear === 'function') {
      FAS.VFXRenderer.clear();
    }
    return world;
  }

  function setDifficulty(level) {
    var next = normalizeDifficulty(level);
    if (world) {
      world.aiDifficulty = next;
    }
    return next;
  }

  function setMode(mode) {
    var next = normalizeMode(mode);
    if (world) {
      world.mode = next;
      ensureP2ControlTarget(world);
    }
    return next;
  }

  function toggleMode() {
    var current = world ? normalizeMode(world.mode) : '1P_VS_AI';
    var next = current === '2P_VS_2P' ? '1P_VS_AI' : '2P_VS_2P';
    return setMode(next);
  }

  function pickActiveCommand(commands) {
    if (!commands) return null;
    if (Array.isArray(commands)) {
      if (commands.length === 0) return null;
      return commands[commands.length - 1];
    }
    return commands;
  }

  function toCommandArray(commands) {
    if (!commands) return [];
    if (Array.isArray(commands)) return commands.slice();
    return [commands];
  }

  function stepFreeRoam(dt, cmd) {
    var config = FAS.Config || {};
    var roam = config.FREEROAM || {
      moveSpeed: 580,
      sprintSpeed: 950,
      accelRate: 12,
      decelRate: 10
    };

    var fp = world.focusPoint;
    var pitch = world.pitch;

    var moveX = 0;
    var moveY = 0;
    var sprint = false;

    if (cmd) {
      moveX = typeof cmd.moveX === 'number' && Number.isFinite(cmd.moveX) ? cmd.moveX : 0;
      moveY = typeof cmd.moveY === 'number' && Number.isFinite(cmd.moveY) ? cmd.moveY : 0;
      sprint = Boolean(cmd.action2Pressed || cmd.sprint);
    }

    var magSq = moveX * moveX + moveY * moveY;
    if (magSq > 1) {
      var invMag = 1 / Math.sqrt(magSq);
      moveX *= invMag;
      moveY *= invMag;
    }

    var targetSpeed = sprint ? roam.sprintSpeed : roam.moveSpeed;
    var targetVx = moveX * targetSpeed;
    var targetVy = moveY * targetSpeed;

    var hasInput = magSq > 0.0001;
    var blendRate = hasInput ? roam.accelRate : roam.decelRate;
    var factor = 1 - Math.exp(-blendRate * dt);

    fp.vx += (targetVx - fp.vx) * factor;
    fp.vy += (targetVy - fp.vy) * factor;

    if (!hasInput && Math.abs(fp.vx) < 0.5) fp.vx = 0;
    if (!hasInput && Math.abs(fp.vy) < 0.5) fp.vy = 0;

    fp.x += fp.vx * dt;
    fp.y += fp.vy * dt;

    var minX = -pitch.margin;
    var maxX = pitch.width + pitch.margin;
    var minY = -pitch.margin;
    var maxY = pitch.height + pitch.margin;

    if (fp.x < minX) {
      fp.x = minX;
      fp.vx = 0;
    } else if (fp.x > maxX) {
      fp.x = maxX;
      fp.vx = 0;
    }

    if (fp.y < minY) {
      fp.y = minY;
      fp.vy = 0;
    } else if (fp.y > maxY) {
      fp.y = maxY;
      fp.vy = 0;
    }
  }

  function updateFocusPoint(controlled, dt) {
    if (!world.focusPoint) return;

    var ball = world.ball;
    var hud = world.hudState;
    var controlledP2 = world.mode === '2P_VS_2P' ? findPlayerById(world.players, world.controlledPlayerIdP2) : null;
    var baseX;
    var baseY;
    var baseVx;
    var baseVy;

    if (controlled && controlledP2 && ball) {
      baseX = controlled.x * 0.32 + controlledP2.x * 0.32 + ball.x * 0.36;
      baseY = controlled.y * 0.32 + controlledP2.y * 0.32 + ball.y * 0.36;
      baseVx = (controlled.vx || 0) * 0.32 + (controlledP2.vx || 0) * 0.32 + (ball.vx || 0) * 0.36;
      baseVy = (controlled.vy || 0) * 0.32 + (controlledP2.vy || 0) * 0.32 + (ball.vy || 0) * 0.36;
    } else if (controlled && ball) {
      baseX = controlled.x * 0.65 + ball.x * 0.35;
      baseY = controlled.y * 0.65 + ball.y * 0.35;
      baseVx = (controlled.vx || 0) * 0.65 + (ball.vx || 0) * 0.35;
      baseVy = (controlled.vy || 0) * 0.65 + (ball.vy || 0) * 0.35;
    } else if (controlled) {
      baseX = controlled.x;
      baseY = controlled.y;
      baseVx = controlled.vx || 0;
      baseVy = controlled.vy || 0;
    } else if (ball) {
      baseX = ball.x;
      baseY = ball.y;
      baseVx = ball.vx || 0;
      baseVy = ball.vy || 0;
    } else {
      return;
    }

    // Slight forward look-ahead toward aim direction while charging a shot
    var targetLeadX = 0;
    var targetLeadY = 0;
    if (hud && hud.isCharging && typeof hud.aimAngle === 'number') {
      var leadDist = 48 + (hud.chargeRatio || 0) * 96;
      targetLeadX = Math.cos(hud.aimAngle) * leadDist;
      targetLeadY = Math.sin(hud.aimAngle) * leadDist;
    }

    if (typeof world._chargeLeadX !== 'number') world._chargeLeadX = 0;
    if (typeof world._chargeLeadY !== 'number') world._chargeLeadY = 0;
    var leadBlend = 1 - Math.exp(-8.5 * dt);
    world._chargeLeadX += (targetLeadX - world._chargeLeadX) * leadBlend;
    world._chargeLeadY += (targetLeadY - world._chargeLeadY) * leadBlend;

    world.focusPoint.x = baseX + world._chargeLeadX;
    world.focusPoint.y = baseY + world._chargeLeadY;
    world.focusPoint.vx = baseVx;
    world.focusPoint.vy = baseVy;
  }

  function recordBallLastTouch(ball, players) {
    if (!ball || !ball.ownerId) return;
    var owner = findPlayerById(players, ball.ownerId);
    if (owner) {
      ball.lastTouchPlayerId = owner.id;
      ball.lastTouchTeam = owner.team;
    }
  }

  function stepMatchPitch(dt, commands) {
    var players = Array.isArray(world.players) ? world.players : [];
    var ball = world.ball;
    var pitch = world.pitch;

    if (players.length === 0) {
      stepFreeRoam(dt, pickActiveCommand(commands));
      if (FAS.Physics && typeof FAS.Physics.stepBall === 'function' && ball) {
        var emptyEvents = FAS.Physics.stepBall(ball, pitch, dt) || [];
        if (FAS.MatchRules && typeof FAS.MatchRules.step === 'function') {
          FAS.MatchRules.step(world, emptyEvents, dt);
        }
      }
      return;
    }

    // 1. 合并人类指令与 AI 指令（标记来源以便自动换人同帧精准路由）
    var humanCommands = toCommandArray(commands);
    var taggedHuman = [];
    for (var hi = 0; hi < humanCommands.length; hi++) {
      var hc = humanCommands[hi];
      if (!hc) continue;
      taggedHuman.push(Object.assign({}, hc, { _isHuman: true }));
    }
    var aiCommands = (FAS.AI && typeof FAS.AI.generateCommands === 'function')
      ? toCommandArray(FAS.AI.generateCommands(world, dt))
      : [];
    var taggedAI = [];
    for (var ai = 0; ai < aiCommands.length; ai++) {
      var ac = aiCommands[ai];
      if (!ac) continue;
      taggedAI.push(Object.assign({}, ac, { _isAI: true }));
    }
    var allCommands = taggedHuman.concat(taggedAI);

    // 2. 驱动球员仿真
    var controlled = null;
    if (FAS.PlayerSim && typeof FAS.PlayerSim.step === 'function') {
      controlled = FAS.PlayerSim.step(world, allCommands, dt);
    } else {
      controlled = findPlayerById(players, world.controlledPlayerId) || players[0];
    }

    // 记录持球者最后触球信息
    recordBallLastTouch(ball, players);

    // 3. 球员碰撞与 2.5D 足球物理步进
    if (FAS.Physics && typeof FAS.Physics.resolvePlayerCollisions === 'function') {
      FAS.Physics.resolvePlayerCollisions(players, pitch);
    }

    var physicsEvents = [];
    if (FAS.Physics && typeof FAS.Physics.stepBall === 'function' && ball) {
      var res = FAS.Physics.stepBall(ball, pitch, dt);
      if (Array.isArray(res)) {
        physicsEvents = res;
      } else if (res) {
        physicsEvents = [res];
      }
    }

    // 将物理碰撞事件（立柱/球网/落地反弹）转发到统一事件总线
    if (ball && physicsEvents.length > 0) {
      var bSpeed = Math.hypot(ball.vx || 0, ball.vy || 0, ball.vz || 0);
      for (var pe = 0; pe < physicsEvents.length; pe++) {
        var pev = physicsEvents[pe];
        if (!pev || !pev.type) continue;
        if (pev.type === 'post' || pev.type === 'net' || pev.type === 'bounce') {
          var evtPower = typeof pev.power === 'number' && Number.isFinite(pev.power)
            ? clamp(pev.power, 0, 1)
            : clamp((typeof pev.speed === 'number' ? pev.speed : bSpeed) / 800, 0.1, 1);
          pushEvent({
            type: pev.type,
            x: typeof pev.x === 'number' ? pev.x : ball.x,
            y: typeof pev.y === 'number' ? pev.y : ball.y,
            z: typeof pev.z === 'number' ? pev.z : (ball.z || 0),
            power: evtPower,
            team: ball.lastTouchTeam || null,
            playerId: ball.lastTouchPlayerId || ball.lastKickerId || null
          });
        }
      }
    }

    if (FAS.PlayerSim && typeof FAS.PlayerSim.syncDribble === 'function') {
      FAS.PlayerSim.syncDribble(world, dt);
    }

    // 同步盘带后再次确认最后触球人（覆盖抢断/停球瞬间）
    recordBallLastTouch(ball, players);

    // 带球直接冲进门必判进球检测（防止 syncDribble 越过门线绕过 Physics.stepBall 进球事件）
    if (ball && pitch && world.phase === 'PLAYING') {
      var hasGoalEvt = false;
      for (var ge = 0; ge < physicsEvents.length; ge++) {
        if (physicsEvents[ge] && physicsEvents[ge].type === 'goal') {
          hasGoalEvt = true;
          break;
        }
      }
      if (!hasGoalEvt) {
        var goalWidth = pitch.goalWidth || 260;
        var goalHeight = pitch.goalHeight || 95;
        var goalTop = pitch.height * 0.5 - goalWidth * 0.5;
        var goalBottom = pitch.height * 0.5 + goalWidth * 0.5;
        var ballR = typeof ball.radius === 'number' && Number.isFinite(ball.radius) ? ball.radius : 11.5;
        var inGoalY = ball.y >= goalTop && ball.y <= goalBottom;
        var inGoalZ = (ball.z || 0) < goalHeight;
        if (inGoalY && inGoalZ && (ball.x < -ballR || ball.x > pitch.width + ballR)) {
          ball.ownerId = null;
          physicsEvents.push({
            type: 'goal',
            side: ball.x < 0 ? 'left' : 'right',
            x: ball.x,
            y: ball.y,
            z: ball.z || 0
          });
        }
      }
    }

    // 4. 比赛规则状态机（开球/进球/出界/角球/门球/加时/终场）
    if (FAS.MatchRules && typeof FAS.MatchRules.step === 'function') {
      FAS.MatchRules.step(world, physicsEvents, dt);
    }

    // 5. 铁律兜底：全员每帧强制 z = 0
    for (var zi = 0; zi < players.length; zi++) {
      if (players[zi]) {
        players[zi].z = 0;
      }
    }

    // 6. 更新相机焦点
    var activeControlled = findPlayerById(players, world.controlledPlayerId) || controlled;
    updateFocusPoint(activeControlled, dt);
  }

  function step(dt, commands) {
    if (!world) {
      init();
    }

    // 每帧仿真开始清空事件总线，确保统计结构存在
    world.frameEvents = [];
    if (!world.stats) {
      world.stats = createEmptyStats();
    }

    var config = FAS.Config || {};
    var fixedDt = (config.SIM && config.SIM.fixedDt) || 1 / 60;
    var stepDt = typeof dt === 'number' && Number.isFinite(dt) && dt > 0 ? dt : fixedDt;
    stepDt = clamp(stepDt, 0, 0.1);

    world.time = (typeof world.time === 'number' && Number.isFinite(world.time) ? world.time : 0) + stepDt;

    if (world.phase === 'FREEROAM_TEST') {
      stepFreeRoam(stepDt, pickActiveCommand(commands));
    } else {
      stepMatchPitch(stepDt, commands);
    }

    world.tick += 1;
    return world;
  }

  function getWorld() {
    return world;
  }

  function getRng() {
    return rng;
  }

  FAS.Engine = {
    init: init,
    step: step,
    getWorld: getWorld,
    getRng: getRng,
    restartMatch: restartMatch,
    startCustomMatch: startCustomMatch,
    setDifficulty: setDifficulty,
    setMode: setMode,
    toggleMode: toggleMode,
    pushEvent: pushEvent
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
