(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  /**
   * 4v4 Smart AI Module (Teammates, Opponents & Goalkeepers)
   * Pure simulation module (ZERO DOM / Canvas / window view references).
   * Outputs standardized InputCommand objects so AI obeys the exact same
   * PlayerSim rules, speeds, ranges & skill cooldowns as human players.
   */

  var ROOKIE_PROFILE = {
    name: 'rookie',
    reactionInterval: 0.36,
    moveSpeedScale: 0.72,
    aimNoiseRad: 0.28,
    tackleProb: 0.16,
    tackleCheckInterval: 0.62,
    skillProb: 0.12,
    skillCheckInterval: 1.6,
    throughPassProb: 0.10,
    passCheckInterval: 0.95,
    supportAggression: 0.32,
    helpDefendRadius: 0,
    gkDiveRange: 290,
    gkInterceptReach: 145,
    gkSpeedScale: 0.82,
    gkHoldTime: 0.72,
    shootRange: 540,
    passVisionRange: 490
  };

  var AMATEUR_PROFILE = {
    name: 'amateur',
    reactionInterval: 0.18,
    moveSpeedScale: 0.86,
    aimNoiseRad: 0.14,
    tackleProb: 0.40,
    tackleCheckInterval: 0.36,
    skillProb: 0.35,
    skillCheckInterval: 0.95,
    throughPassProb: 0.36,
    passCheckInterval: 0.62,
    supportAggression: 0.65,
    helpDefendRadius: 190,
    gkDiveRange: 360,
    gkInterceptReach: 195,
    gkSpeedScale: 0.94,
    gkHoldTime: 0.64,
    shootRange: 640,
    passVisionRange: 610
  };

  var PRO_PROFILE = {
    name: 'pro',
    reactionInterval: 0.09,
    moveSpeedScale: 0.95,
    aimNoiseRad: 0.06,
    tackleProb: 0.64,
    tackleCheckInterval: 0.22,
    skillProb: 0.65,
    skillCheckInterval: 0.52,
    throughPassProb: 0.65,
    passCheckInterval: 0.40,
    supportAggression: 0.88,
    helpDefendRadius: 290,
    gkDiveRange: 440,
    gkInterceptReach: 245,
    gkSpeedScale: 1.02,
    gkHoldTime: 0.58,
    shootRange: 710,
    passVisionRange: 710
  };

  var MASTER_PROFILE = {
    name: 'master',
    reactionInterval: 0.03,
    moveSpeedScale: 1.02,
    aimNoiseRad: 0.02,
    tackleProb: 0.84,
    tackleCheckInterval: 0.14,
    skillProb: 0.86,
    skillCheckInterval: 0.30,
    throughPassProb: 0.85,
    passCheckInterval: 0.26,
    supportAggression: 1.0,
    helpDefendRadius: 380,
    gkDiveRange: 520,
    gkInterceptReach: 290,
    gkSpeedScale: 1.08,
    gkHoldTime: 0.52,
    shootRange: 770,
    passVisionRange: 790
  };

  var DIFFICULTY_PROFILES = {
    rookie: ROOKIE_PROFILE,
    amateur: AMATEUR_PROFILE,
    pro: PRO_PROFILE,
    master: MASTER_PROFILE,
    // Legacy aliases
    easy: ROOKIE_PROFILE,
    normal: AMATEUR_PROFILE,
    hard: PRO_PROFILE,
    legend: MASTER_PROFILE
  };

  // 14 位全明星专属技能战术分类
  var SHOOTER_STARS = {
    messi: true,
    ronaldo: true,
    haaland: true,
    kane: true,
    yamal: true,
    exam_king: true
  };

  var ESCAPE_DRIBBLE_STARS = {
    mbappe: true,
    neymar: true,
    vinicius: true,
    naiwa: true,
    big_fat_fish: true,
    stinky_penguin: true,
    hajimi_cat: true
  };

  var INTERCEPT_STARS = {
    bellingham: true,
    hajimi_cat: true
  };

  var SHOOTER_SKILL_MIN_DIST = 320;
  var SHOOTER_SKILL_MAX_DIST = 780;
  var ESCAPE_PRESS_RADIUS = 110;
  var INTERCEPT_RANGE = 120;

  var FROZEN_PHASES = {
    KICKOFF: true,
    SET_PIECE: true,
    GOAL_CELEBRATION: true,
    FULLTIME: true
  };

  var _aiMemory = Object.create(null);

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function normalizeAngle(angle) {
    while (angle > Math.PI) angle -= Math.PI * 2;
    while (angle < -Math.PI) angle += Math.PI * 2;
    return angle;
  }

  function normalizeDifficultyKey(raw) {
    if (typeof raw !== 'string') return '';
    var key = raw.trim().toLowerCase();
    if (key === 'rookie' || key === 'easy') return 'rookie';
    if (key === 'amateur' || key === 'normal') return 'amateur';
    if (key === 'pro' || key === 'hard') return 'pro';
    if (key === 'master' || key === 'legend') return 'master';
    return '';
  }

  function getPlayerDifficultyProfile(world, player) {
    var playerKey = player ? normalizeDifficultyKey(player.aiLevel) : '';
    if (playerKey && DIFFICULTY_PROFILES[playerKey]) {
      return DIFFICULTY_PROFILES[playerKey];
    }
    var worldKey = world ? normalizeDifficultyKey(world.aiDifficulty) : '';
    if (worldKey && DIFFICULTY_PROFILES[worldKey]) {
      return DIFFICULTY_PROFILES[worldKey];
    }
    return DIFFICULTY_PROFILES.amateur;
  }

  function getDifficultyProfile(world) {
    return getPlayerDifficultyProfile(world, null);
  }

  function getDeterministicRandom(world, salt) {
    if (FAS.Engine && typeof FAS.Engine.getRng === 'function') {
      var rng = FAS.Engine.getRng();
      if (rng && typeof rng.next === 'function') {
        return rng.next();
      }
    }
    var tick = (world && world.tick) || 0;
    var seed = ((tick + 1) * 2654435761 + (salt || 0) * 374761393) >>> 0;
    seed ^= seed >>> 13;
    seed = Math.imul(seed, 1274126177) >>> 0;
    seed ^= seed >>> 16;
    return (seed >>> 0) / 4294967296;
  }

  function hashId(id) {
    var str = String(id || '');
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function getPlayerMemory(playerId) {
    var mem = _aiMemory[playerId];
    if (!mem) {
      mem = {
        action1Mode: 'none', // 'none' | 'tap_pass' | 'charge_shot'
        action1Timer: 0,
        action1TargetHold: 0,
        lockedAimAngle: 0,
        gkHoldTimer: 0,
        tackleDecisionCd: 0,
        skillDecisionCd: 0,
        passDecisionCd: 0,
        reactionTimer: 0,
        diveTimer: 0,
        cachedTargetX: null,
        cachedTargetY: null
      };
      _aiMemory[playerId] = mem;
    }
    return mem;
  }

  function reset() {
    _aiMemory = Object.create(null);
  }

  function isHumanControlled(world, player) {
    if (!world || !player) return false;
    if (world.controlledPlayerId && player.id === world.controlledPlayerId) return true;
    if (world.mode === '2P_VS_2P' && world.controlledPlayerIdP2 && player.id === world.controlledPlayerIdP2) {
      return true;
    }
    if (world.p2ControlledPlayerId && player.id === world.p2ControlledPlayerId) return true;
    if (Array.isArray(world.humanPlayerIds) && world.humanPlayerIds.indexOf(player.id) !== -1) {
      return true;
    }
    return false;
  }

  function findPlayerById(players, id) {
    if (!Array.isArray(players) || !id) return null;
    for (var i = 0; i < players.length; i++) {
      if (players[i] && players[i].id === id) return players[i];
    }
    return null;
  }

  function findTeamGoalkeeper(players, team) {
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (p && p.team === team && p.role === 'GK') return p;
    }
    return null;
  }

  function makeIdleCommand(world, player) {
    var facing = typeof player.facing === 'number' ? player.facing : (player.team === 'red' ? Math.PI : 0);
    return {
      tick: (world && world.tick) || 0,
      slot: player.team === 'red' ? 1 : 0,
      playerId: player.id,
      moveX: 0,
      moveY: 0,
      aimX: Math.cos(facing),
      aimY: Math.sin(facing),
      action1Held: false,
      action1Pressed: false,
      action1Released: false,
      action2Pressed: false
    };
  }

  function computeMoveVector(player, targetX, targetY, speedScale, arriveRadius) {
    var dx = targetX - player.x;
    var dy = targetY - player.y;
    var dist = Math.hypot(dx, dy);
    var stopDist = typeof arriveRadius === 'number' ? arriveRadius : 14;

    if (dist <= stopDist) {
      return { x: 0, y: 0, dist: dist };
    }

    var scale = clamp(speedScale, 0, 1.15);
    if (dist < stopDist * 3) {
      scale *= clamp((dist - stopDist) / (stopDist * 2), 0.25, 1);
    }

    return {
      x: (dx / dist) * scale,
      y: (dy / dist) * scale,
      dist: dist
    };
  }

  function findNearestOutfieldChaser(world, players, team, ball, excludeHuman) {
    var best = null;
    var bestDist = Infinity;
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (!p || p.team !== team || p.role === 'GK') continue;
      if (excludeHuman && isHumanControlled(world, p)) continue;
      var d = Math.hypot(ball.x - p.x, ball.y - p.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return { player: best, dist: bestDist };
  }

  function countNearbyOpponents(players, x, y, team, radius) {
    var count = 0;
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (!p || p.team === team) continue;
      if (Math.hypot(p.x - x, p.y - y) < radius) count += 1;
    }
    return count;
  }

  function findNearestOpponent(players, x, y, team, maxRadius) {
    var best = null;
    var bestDist = typeof maxRadius === 'number' ? maxRadius : Infinity;
    for (var i = 0; i < players.length; i++) {
      var opp = players[i];
      if (!opp || opp.team === team) continue;
      var d = Math.hypot(opp.x - x, opp.y - y);
      if (d <= bestDist) {
        bestDist = d;
        best = opp;
      }
    }
    return { opponent: best, dist: bestDist };
  }

  function isBlockedAhead(players, carrier, dirAngle, checkDist) {
    for (var i = 0; i < players.length; i++) {
      var opp = players[i];
      if (!opp || opp.team === carrier.team) continue;
      var dx = opp.x - carrier.x;
      var dy = opp.y - carrier.y;
      var d = Math.hypot(dx, dy);
      if (d > checkDist || d < 1) continue;
      var diff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - dirAngle));
      if (diff < 0.95) {
        return opp;
      }
    }
    return null;
  }

  /**
   * Check whether a corridor from (x1, y1) to (x2, y2) is free of outfield defenders.
   * Used for shooting lanes (star shooter skills) and decisive through-ball passing lanes.
   */
  function isCorridorClear(players, team, x1, y1, x2, y2, halfWidth, ignoreGk) {
    var segX = x2 - x1;
    var segY = y2 - y1;
    var segLenSq = segX * segX + segY * segY;
    if (segLenSq < 1) return true;
    var segLen = Math.sqrt(segLenSq);

    for (var i = 0; i < players.length; i++) {
      var opp = players[i];
      if (!opp || opp.team === team) continue;
      if (ignoreGk && opp.role === 'GK') continue;

      var relX = opp.x - x1;
      var relY = opp.y - y1;
      var proj = (relX * segX + relY * segY) / segLen;
      // Ignore defenders behind the kicker or right on the goal line
      if (proj < 16 || proj > segLen - 38) continue;

      var perpDist = Math.abs(relX * segY - relY * segX) / segLen;
      if (perpDist < halfWidth) {
        return false;
      }
    }
    return true;
  }

  function getNormalizedStarId(player) {
    if (!player) return '';
    if (typeof player.starId === 'string' && player.starId.trim()) {
      return player.starId.trim().toLowerCase();
    }
    if (player.starSkill && typeof player.starSkill.starId === 'string') {
      return player.starSkill.starId.trim().toLowerCase();
    }
    return '';
  }

  function getPlayerSkillObject(player) {
    if (!player) return null;
    if (player.starSkill && typeof player.starSkill === 'object') return player.starSkill;
    if (player.skills && player.skills.skill2 && typeof player.skills.skill2 === 'object') return player.skills.skill2;
    return null;
  }

  function hasGenericSprintSkill(player) {
    var sk = getPlayerSkillObject(player);
    if (!sk) return false;
    var sid = (typeof sk.id === 'string' && sk.id) ||
      (typeof sk.skillId === 'string' && sk.skillId) ||
      (typeof sk.starId === 'string' && sk.starId) ||
      '';
    return sid.trim().toLowerCase() === 'generic_sprint';
  }

  function isStarSkillReady(player) {
    var sk = getPlayerSkillObject(player);
    if (!sk) return false;
    if (typeof sk.trigger !== 'function' && typeof sk.execute !== 'function' && typeof sk.onTrigger !== 'function') {
      return false;
    }
    if ((player._stunTimer || 0) > 0) return false;
    if ((player._tackleTimer || 0) > 0) return false;
    if ((player._starSkillCooldown || 0) > 0.001) return false;
    if ((player._skill2Cooldown || 0) > 0.001) return false;
    if (player._starSkillActive) return false;
    return true;
  }

  /**
   * Evaluate whether an AI all-star or generic_sprint player should trigger Key 2 (action2Pressed) on-ball.
   * - Generic sprint (generic_sprint): counter-attack dribbling with open space ahead.
   * - Shooter stars (messi, ronaldo, haaland, kane, yamal, exam_king):
   *   320 ~ 780u from opponent goal with relatively open shooting lane.
   * - Escape/Dribble/Shield stars (mbappe, neymar, vinicius, naiwa, big_fat_fish, stinky_penguin, hajimi_cat):
   *   Opponent pressing or slide-tackling within 110u.
   */
  function tryTriggerCarrierStarSkill(world, player, mem, players, pitch, diff, distToGoal, oppGoalX, midY, goalWidth, attackDir) {
    if (!isStarSkillReady(player) || mem.skillDecisionCd > 0) {
      return null;
    }

    // 0. 普通球员冲刺技能（generic_sprint）：持球反击且前方空旷时自动触发
    if (hasGenericSprintSkill(player)) {
      if (distToGoal > 360) {
        var sprintAngle = Math.atan2(midY - player.y, oppGoalX - player.x);
        var probeX = player.x + Math.cos(sprintAngle) * 260;
        var probeY = player.y + Math.sin(sprintAngle) * 260;
        var blockedAhead = isBlockedAhead(players, player, sprintAngle, 210);
        var laneClear = !blockedAhead && isCorridorClear(players, player.team, player.x, player.y, probeX, probeY, 64, true);
        if (laneClear) {
          mem.skillDecisionCd = diff.skillCheckInterval;
          var sprintRoll = getDeterministicRandom(world, hashId(player.id) + 157);
          if (sprintRoll < diff.skillProb) {
            return {
              aimAngle: sprintAngle,
              moveX: Math.cos(sprintAngle) * diff.moveSpeedScale,
              moveY: Math.sin(sprintAngle) * diff.moveSpeedScale
            };
          }
        }
      }
      return null;
    }

    var starId = getNormalizedStarId(player);
    var oppTeam = player.team === 'blue' ? 'red' : 'blue';

    // 1. 射门型球星：持球推进至距对方球门 320 ~ 780 单位且射门线路相对开阔
    if (SHOOTER_STARS[starId]) {
      var inShotY = Math.abs(player.y - midY) < 470;
      if (distToGoal >= SHOOTER_SKILL_MIN_DIST && distToGoal <= SHOOTER_SKILL_MAX_DIST && inShotY) {
        var oppGk = findTeamGoalkeeper(players, oppTeam);
        var cornerSign = oppGk && oppGk.y > midY ? -1 : 1;
        if (!oppGk) {
          cornerSign = player.y > midY ? -1 : 1;
        }
        var targetGoalY = midY + cornerSign * (goalWidth * 0.34);
        var laneOpen = isCorridorClear(players, player.team, player.x, player.y, oppGoalX, targetGoalY, 44, true);

        if (laneOpen) {
          mem.skillDecisionCd = diff.skillCheckInterval;
          var shootRoll = getDeterministicRandom(world, hashId(player.id) + 131);
          if (shootRoll < diff.skillProb) {
            var aimNoise = (getDeterministicRandom(world, hashId(player.id) + 149) - 0.5) * diff.aimNoiseRad;
            var shotAngle = Math.atan2(targetGoalY - player.y, oppGoalX - player.x) + aimNoise;
            return {
              aimAngle: shotAngle,
              moveX: Math.cos(shotAngle) * diff.moveSpeedScale,
              moveY: Math.sin(shotAngle) * diff.moveSpeedScale
            };
          }
        }
      }
      return null;
    }

    // 2. 过人 / 护球 / 脱身型球星：持球且身边 110 单位内有对手贴身逼抢或滑铲
    var isEscapeStar = Boolean(ESCAPE_DRIBBLE_STARS[starId]);
    var isUnknownOutfieldStar = !INTERCEPT_STARS[starId] && !SHOOTER_STARS[starId];
    if (isEscapeStar || isUnknownOutfieldStar) {
      var nearestThreat = findNearestOpponent(players, player.x, player.y, player.team, ESCAPE_PRESS_RADIUS);
      if (nearestThreat.opponent) {
        var threat = nearestThreat.opponent;
        var isTacklingUs = (threat._tackleTimer || 0) > 0;
        mem.skillDecisionCd = diff.skillCheckInterval;

        // 对手正在滑铲时稍微提高反应把握，仍受难度概率严格约束
        var effectiveProb = isTacklingUs ? Math.min(0.95, diff.skillProb * 1.15) : diff.skillProb;
        var escapeRoll = getDeterministicRandom(world, hashId(player.id) + 163);
        if (escapeRoll < effectiveProb) {
          // 朝向球门同时向远离逼抢者的侧翼微偏摆脱
          var toGoalAngle = Math.atan2(midY - player.y, oppGoalX - player.x);
          var dodgeSign = threat.y >= player.y ? -1 : 1;
          var escapeAngle = normalizeAngle(toGoalAngle + dodgeSign * 0.42);
          return {
            aimAngle: escapeAngle,
            moveX: Math.cos(escapeAngle) * diff.moveSpeedScale,
            moveY: Math.sin(escapeAngle) * diff.moveSpeedScale
          };
        }
      }
    }

    return null;
  }

  /**
   * Evaluate whether an off-ball AI defender (bellingham, hajimi_cat, or generic_sprint) should trigger Key 2.
   */
  function tryTriggerDefendStarSkill(world, player, mem, ballOwner, diff, isChasingCarrier) {
    if (!ballOwner || ballOwner.team === player.team) return null;
    if (!isStarSkillReady(player) || mem.skillDecisionCd > 0) return null;

    var distCarrier = Math.hypot(ballOwner.x - player.x, ballOwner.y - player.y);

    // 普通球员冲刺技能（generic_sprint）：高速追防持球人时自动触发
    if (hasGenericSprintSkill(player)) {
      if (!isChasingCarrier) return null;
      if (distCarrier < 130 || distCarrier > 560) return null;
      mem.skillDecisionCd = diff.skillCheckInterval;
      var chaseRoll = getDeterministicRandom(world, hashId(player.id) + 199);
      if (chaseRoll < diff.skillProb) {
        var chaseAngle = Math.atan2(ballOwner.y - player.y, ballOwner.x - player.x);
        return {
          aimAngle: chaseAngle,
          moveX: Math.cos(chaseAngle) * diff.moveSpeedScale,
          moveY: Math.sin(chaseAngle) * diff.moveSpeedScale
        };
      }
      return null;
    }

    if ((ballOwner._stealProtectTimer || 0) > 0) return null;

    var starId = getNormalizedStarId(player);
    if (!INTERCEPT_STARS[starId]) return null;
    if (distCarrier > INTERCEPT_RANGE) return null;

    mem.skillDecisionCd = diff.skillCheckInterval;
    var interceptRoll = getDeterministicRandom(world, hashId(player.id) + 191);
    if (interceptRoll < diff.skillProb) {
      var interceptAngle = Math.atan2(ballOwner.y - player.y, ballOwner.x - player.x);
      return {
        aimAngle: interceptAngle,
        moveX: Math.cos(interceptAngle) * diff.moveSpeedScale,
        moveY: Math.sin(interceptAngle) * diff.moveSpeedScale
      };
    }

    return null;
  }

  function findOpenTeammate(players, passer, attackDir, maxRange, preferForward, checkLane) {
    var best = null;
    var bestScore = -Infinity;

    for (var i = 0; i < players.length; i++) {
      var mate = players[i];
      if (!mate || mate.id === passer.id || mate.team !== passer.team) continue;

      var dx = mate.x - passer.x;
      var dy = mate.y - passer.y;
      var dist = Math.hypot(dx, dy);
      if (dist < 110 || dist > maxRange) continue;

      var forwardGain = dx * attackDir;
      if (preferForward && forwardGain < -80) continue;

      if (checkLane && !isCorridorClear(players, passer.team, passer.x, passer.y, mate.x, mate.y, 38, false)) {
        continue;
      }

      var oppPressure = countNearbyOpponents(players, mate.x, mate.y, passer.team, 145);
      var roleBonus = mate.role === 'GK' ? -1.2 : (mate.role === 'FW' ? 0.38 : 0.24);
      var distScore = 1 - Math.abs(dist - 310) / maxRange;
      var forwardScore = clamp(forwardGain / 320, -0.5, 1.25);
      var spaceScore = -oppPressure * 0.85;

      var score = forwardScore * 1.2 + distScore * 0.6 + spaceScore + roleBonus;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  /**
   * Look for a counter-attack through-ball target ahead with clear space & passing lane.
   */
  function findCounterThroughTarget(players, passer, attackDir, diff) {
    var best = null;
    var bestScore = 0.65;

    for (var i = 0; i < players.length; i++) {
      var mate = players[i];
      if (!mate || mate.id === passer.id || mate.team !== passer.team || mate.role === 'GK') continue;

      var dx = mate.x - passer.x;
      var dy = mate.y - passer.y;
      var dist = Math.hypot(dx, dy);
      var forwardGain = dx * attackDir;

      if (forwardGain < 150 || dist < 170 || dist > diff.passVisionRange) continue;

      var leadX = mate.x + (mate.vx || 0) * 0.22 + attackDir * 36;
      var leadY = mate.y + (mate.vy || 0) * 0.22;
      if (!isCorridorClear(players, passer.team, passer.x, passer.y, leadX, leadY, 40, false)) {
        continue;
      }

      var oppNearMate = countNearbyOpponents(players, leadX, leadY, passer.team, 140);
      if (oppNearMate > 0) continue;

      var score = clamp(forwardGain / 360, 0.3, 1.3) + (mate.role === 'FW' ? 0.35 : 0.15);
      if (score > bestScore) {
        bestScore = score;
        best = { mate: mate, leadX: leadX, leadY: leadY };
      }
    }
    return best;
  }

  /**
   * Step AI action1 state machine (tap pass or charged power shot).
   * Returns { active, action1Held, action1Pressed, action1Released, aimAngle }
   */
  function stepAction1Machine(mem, dt, hasBall) {
    if (!hasBall || mem.action1Mode === 'none') {
      mem.action1Mode = 'none';
      mem.action1Timer = 0;
      mem.action1TargetHold = 0;
      return {
        active: false,
        action1Held: false,
        action1Pressed: false,
        action1Released: false,
        aimAngle: null
      };
    }

    var isFirstFrame = mem.action1Timer === 0;
    mem.action1Timer += dt;

    if (isFirstFrame) {
      return {
        active: true,
        action1Held: true,
        action1Pressed: true,
        action1Released: false,
        aimAngle: mem.lockedAimAngle
      };
    }

    if (mem.action1Timer >= mem.action1TargetHold) {
      var releaseAngle = mem.lockedAimAngle;
      mem.action1Mode = 'none';
      mem.action1Timer = 0;
      mem.action1TargetHold = 0;
      return {
        active: true,
        action1Held: false,
        action1Pressed: false,
        action1Released: true,
        aimAngle: releaseAngle
      };
    }

    return {
      active: true,
      action1Held: true,
      action1Pressed: false,
      action1Released: false,
      aimAngle: mem.lockedAimAngle
    };
  }

  function startTapPass(mem, angle) {
    mem.action1Mode = 'tap_pass';
    mem.action1Timer = 0;
    mem.action1TargetHold = 0.05; // Well below 0.22s tapPassMaxSec
    mem.lockedAimAngle = angle;
  }

  function startChargedShot(mem, angle, holdDuration) {
    mem.action1Mode = 'charge_shot';
    mem.action1Timer = 0;
    mem.action1TargetHold = holdDuration;
    mem.lockedAimAngle = angle;
  }

  /**
   * Pick the best outfield teammate near the midfield line (with lower opponent pressure)
   * for a GK high-arc punt that strictly lands inside own half.
   */
  function findGkPuntTarget(players, gk, isBlue, w, h) {
    var midX = w * 0.5;
    var best = null;
    var bestScore = -Infinity;

    for (var i = 0; i < players.length; i++) {
      var mate = players[i];
      if (!mate || mate.id === gk.id || mate.team !== gk.team || mate.role === 'GK') continue;

      var distToMid = Math.abs(mate.x - midX);
      var inOwnHalfOrNearMid = isBlue ? (mate.x <= midX + 180) : (mate.x >= midX - 180);
      var oppPressure = countNearbyOpponents(players, mate.x, mate.y, gk.team, 175);
      var roleBonus = mate.role === 'MF' ? 95 : (mate.role === 'DF' ? 25 : 0);

      var score = -distToMid - oppPressure * 240 + (inOwnHalfOrNearMid ? 180 : -140) + roleBonus;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  /**
   * Execute 2.5D high-arc GK punt directly to an own-half target (strictly never crossing midfield).
   */
  function executeGoalkeeperPunt(world, player, ball, players, pitch, diff) {
    var w = pitch.width || 3600;
    var h = pitch.height || 1600;
    var midX = w * 0.5;
    var midY = h * 0.5;
    var isBlue = player.team === 'blue';

    var mate = findGkPuntTarget(players, player, isBlue, w, h);
    var noiseX = (getDeterministicRandom(world, hashId(player.id) + 11) - 0.5) * diff.aimNoiseRad * 140;
    var noiseY = (getDeterministicRandom(world, hashId(player.id) + 29) - 0.5) * diff.aimNoiseRad * 180;

    var targetX;
    var targetY;
    if (mate) {
      targetX = mate.x + (mate.vx || 0) * 0.25 + noiseX;
      targetY = mate.y + (mate.vy || 0) * 0.25 + noiseY;
    } else {
      targetX = isBlue ? (midX - 180) : (midX + 180);
      targetY = midY + (player.y < midY ? -180 : 180) + noiseY;
    }

    // 中场线硬限制（铁律）：落点绝对在本方半场以内
    if (isBlue) {
      targetX = clamp(targetX, 420, midX - 60);
    } else {
      targetX = clamp(targetX, midX + 60, w - 420);
    }
    targetY = clamp(targetY, 160, h - 160);

    var physConst = (FAS.Physics && FAS.Physics.CONSTANTS) || {};
    var gravity = typeof physConst.GRAVITY === 'number' && physConst.GRAVITY > 0 ? physConst.GRAVITY : 980;
    var airDrag = typeof physConst.AIR_DRAG_EXP === 'number' && physConst.AIR_DRAG_EXP >= 0 ? physConst.AIR_DRAG_EXP : 0.52;
    var maxHorizSpeed = typeof physConst.MAX_BALL_HORIZ_SPEED === 'number' && physConst.MAX_BALL_HORIZ_SPEED > 0 ? physConst.MAX_BALL_HORIZ_SPEED : 1020;

    var puntAngle = Math.atan2(targetY - player.y, targetX - player.x);
    var launchX = player.x + Math.cos(puntAngle) * 18;
    var launchY = player.y + Math.sin(puntAngle) * 18;
    var dx = targetX - launchX;
    var dy = targetY - launchY;
    var dist = Math.hypot(dx, dy);

    // 飞行时间 0.88s ~ 1.09s，对应抛物线高点 z ≈ 95 ~ 145
    var flightTime = clamp(0.88 + dist / 4600, 0.88, 1.09);
    var dragIntegral = airDrag > 0.0001 ? (1 - Math.exp(-airDrag * flightTime)) / airDrag : flightTime;

    var vx = dx / dragIntegral;
    var vy = dy / dragIntegral;
    var horizSpeed = Math.hypot(vx, vy);
    if (horizSpeed > maxHorizSpeed) {
      var speedScale = maxHorizSpeed / horizSpeed;
      vx *= speedScale;
      vy *= speedScale;
    }
    var vz = 0.5 * gravity * flightTime;

    ball.x = launchX;
    ball.y = launchY;
    ball.z = 2;
    ball.vx = vx;
    ball.vy = vy;
    ball.vz = vz;
    ball.spin = 0;
    ball.ownerId = null;
    ball.pickupCooldown = 0.24;
    ball.lastTouchTeam = player.team;
    ball.lastTouchPlayerId = player.id;
    ball.lastKickerId = player.id;

    player.facing = puntAngle;
    player.animState = 'kick';
    player.actionTimer = 0.22;

    if (!Array.isArray(world.frameEvents)) {
      world.frameEvents = [];
    }
    world.frameEvents.push({
      type: 'gk_punt',
      x: player.x,
      y: player.y,
      z: 0,
      power: 1.0,
      team: player.team,
      playerId: player.id
    });

    return puntAngle;
  }

  /**
   * Goalkeeper AI (blue GK near x=76, red GK near x=w-76).
   * Enhanced shot prediction, diving saves, box-bounded rushing, rapid goal-line recovery,
   * and high-arc own-half GK punt distribution.
   */
  function computeGoalkeeperCommand(world, player, mem, ball, players, pitch, diff, dt) {
    var cmd = makeIdleCommand(world, player);
    var w = pitch.width || 3600;
    var h = pitch.height || 1600;
    var midY = h * 0.5;
    var goalWidth = pitch.goalWidth || 260;
    var penaltyWidth = pitch.penaltyWidth || 360;
    var penaltyHeight = pitch.penaltyHeight || 720;

    var isBlue = player.team === 'blue';
    var attackDir = isBlue ? 1 : -1;
    var ownGoalX = isBlue ? 0 : w;
    var baseGkX = isBlue ? 76 : w - 76;
    var hasBall = Boolean(ball && ball.ownerId === player.id);

    if (mem.diveTimer > 0) {
      mem.diveTimer = Math.max(0, mem.diveTimer - dt);
      if (mem.diveTimer > 0) {
        player.animState = 'dive';
      }
    }

    // 1. GK holds the ball -> stable pause (gkHoldTime) then execute high-arc own-half GK Punt
    if (hasBall) {
      mem.gkHoldTimer += dt;
      mem.action1Mode = 'none';
      mem.action1Timer = 0;
      var aimForward = isBlue ? 0 : Math.PI;

      if (mem.gkHoldTimer >= diff.gkHoldTime) {
        var puntAngle = executeGoalkeeperPunt(world, player, ball, players, pitch, diff);
        mem.gkHoldTimer = 0;
        cmd.aimX = Math.cos(puntAngle);
        cmd.aimY = Math.sin(puntAngle);
        return cmd;
      }

      cmd.aimX = Math.cos(aimForward);
      cmd.aimY = Math.sin(aimForward);
      return cmd;
    }

    mem.gkHoldTimer = 0;
    if (mem.action1Mode !== 'none') {
      stepAction1Machine(mem, dt, false);
    }

    if (!ball) return cmd;

    var ballOwner = ball.ownerId ? findPlayerById(players, ball.ownerId) : null;
    var distBallToGoal = Math.hypot(ball.x - ownGoalX, ball.y - midY);
    var ballSpeed = Math.hypot(ball.vx || 0, ball.vy || 0);
    var towardGoalVx = (ball.vx || 0) * -attackDir;
    var movingTowardGoal = !ballOwner && towardGoalVx > 60;

    // 2. Incoming shot / fast ball toward goal -> aggressive prediction, intercept & dive
    if (movingTowardGoal && distBallToGoal < diff.gkDiveRange + 120) {
      var targetLineX = isBlue
        ? Math.min(baseGkX, Math.max(24, ball.x))
        : Math.max(baseGkX, Math.min(w - 24, ball.x));
      var timeToLine = (targetLineX - ball.x) / (ball.vx || (-attackDir * 1));
      if (timeToLine >= 0 && timeToLine < 1.35) {
        var predY = ball.y + (ball.vy || 0) * timeToLine;
        var clampedPredY = clamp(predY, midY - goalWidth * 0.58, midY + goalWidth * 0.58);
        var maxOutX = Math.min(200, penaltyWidth * 0.56);
        var interceptX = clamp(
          ball.x + (ball.vx || 0) * Math.min(timeToLine, 0.22),
          isBlue ? 24 : w - maxOutX,
          isBlue ? maxOutX : w - 24
        );

        var mvDive = computeMoveVector(player, interceptX, clampedPredY, diff.gkSpeedScale, 4);
        cmd.moveX = mvDive.x;
        cmd.moveY = mvDive.y;

        var aimShot = Math.atan2(ball.y - player.y, ball.x - player.x);
        cmd.aimX = Math.cos(aimShot);
        cmd.aimY = Math.sin(aimShot);

        var reachDist = Math.hypot(interceptX - player.x, clampedPredY - player.y);
        var ballDist = Math.hypot(ball.x - player.x, ball.y - player.y);
        if (ballSpeed > 220 && timeToLine < 0.58 && reachDist < diff.gkInterceptReach) {
          if (reachDist > 16 || ballDist < 120) {
            player.animState = 'dive';
            mem.diveTimer = 0.30;
          }
          if (ballDist < Math.min(130, diff.gkInterceptReach * 0.55) && (player._tackleCooldown || 0) <= 0) {
            cmd.action1Pressed = true;
          }
        }
        return cmd;
      }
    }

    // 3. Loose ball inside penalty box -> rush out and collect (strictly bounded to box)
    var collectRadius = diff.name === 'rookie' ? 215 : (diff.name === 'amateur' ? 255 : (diff.name === 'pro' ? 295 : 330));
    var ballInBoxX = Math.abs(ball.x - ownGoalX) <= penaltyWidth - 20;
    var ballInBoxY = Math.abs(ball.y - midY) <= penaltyHeight * 0.5 - 20;
    if (!ballOwner && ballInBoxX && ballInBoxY && distBallToGoal < collectRadius && ballSpeed < 290 && (ball.z || 0) < 44) {
      var mvCollect = computeMoveVector(player, ball.x, ball.y, diff.gkSpeedScale, 6);
      cmd.moveX = mvCollect.x;
      cmd.moveY = mvCollect.y;
      var aimBall = Math.atan2(ball.y - player.y, ball.x - player.x);
      cmd.aimX = Math.cos(aimBall);
      cmd.aimY = Math.sin(aimBall);
      return cmd;
    }

    // 4. Opposing carrier penetrating penalty box -> step out to narrow angle (never over-commit outside box)
    if (ballOwner && ballOwner.team !== player.team) {
      var oppDistX = Math.abs(ballOwner.x - ownGoalX);
      var oppDistY = Math.abs(ballOwner.y - midY);
      var rushTriggerX = diff.name === 'rookie' ? 240 : (diff.name === 'amateur' ? 310 : 370);
      if (oppDistX < rushTriggerX && oppDistY < penaltyHeight * 0.48) {
        var maxRushX = Math.min(penaltyWidth - 95, 255);
        var rushRatio = diff.name === 'rookie' ? 0.32 : (diff.name === 'amateur' ? 0.44 : (diff.name === 'pro' ? 0.54 : 0.62));
        var cutX = ownGoalX + attackDir * clamp(oppDistX * rushRatio, 68, maxRushX);
        var cutY = clamp(
          midY + (ballOwner.y - midY) * 0.62,
          midY - goalWidth * 0.72,
          midY + goalWidth * 0.72
        );
        var mvCut = computeMoveVector(player, cutX, cutY, diff.gkSpeedScale, 6);
        cmd.moveX = mvCut.x;
        cmd.moveY = mvCut.y;
        var aimCarrier = Math.atan2(ballOwner.y - player.y, ballOwner.x - player.x);
        cmd.aimX = Math.cos(aimCarrier);
        cmd.aimY = Math.sin(aimCarrier);

        var distToCarrier = Math.hypot(ballOwner.x - player.x, ballOwner.y - player.y);
        if (distToCarrier < 88 && (player._tackleCooldown || 0) <= 0 && (ballOwner._stealProtectTimer || 0) <= 0) {
          var smotherRoll = getDeterministicRandom(world, hashId(player.id) + 211);
          if (smotherRoll < Math.max(0.35, diff.tackleProb)) {
            cmd.action1Pressed = true;
          }
        }
        return cmd;
      }
    }

    // 5. Arc positioning & rapid goal-line recovery when out of position
    var ballDy = ball.y - midY;
    var angleRatio = clamp(ballDy / (h * 0.45), -1, 1);
    var nearPostFactor = diff.name === 'rookie' ? 0.34 : (diff.name === 'amateur' ? 0.40 : (diff.name === 'pro' ? 0.44 : 0.47));
    var nearPostOffset = angleRatio * (goalWidth * nearPostFactor);
    var targetY = midY + nearPostOffset;

    var arcAdvance = (1 - Math.abs(angleRatio) * 0.70) * (diff.name === 'master' ? 34 : (diff.name === 'pro' ? 28 : 22));
    var urgencyAdvance = distBallToGoal < 820 ? (diff.name === 'rookie' ? 8 : 22) : 0;
    var targetX = baseGkX + attackDir * (arcAdvance + urgencyAdvance - 6);

    // Ensure GK always recovers rapidly back toward goal line if pulled out
    var recoveryScale = Math.abs(player.x - ownGoalX) > 170 ? Math.max(diff.gkSpeedScale, 1.0) : diff.gkSpeedScale;
    var mvArc = computeMoveVector(player, targetX, targetY, recoveryScale, 6);
    cmd.moveX = mvArc.x;
    cmd.moveY = mvArc.y;

    var faceBall = Math.atan2(ball.y - player.y, ball.x - player.x);
    cmd.aimX = Math.cos(faceBall);
    cmd.aimY = Math.sin(faceBall);
    return cmd;
  }

  /**
   * Outfield AI with the ball (handles star skills, charged shots, counter through-balls & dribbling).
   */
  function computeCarrierCommand(world, player, mem, ball, players, pitch, diff, dt) {
    var cmd = makeIdleCommand(world, player);
    var w = pitch.width || 3600;
    var h = pitch.height || 1600;
    var midY = h * 0.5;
    var goalWidth = pitch.goalWidth || 260;

    var isBlue = player.team === 'blue';
    var attackDir = isBlue ? 1 : -1;
    var oppGoalX = isBlue ? w : 0;
    var oppTeam = isBlue ? 'red' : 'blue';

    if (mem.skillDecisionCd > 0) {
      mem.skillDecisionCd = Math.max(0, mem.skillDecisionCd - dt);
    }
    if (mem.passDecisionCd > 0) {
      mem.passDecisionCd = Math.max(0, mem.passDecisionCd - dt);
    }

    var distToGoal = Math.hypot(oppGoalX - player.x, midY - player.y);

    // 0. 优先评估全明星专属主动技（键 2：射门型 320~780 开阔远射 / 过人脱身型 110 内贴身逼抢）
    if (mem.action1Mode === 'none') {
      var skillTrigger = tryTriggerCarrierStarSkill(
        world,
        player,
        mem,
        players,
        pitch,
        diff,
        distToGoal,
        oppGoalX,
        midY,
        goalWidth,
        attackDir
      );
      if (skillTrigger) {
        cmd.action2Pressed = true;
        cmd.moveX = skillTrigger.moveX;
        cmd.moveY = skillTrigger.moveY;
        cmd.aimX = Math.cos(skillTrigger.aimAngle);
        cmd.aimY = Math.sin(skillTrigger.aimAngle);
        return cmd;
      }
    }

    // Continue active pass/shot state machine
    if (mem.action1Mode !== 'none') {
      var act = stepAction1Machine(mem, dt, true);
      cmd.action1Held = act.action1Held;
      cmd.action1Pressed = act.action1Pressed;
      cmd.action1Released = act.action1Released;
      if (act.aimAngle !== null) {
        cmd.aimX = Math.cos(act.aimAngle);
        cmd.aimY = Math.sin(act.aimAngle);
        if (mem.action1Mode === 'charge_shot') {
          cmd.moveX = Math.cos(act.aimAngle) * 0.55;
          cmd.moveY = Math.sin(act.aimAngle) * 0.55;
        }
      }
      return cmd;
    }

    var inShotAngle = Math.abs(player.y - midY) < 480;

    // 1. Inside effective shooting zone -> charge & shoot!
    if (distToGoal < diff.shootRange && inShotAngle) {
      var oppGk = findTeamGoalkeeper(players, oppTeam);
      var cornerSign = oppGk && oppGk.y > midY ? -1 : 1;
      if (!oppGk) {
        cornerSign = player.y > midY ? -1 : 1;
      }
      var targetGoalY = midY + cornerSign * (goalWidth * 0.34);
      var aimNoise = (getDeterministicRandom(world, hashId(player.id) + 37) - 0.5) * diff.aimNoiseRad;
      var shotAngle = Math.atan2(targetGoalY - player.y, oppGoalX - player.x) + aimNoise;
      var holdSec = 0.45 + getDeterministicRandom(world, hashId(player.id) + 53) * 0.40; // 0.45..0.85s

      startChargedShot(mem, shotAngle, holdSec);
      var shotStart = stepAction1Machine(mem, dt, true);
      cmd.action1Held = shotStart.action1Held;
      cmd.action1Pressed = shotStart.action1Pressed;
      cmd.action1Released = shotStart.action1Released;
      cmd.aimX = Math.cos(shotAngle);
      cmd.aimY = Math.sin(shotAngle);
      cmd.moveX = Math.cos(shotAngle) * 0.55;
      cmd.moveY = Math.sin(shotAngle) * 0.55;
      return cmd;
    }

    // 2. 反击直塞与主动传切（标准/传奇档积极寻找前插空档队友）
    if (mem.passDecisionCd <= 0 && distToGoal > 420) {
      var throughTarget = findCounterThroughTarget(players, player, attackDir, diff);
      if (throughTarget) {
        mem.passDecisionCd = diff.passCheckInterval;
        var throughRoll = getDeterministicRandom(world, hashId(player.id) + 173);
        if (throughRoll < diff.throughPassProb) {
          var tNoise = (getDeterministicRandom(world, hashId(player.id) + 179) - 0.5) * diff.aimNoiseRad;
          var tAngle = Math.atan2(throughTarget.leadY - player.y, throughTarget.leadX - player.x) + tNoise;
          startTapPass(mem, tAngle);
          var tStart = stepAction1Machine(mem, dt, true);
          cmd.action1Held = tStart.action1Held;
          cmd.action1Pressed = tStart.action1Pressed;
          cmd.action1Released = tStart.action1Released;
          cmd.aimX = Math.cos(tAngle);
          cmd.aimY = Math.sin(tAngle);
          return cmd;
        }
      }
    }

    // 3. Advance toward opponent goal (wing/central lane with slight defender avoidance)
    var laneTargetX = oppGoalX - attackDir * 320;
    var laneTargetY = distToGoal < 1050 ? midY + clamp((player.y - midY) * 0.45, -240, 240) : player.y;
    var baseAngle = Math.atan2(laneTargetY - player.y, laneTargetX - player.x);

    // Check if blocked ahead -> look for an open teammate to short pass
    var blocker = isBlockedAhead(players, player, baseAngle, 165);
    if (blocker) {
      var openMate = findOpenTeammate(players, player, attackDir, diff.passVisionRange, true, diff.name === 'pro' || diff.name === 'master');
      if (openMate) {
        var passNoise = (getDeterministicRandom(world, hashId(player.id) + 71) - 0.5) * diff.aimNoiseRad;
        var passAngle = Math.atan2(openMate.y - player.y, openMate.x - player.x) + passNoise;
        startTapPass(mem, passAngle);
        var passStart = stepAction1Machine(mem, dt, true);
        cmd.action1Held = passStart.action1Held;
        cmd.action1Pressed = passStart.action1Pressed;
        cmd.action1Released = passStart.action1Released;
        cmd.aimX = Math.cos(passAngle);
        cmd.aimY = Math.sin(passAngle);
        return cmd;
      }

      // No pass available -> sidestep around the blocker
      var perpSign = blocker.y >= player.y ? -1 : 1;
      baseAngle = normalizeAngle(baseAngle + perpSign * 0.65);
    }

    var dirX = Math.cos(baseAngle);
    var dirY = Math.sin(baseAngle);

    // Stay within playable touchline margins
    if (player.y < 140 && dirY < 0) dirY = 0.25;
    if (player.y > h - 140 && dirY > 0) dirY = -0.25;
    var norm = Math.hypot(dirX, dirY) || 1;

    cmd.moveX = (dirX / norm) * diff.moveSpeedScale;
    cmd.moveY = (dirY / norm) * diff.moveSpeedScale;
    cmd.aimX = dirX / norm;
    cmd.aimY = dirY / norm;
    return cmd;
  }

  /**
   * Outfield AI when their own team holds the ball -> intelligent supporting runs!
   * Legend AI actively makes diagonal pocket runs into open space to stretch defenses.
   */
  function computeSupportRunCommand(world, player, mem, carrier, players, pitch, diff, dt) {
    var cmd = makeIdleCommand(world, player);
    var w = pitch.width || 3600;
    var h = pitch.height || 1600;
    var midY = h * 0.5;
    var attackDir = player.team === 'blue' ? 1 : -1;

    mem.reactionTimer -= dt;
    if (mem.reactionTimer <= 0 || mem.cachedTargetX === null) {
      mem.reactionTimer = diff.reactionInterval;

      var targetX;
      var targetY;
      var carrierUpper = carrier.y < midY;
      var aggr = diff.supportAggression;

      if (player.role === 'FW') {
        // 传奇档积极穿插拉空档：评估上下半区防守密度，直插空虚肋部
        var forwardLead = 290 + aggr * 145;
        var optY1 = clamp(carrier.y + 260, 190, h - 190);
        var optY2 = clamp(carrier.y - 260, 190, h - 190);
        targetX = carrier.x + attackDir * forwardLead;
        if (aggr >= 0.8) {
          var density1 = countNearbyOpponents(players, targetX, optY1, player.team, 220);
          var density2 = countNearbyOpponents(players, targetX, optY2, player.team, 220);
          targetY = density1 <= density2 ? optY1 : optY2;
        } else {
          targetY = carrierUpper ? optY1 : optY2;
        }
      } else if (player.role === 'MF') {
        // 三角接应点，随难度加深前插支援力度
        targetX = carrier.x + attackDir * (200 + aggr * 95);
        targetY = carrierUpper ? carrier.y - 210 : carrier.y + 210;
        if (targetY < 200) targetY = carrier.y + 240;
        if (targetY > h - 200) targetY = carrier.y - 240;
      } else {
        // DF holds balanced rear support / counter-attack cover
        targetX = carrier.x - attackDir * (260 - aggr * 45);
        targetY = midY + (carrier.y - midY) * 0.45;
      }

      targetX = clamp(targetX, 240, w - 240);
      targetY = clamp(targetY, 180, h - 180);

      // Anti-crowding: never bunch up within 200u of the carrier
      var dxC = targetX - carrier.x;
      var dyC = targetY - carrier.y;
      var distC = Math.hypot(dxC, dyC);
      if (distC < 215) {
        var pushAngle = distC > 1 ? Math.atan2(dyC, dxC) : (player.role === 'MF' ? -0.9 : 0.9);
        targetX = clamp(carrier.x + Math.cos(pushAngle) * 240, 220, w - 220);
        targetY = clamp(carrier.y + Math.sin(pushAngle) * 240, 180, h - 180);
      }

      // Keep clear of tight marking opponents & other teammates
      for (var i = 0; i < players.length; i++) {
        var other = players[i];
        if (!other || other.id === player.id || other.id === carrier.id) continue;
        var ox = targetX - other.x;
        var oy = targetY - other.y;
        var od = Math.hypot(ox, oy);
        var minGap = other.team === player.team ? 170 : (120 + aggr * 45);
        if (od > 1 && od < minGap) {
          var push = (minGap - od) * 0.65;
          targetX = clamp(targetX + (ox / od) * push, 200, w - 200);
          targetY = clamp(targetY + (oy / od) * push, 160, h - 160);
        }
      }

      mem.cachedTargetX = targetX;
      mem.cachedTargetY = targetY;
    }

    var mv = computeMoveVector(player, mem.cachedTargetX, mem.cachedTargetY, diff.moveSpeedScale, 18);
    cmd.moveX = mv.x;
    cmd.moveY = mv.y;

    var lookAngle = mv.dist > 36
      ? Math.atan2(mem.cachedTargetY - player.y, mem.cachedTargetX - player.x)
      : Math.atan2(carrier.y - player.y, carrier.x - player.x);
    cmd.aimX = Math.cos(lookAngle);
    cmd.aimY = Math.sin(lookAngle);
    return cmd;
  }

  /**
   * Outfield AI defending or contesting a loose ball.
   * Supports intercept star skills (bellingham, hajimi_cat) within 120u of opposing carrier,
   * plus difficulty-scaled tackling and help defense.
   */
  function computeDefendCommand(world, player, mem, ball, ballOwner, isPresser, players, pitch, diff, dt) {
    var cmd = makeIdleCommand(world, player);
    var w = pitch.width || 3600;
    var h = pitch.height || 1600;
    var midY = h * 0.5;

    var isBlue = player.team === 'blue';
    var attackDir = isBlue ? 1 : -1;
    var ownGoalX = isBlue ? 0 : w;

    if (mem.tackleDecisionCd > 0) {
      mem.tackleDecisionCd = Math.max(0, mem.tackleDecisionCd - dt);
    }
    if (mem.skillDecisionCd > 0) {
      mem.skillDecisionCd = Math.max(0, mem.skillDecisionCd - dt);
    }

    // 协防判定：当对方持球者闯入本方禁区前沿危险区域，近侧后卫/中场协同压迫封堵
    var helpDefend = false;
    if (!isPresser && diff.helpDefendRadius > 0 && ballOwner && ballOwner.team !== player.team && player.role !== 'FW') {
      var carrierDistToOwnGoal = Math.abs(ballOwner.x - ownGoalX);
      var myDistToCarrier = Math.hypot(ballOwner.x - player.x, ballOwner.y - player.y);
      if (carrierDistToOwnGoal < 820 && myDistToCarrier < diff.helpDefendRadius) {
        helpDefend = true;
      }
    }

    // 抢断/拦截型球星（bellingham, hajimi_cat）及普通球员追防冲刺（generic_sprint）无球技能判定
    var defendSkill = tryTriggerDefendStarSkill(world, player, mem, ballOwner, diff, isPresser || helpDefend);
    if (defendSkill) {
      cmd.action2Pressed = true;
      cmd.moveX = defendSkill.moveX;
      cmd.moveY = defendSkill.moveY;
      cmd.aimX = Math.cos(defendSkill.aimAngle);
      cmd.aimY = Math.sin(defendSkill.aimAngle);
      return cmd;
    }

    if ((isPresser || helpDefend) && ball) {
      var targetX;
      var targetY;

      if (ballOwner) {
        // Close down slightly on the goal-side of the carrier to block central penetration
        var goalSideOffset = helpDefend ? 52 : 18;
        targetX = ballOwner.x - attackDir * goalSideOffset;
        targetY = ballOwner.y + clamp((midY - ballOwner.y) * (helpDefend ? 0.14 : 0.06), -26, 26);
      } else {
        targetX = ball.x + (ball.vx || 0) * 0.14;
        targetY = ball.y + (ball.vy || 0) * 0.14;
      }

      var mvPress = computeMoveVector(player, targetX, targetY, diff.moveSpeedScale, 6);
      cmd.moveX = mvPress.x;
      cmd.moveY = mvPress.y;

      var toBallAngle = Math.atan2(ball.y - player.y, ball.x - player.x);
      cmd.aimX = Math.cos(toBallAngle);
      cmd.aimY = Math.sin(toBallAngle);

      // Probabilistic slide tackle when closing in front of an opposing carrier (<= 95u)
      if (
        ballOwner &&
        ballOwner.team !== player.team &&
        (player._tackleCooldown || 0) <= 0 &&
        (player._tackleTimer || 0) <= 0 &&
        (ballOwner._stealProtectTimer || 0) <= 0 &&
        mem.tackleDecisionCd <= 0
      ) {
        var distCarrier = Math.hypot(ballOwner.x - player.x, ballOwner.y - player.y);
        if (distCarrier <= 95) {
          var facingDiff = Math.abs(normalizeAngle(toBallAngle - (player.facing || 0)));
          var maxFacingDiff = distCarrier < 52 ? 1.45 : 0.78;
          if (facingDiff < maxFacingDiff) {
            mem.tackleDecisionCd = diff.tackleCheckInterval;
            var roll = getDeterministicRandom(world, hashId(player.id) + 97);
            if (roll < diff.tackleProb) {
              cmd.action1Pressed = true;
            }
          }
        }
      }

      return cmd;
    }

    // Non-pressing defenders hold layered formation & block passing lanes
    mem.reactionTimer -= dt;
    if (mem.reactionTimer <= 0 || mem.cachedTargetX === null) {
      mem.reactionTimer = diff.reactionInterval;

      var bx = ball ? ball.x : w * 0.5;
      var by = ball ? ball.y : midY;
      var ballDistFromOwnGoal = Math.abs(bx - ownGoalX);

      var holdX;
      var holdY;

      if (player.role === 'DF') {
        var dfDepth = clamp(ballDistFromOwnGoal * 0.42, 340, 1050);
        holdX = ownGoalX + attackDir * dfDepth;
        holdY = midY + clamp((by - midY) * 0.48, -280, 280);
      } else if (player.role === 'MF') {
        var mfDepth = clamp(ballDistFromOwnGoal * 0.68, 580, 1850);
        holdX = ownGoalX + attackDir * mfDepth;
        holdY = midY + clamp((by - midY) * 0.35 + (by < midY ? 170 : -170), -460, 460);
      } else {
        var fwDepth = clamp(ballDistFromOwnGoal * 0.85, 1100, 2350);
        holdX = ownGoalX + attackDir * fwDepth;
        holdY = midY + (by < midY ? 260 : -260);
      }

      holdX = clamp(holdX, 220, w - 220);
      holdY = clamp(holdY, 160, h - 160);

      for (var i = 0; i < players.length; i++) {
        var mate = players[i];
        if (!mate || mate.id === player.id || mate.team !== player.team) continue;
        var dxM = holdX - mate.x;
        var dyM = holdY - mate.y;
        var dM = Math.hypot(dxM, dyM);
        if (dM > 1 && dM < 150) {
          holdX = clamp(holdX + (dxM / dM) * (150 - dM) * 0.6, 200, w - 200);
          holdY = clamp(holdY + (dyM / dM) * (150 - dM) * 0.6, 160, h - 160);
        }
      }

      mem.cachedTargetX = holdX;
      mem.cachedTargetY = holdY;
    }

    var mvHold = computeMoveVector(player, mem.cachedTargetX, mem.cachedTargetY, diff.moveSpeedScale * 0.92, 16);
    cmd.moveX = mvHold.x;
    cmd.moveY = mvHold.y;

    var lookBall = ball
      ? Math.atan2(ball.y - player.y, ball.x - player.x)
      : (isBlue ? 0 : Math.PI);
    cmd.aimX = Math.cos(lookBall);
    cmd.aimY = Math.sin(lookBall);
    return cmd;
  }

  /**
   * Generate standardized InputCommand list for all non-human players.
   */
  function generateCommands(world, dt) {
    var commands = [];
    if (!world || !Array.isArray(world.players) || world.players.length === 0) {
      return commands;
    }

    var stepDt = typeof dt === 'number' && Number.isFinite(dt) && dt > 0 ? dt : 1 / 60;
    var players = world.players;
    var ball = world.ball;
    var pitch = world.pitch || (FAS.Config && FAS.Config.PITCH) || { width: 3600, height: 1600, goalWidth: 260 };
    var isFrozen = Boolean(FROZEN_PHASES[world.phase]);

    var ballOwner = ball && ball.ownerId ? findPlayerById(players, ball.ownerId) : null;
    var blueHuman = findPlayerById(players, world.controlledPlayerId);
    var blueHumanNearBall = Boolean(
      blueHuman &&
      ball &&
      Math.hypot(ball.x - blueHuman.x, ball.y - blueHuman.y) < 145
    );
    var redHuman = world.mode === '2P_VS_2P' ? findPlayerById(players, world.controlledPlayerIdP2) : null;
    var redHumanNearBall = Boolean(
      redHuman &&
      ball &&
      Math.hypot(ball.x - redHuman.x, ball.y - redHuman.y) < 145
    );

    var bluePresser = ball ? findNearestOutfieldChaser(world, players, 'blue', ball, true).player : null;
    var redPresser = ball ? findNearestOutfieldChaser(world, players, 'red', ball, true).player : null;

    for (var i = 0; i < players.length; i++) {
      var player = players[i];
      if (!player || isHumanControlled(world, player)) continue;

      var diff = getPlayerDifficultyProfile(world, player);
      var mem = getPlayerMemory(player.id);

      if (isFrozen) {
        mem.action1Mode = 'none';
        mem.action1Timer = 0;
        mem.gkHoldTimer = 0;
        commands.push(makeIdleCommand(world, player));
        continue;
      }

      var cmd;
      if (player.role === 'GK') {
        cmd = computeGoalkeeperCommand(world, player, mem, ball, players, pitch, diff, stepDt);
      } else if (ballOwner && ballOwner.id === player.id) {
        cmd = computeCarrierCommand(world, player, mem, ball, players, pitch, diff, stepDt);
      } else if (ballOwner && ballOwner.team === player.team) {
        if (mem.action1Mode !== 'none') stepAction1Machine(mem, stepDt, false);
        cmd = computeSupportRunCommand(world, player, mem, ballOwner, players, pitch, diff, stepDt);
      } else {
        if (mem.action1Mode !== 'none') stepAction1Machine(mem, stepDt, false);
        var isPresser = false;
        if (player.team === 'red') {
          isPresser = Boolean(!redHumanNearBall && redPresser && redPresser.id === player.id);
        } else {
          isPresser = Boolean(!blueHumanNearBall && bluePresser && bluePresser.id === player.id);
        }
        cmd = computeDefendCommand(world, player, mem, ball, ballOwner, isPresser, players, pitch, diff, stepDt);
      }

      commands.push(cmd);
    }

    return commands;
  }

  FAS.AI = {
    generateCommands: generateCommands,
    computeCommands: generateCommands,
    getPlayerDifficultyProfile: getPlayerDifficultyProfile,
    getDifficultyProfile: getDifficultyProfile,
    reset: reset,
    DIFFICULTY_PROFILES: DIFFICULTY_PROFILES
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
