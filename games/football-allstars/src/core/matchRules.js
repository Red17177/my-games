(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  /**
   * Pure 4v4 match rules & state machine (ZERO DOM/Canvas).
   * Phases: KICKOFF -> PLAYING <-> SET_PIECE / GOAL_CELEBRATION -> FULLTIME (with golden-goal OVERTIME)
   */

  var KICKOFF_DURATION_SEC = 1.4;
  var GOAL_CELEBRATION_SEC = 2.2;
  var SET_PIECE_DURATION_SEC = 0.7;
  var OUT_OF_BOUNDS_MARGIN = 12;
  var SET_PIECE_SAFE_MARGIN = 28;
  var SET_PIECE_MIN_EDGE_MARGIN = 24;

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function getPitch(world) {
    if (world && world.pitch) return world.pitch;
    var cfg = FAS.Config && FAS.Config.PITCH;
    return cfg || {
      width: 3600,
      height: 1600,
      margin: 320,
      goalWidth: 260,
      goalDepth: 90,
      goalHeight: 95
    };
  }

  function getTotalMatchSec() {
    var cfg = FAS.Config && FAS.Config.MATCH;
    if (cfg && typeof cfg.halfDurationSec === 'number' && cfg.halfDurationSec > 0) {
      return cfg.halfDurationSec;
    }
    return 180;
  }

  function findPlayerById(players, id) {
    if (!Array.isArray(players) || !id) return null;
    for (var i = 0; i < players.length; i++) {
      if (players[i] && players[i].id === id) return players[i];
    }
    return null;
  }

  function getTeamLabel(team) {
    if (team === 'blue') return '蓝队';
    if (team === 'red') return '红队';
    return '';
  }

  function getOpponentTeam(team) {
    return team === 'red' ? 'blue' : 'red';
  }

  function emitEvent(world, evt) {
    if (!evt) return;
    if (FAS.Engine && typeof FAS.Engine.pushEvent === 'function') {
      FAS.Engine.pushEvent(evt);
      return;
    }
    if (world) {
      if (!Array.isArray(world.frameEvents)) world.frameEvents = [];
      var normalized = {};
      for (var k in evt) {
        if (Object.prototype.hasOwnProperty.call(evt, k)) {
          normalized[k] = evt[k];
        }
      }
      normalized.type = evt.type;
      normalized.x = typeof evt.x === 'number' && Number.isFinite(evt.x) ? evt.x : 0;
      normalized.y = typeof evt.y === 'number' && Number.isFinite(evt.y) ? evt.y : 0;
      normalized.z = typeof evt.z === 'number' && Number.isFinite(evt.z) ? evt.z : 0;
      normalized.power = typeof evt.power === 'number' && Number.isFinite(evt.power) ? evt.power : 0;
      normalized.team = evt.team || null;
      normalized.playerId = evt.playerId || null;
      world.frameEvents.push(normalized);
    }
  }

  /**
   * Arrange 4v4 players cleanly into kickoff positions.
   */
  function placeKickoffFormation(world, kickoffTeam) {
    var pitch = getPitch(world);
    var w = pitch.width;
    var h = pitch.height;
    var cx = w * 0.5;
    var cy = h * 0.5;
    var players = Array.isArray(world.players) ? world.players : [];

    var blueSlots = [
      { role: 'GK', x: 140, y: cy },
      { role: 'DF', x: w * 0.25, y: cy },
      { role: 'MF', x: w * 0.39, y: cy - 310 },
      { role: 'FW', x: kickoffTeam === 'blue' ? cx - 64 : cx - 220, y: cy }
    ];
    var redSlots = [
      { role: 'GK', x: w - 140, y: cy },
      { role: 'DF', x: w * 0.75, y: cy },
      { role: 'MF', x: w * 0.61, y: cy + 310 },
      { role: 'FW', x: kickoffTeam === 'red' ? cx + 64 : cx + 220, y: cy }
    ];

    var blueIdx = 0;
    var redIdx = 0;

    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (!p) continue;
      var slotList = p.team === 'red' ? redSlots : blueSlots;
      var slot = null;

      // Prefer matching role slot first
      for (var s = 0; s < slotList.length; s++) {
        if (slotList[s].role === p.role && !slotList[s]._used) {
          slot = slotList[s];
          break;
        }
      }
      if (!slot) {
        var idx = p.team === 'red' ? redIdx : blueIdx;
        slot = slotList[Math.min(idx, slotList.length - 1)];
      }
      slot._used = true;
      if (p.team === 'red') redIdx += 1;
      else blueIdx += 1;

      p.x = slot.x;
      p.y = slot.y;
      p.z = 0;
      p.vx = 0;
      p.vy = 0;
      p.facing = p.team === 'red' ? Math.PI : 0;
      p.animState = 'idle';
      p.animTime = 0;
      p.actionTimer = 0;
      p._kickTimer = 0;
      p._tackleTimer = 0;
      p._tackleCooldown = 0;
      p._burstTimer = 0;
      p._burstCooldown = 0;
      p._stunTimer = 0;
      p._stealProtectTimer = 0;
      p._superArmorTimer = 0;
      p._slowTimer = 0;
      p.slowTimer = 0;
      p._slowFactor = 1;
      p.speedMultiplier = 1;
      p._skillSpeedMult = 1;
      p._starSkillActiveTimer = 0;
      p._starSkillActive = false;
      p._skillActiveTimer = 0;
      p._waveTailSlowTimer = 0;
      p._interceptRadiusBonus = 0;
      p._tackleRadiusBonus = 0;
      p._examKingPredictTimer = 0;
      if (Array.isArray(p._iceTrail)) {
        p._iceTrail.length = 0;
      }
      if (p._haalandFx) {
        p._haalandFx.armorTimer = 0;
        p._haalandFx.surgeTimer = 0;
        p._haalandFx.cannonTimer = 0;
      }
      if (p._kaneFx) {
        p._kaneFx.guideTimer = 0;
        p._kaneFx.guidePoints = null;
        p._kaneFx.positionTimer = 0;
        p._kaneFx.hasPocket = false;
      }
      if (p._examKingFx) {
        p._examKingFx.lensGlintTimer = 0;
        p._examKingFx.parabolaTimer = 0;
        p._examKingFx.parabolaPoints = null;
        p._examKingFx.predictTimer = 0;
      }
      if (p._naiwaFx) {
        p._naiwaFx.ringTimer = 0;
        p._naiwaFx.reboundTimer = 0;
        p._naiwaFx.hitIds = Object.create(null);
      }
      p._action1Tracking = false;
      p._action1HoldTime = 0;
      p._tackleHitDone = false;
    }
  }

  function resetBallToCenter(world) {
    if (!world || !world.ball) return;
    var pitch = getPitch(world);
    var b = world.ball;
    b.x = pitch.width * 0.5;
    b.y = pitch.height * 0.5;
    b.z = 0;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.spin = 0;
    b.ownerId = null;
    b.lastKickerId = null;
    b.lastTouchPlayerId = null;
    b.pickupCooldown = 0.15;
  }

  function ensureMatchState(world) {
    if (!world.score) {
      world.score = { blue: 0, red: 0 };
    }
    if (!world.match) {
      var totalSec = getTotalMatchSec();
      world.match = {
        phase: 'KICKOFF',
        phaseTimer: KICKOFF_DURATION_SEC,
        timeLeftSec: totalSec,
        totalSec: totalSec,
        isOvertime: false,
        kickoffTeam: 'blue',
        lastScorerName: '',
        lastScorerTeam: null,
        bannerText: '开球准备',
        bannerSubtext: '蓝队开球',
        winner: null
      };
    }
    return world.match;
  }

  function enterKickoff(world, kickoffTeam, bannerSubtext) {
    var match = ensureMatchState(world);
    var team = kickoffTeam === 'red' ? 'red' : 'blue';

    placeKickoffFormation(world, team);
    resetBallToCenter(world);

    match.phase = 'KICKOFF';
    match.phaseTimer = KICKOFF_DURATION_SEC;
    match.kickoffTeam = team;
    match.bannerText = '开球准备';
    match.bannerSubtext = bannerSubtext || (getTeamLabel(team) + '开球');
    world.phase = match.phase;
    world._setPiece = null;
  }

  /**
   * Reset a full 4v4 match back to 0-0 and KICKOFF.
   */
  function resetMatch(world) {
    if (!world) return null;
    var totalSec = getTotalMatchSec();

    world.score = { blue: 0, red: 0 };
    world.stats = {
      blue: { shots: 0, passes: 0, tackles: 0 },
      red: { shots: 0, passes: 0, tackles: 0 }
    };
    world._lastShotPower = 0;
    world._lastShotTick = -1;
    world._switchDebounce = 0;
    world._switchDebounceP2 = 0;

    if (FAS.AI && typeof FAS.AI.reset === 'function') {
      FAS.AI.reset();
    }

    world.match = {
      phase: 'KICKOFF',
      phaseTimer: KICKOFF_DURATION_SEC,
      timeLeftSec: totalSec,
      totalSec: totalSec,
      isOvertime: false,
      kickoffTeam: 'blue',
      lastScorerName: '',
      lastScorerTeam: null,
      bannerText: '开球准备',
      bannerSubtext: '蓝队开球',
      winner: null
    };

    enterKickoff(world, 'blue', '蓝队开球');
    return world.match;
  }

  function pickClosestPlayerOfTeam(players, team, x, y, preferRole) {
    if (!Array.isArray(players)) return null;
    var best = null;
    var bestDist = Infinity;

    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (!p || p.team !== team) continue;
      if (preferRole && p.role !== preferRole) continue;
      var d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }

    if (!best && preferRole) {
      return pickClosestPlayerOfTeam(players, team, x, y, null);
    }
    return best;
  }

  function checkGoalEvent(physicsEvents) {
    if (!Array.isArray(physicsEvents)) return null;
    for (var i = 0; i < physicsEvents.length; i++) {
      var ev = physicsEvents[i];
      if (ev && ev.type === 'goal' && (ev.side === 'left' || ev.side === 'right')) {
        return ev;
      }
    }
    return null;
  }

  function checkOutOfBounds(world) {
    var ball = world.ball;
    if (!ball) return null;

    var pitch = getPitch(world);
    var w = pitch.width;
    var h = pitch.height;

    var players = Array.isArray(world.players) ? world.players : [];
    var lastTouchId = ball.lastTouchPlayerId || ball.lastKickerId || null;
    var lastTouchPlayer = findPlayerById(players, lastTouchId);
    var lastTouchTeam = lastTouchPlayer ? lastTouchPlayer.team : (ball.lastTouchTeam || 'red');
    var restartTeam = getOpponentTeam(lastTouchTeam);

    // 1. Sideline out (throw-in quick restart; strictly >= 24u inside pitch)
    if (ball.y < -OUT_OF_BOUNDS_MARGIN || ball.y > h + OUT_OF_BOUNDS_MARGIN) {
      return {
        kind: 'throw_in',
        label: '界外球',
        team: restartTeam,
        x: clamp(ball.x, 48, w - 48),
        y: ball.y < 0 ? SET_PIECE_SAFE_MARGIN : h - SET_PIECE_SAFE_MARGIN
      };
    }

    // 2. Endline out (non-goal; checkGoalEvent already ran before this)
    if (ball.x < -OUT_OF_BOUNDS_MARGIN || ball.x > w + OUT_OF_BOUNDS_MARGIN) {
      var exitedLeft = ball.x < 0;
      var defendingTeam = exitedLeft ? 'blue' : 'red';

      if (lastTouchTeam === defendingTeam) {
        // Corner kick for attacking team
        return {
          kind: 'corner',
          label: '角球',
          team: getOpponentTeam(defendingTeam),
          x: exitedLeft ? SET_PIECE_SAFE_MARGIN : w - SET_PIECE_SAFE_MARGIN,
          y: ball.y < h * 0.5 ? SET_PIECE_SAFE_MARGIN : h - SET_PIECE_SAFE_MARGIN
        };
      } else {
        // Goal kick for defending team goalkeeper
        return {
          kind: 'goal_kick',
          label: '门球',
          team: defendingTeam,
          x: exitedLeft ? 155 : w - 155,
          y: h * 0.5
        };
      }
    }

    return null;
  }

  function executeSetPieceRestart(world, sp) {
    if (!world || !world.ball || !sp) return null;
    var pitch = getPitch(world);
    var w = pitch.width;
    var h = pitch.height;
    var ball = world.ball;
    var players = Array.isArray(world.players) ? world.players : [];

    // Guarantee restart spot is strictly inside playable turf (>= 24u from all edges)
    var safeX = clamp(sp.x, SET_PIECE_MIN_EDGE_MARGIN, w - SET_PIECE_MIN_EDGE_MARGIN);
    var safeY = clamp(sp.y, SET_PIECE_MIN_EDGE_MARGIN, h - SET_PIECE_MIN_EDGE_MARGIN);

    var preferRole = sp.kind === 'goal_kick' ? 'GK' : null;
    var taker = pickClosestPlayerOfTeam(players, sp.team, safeX, safeY, preferRole);

    ball.x = safeX;
    ball.y = safeY;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.spin = 0;
    ball.pickupCooldown = 0;

    if (taker) {
      taker.x = safeX;
      taker.y = safeY;
      taker.z = 0;
      taker.vx = 0;
      taker.vy = 0;
      taker.facing = Math.atan2(h * 0.5 - safeY, w * 0.5 - safeX);
      taker._stunTimer = 0;
      taker._tackleTimer = 0;
      taker._stealProtectTimer = 0.45;
      taker._action1Tracking = false;
      taker._action1HoldTime = 0;
      ball.ownerId = taker.id;
      ball.lastTouchPlayerId = taker.id;
      ball.lastTouchTeam = taker.team;

      // Switch human control to the taker on their controlled team
      if (taker.team === 'blue' && taker.role !== 'GK') {
        world.controlledPlayerId = taker.id;
      } else if (world.mode === '2P_VS_2P' && taker.team === 'red' && taker.role !== 'GK') {
        world.controlledPlayerIdP2 = taker.id;
      }
    } else {
      ball.ownerId = null;
    }
    return taker;
  }

  /**
   * Step match rules state machine for one fixed simulation tick.
   */
  function step(world, physicsEvents, dt) {
    if (!world) return null;
    var match = ensureMatchState(world);
    var stepDt = typeof dt === 'number' && Number.isFinite(dt) && dt > 0 ? dt : 0;

    switch (match.phase) {
      case 'KICKOFF': {
        match.phaseTimer -= stepDt;
        if (match.phaseTimer <= 0) {
          var pitchCenter = getPitch(world);
          match.phase = 'PLAYING';
          match.phaseTimer = 0;
          match.bannerText = '';
          match.bannerSubtext = '';
          emitEvent(world, {
            type: 'whistle_start',
            x: pitchCenter.width * 0.5,
            y: pitchCenter.height * 0.5,
            z: 0,
            power: 1,
            team: match.kickoffTeam,
            playerId: null
          });
        } else {
          var secLeft = Math.ceil(match.phaseTimer);
          match.bannerText = secLeft <= 0 ? '开始!' : String(secLeft);
          match.bannerSubtext = getTeamLabel(match.kickoffTeam) + '开球';
        }
        break;
      }

      case 'PLAYING': {
        // 1. Countdown clock (unless golden-goal overtime)
        if (!match.isOvertime) {
          match.timeLeftSec = Math.max(0, match.timeLeftSec - stepDt);
          if (match.timeLeftSec <= 0) {
            if (world.score.blue === world.score.red) {
              match.isOvertime = true;
              match.timeLeftSec = 0;
              match.bannerText = '金球加时';
              match.bannerSubtext = '下一球定胜负！';
            } else {
              match.phase = 'FULLTIME';
              match.phaseTimer = 0;
              match.winner = world.score.blue > world.score.red ? 'blue' : 'red';
              match.bannerText = '终场哨响';
              match.bannerSubtext = getTeamLabel(match.winner) + '获胜';
              emitEvent(world, {
                type: 'whistle_end',
                x: world.ball ? world.ball.x : 0,
                y: world.ball ? world.ball.y : 0,
                z: 0,
                power: 1,
                team: match.winner,
                playerId: null
              });
              break;
            }
          }
        }

        // 2. Goal check (including dribble-into-goal guard before checkOutOfBounds)
        var goalEvent = checkGoalEvent(physicsEvents);
        if (!goalEvent && world.ball) {
          var gPitch = getPitch(world);
          var gWidth = gPitch.goalWidth || 260;
          var gHeight = gPitch.goalHeight || 95;
          var gTop = gPitch.height * 0.5 - gWidth * 0.5;
          var gBottom = gPitch.height * 0.5 + gWidth * 0.5;
          var gBall = world.ball;
          var gBallR = typeof gBall.radius === 'number' && Number.isFinite(gBall.radius) ? gBall.radius : 11.5;
          if (
            gBall.y >= gTop &&
            gBall.y <= gBottom &&
            (gBall.z || 0) < gHeight &&
            (gBall.x < -gBallR || gBall.x > gPitch.width + gBallR)
          ) {
            gBall.ownerId = null;
            goalEvent = {
              type: 'goal',
              side: gBall.x < 0 ? 'left' : 'right',
              x: gBall.x,
              y: gBall.y,
              z: gBall.z || 0
            };
          }
        }
        if (goalEvent) {
          // Ball entering left goal (blue's goal) => Red scores
          var scoringTeam = goalEvent.side === 'left' ? 'red' : 'blue';
          var concedingTeam = getOpponentTeam(scoringTeam);
          world.score[scoringTeam] = (world.score[scoringTeam] || 0) + 1;

          var scorerId = (world.ball && (world.ball.lastTouchPlayerId || world.ball.lastKickerId)) || null;
          var scorer = findPlayerById(world.players, scorerId);
          var scorerName = scorer ? (scorer.name || ('#' + (scorer.number || '?'))) : getTeamLabel(scoringTeam);

          match.lastScorerName = scorerName;
          match.lastScorerTeam = scoringTeam;
          match.kickoffTeam = concedingTeam;

          var gx = world.ball ? world.ball.x : 0;
          var gy = world.ball ? world.ball.y : 0;
          var gz = world.ball ? (world.ball.z || 0) : 0;

          if (world.ball) {
            world.ball.ownerId = null;
          }

          emitEvent(world, {
            type: 'goal',
            side: goalEvent.side,
            x: gx,
            y: gy,
            z: gz,
            power: 1,
            team: scoringTeam,
            playerId: scorerId
          });
          emitEvent(world, {
            type: 'whistle_goal',
            x: gx,
            y: gy,
            z: gz,
            power: 1,
            team: scoringTeam,
            playerId: scorerId
          });

          if (match.isOvertime) {
            match.phase = 'FULLTIME';
            match.phaseTimer = 0;
            match.winner = scoringTeam;
            match.bannerText = '金球绝杀!';
            match.bannerSubtext = scorerName + ' 锁定胜局';
            emitEvent(world, {
              type: 'whistle_end',
              x: gx,
              y: gy,
              z: 0,
              power: 1,
              team: scoringTeam,
              playerId: scorerId
            });
          } else {
            match.phase = 'GOAL_CELEBRATION';
            match.phaseTimer = GOAL_CELEBRATION_SEC;
            match.bannerText = '进球!';
            match.bannerSubtext = getTeamLabel(scoringTeam) + ' · ' + scorerName;
          }
          break;
        }

        // 3. Fluent out-of-bounds quick restart
        var outInfo = checkOutOfBounds(world);
        if (outInfo) {
          world._setPiece = outInfo;
          match.phase = 'SET_PIECE';
          match.phaseTimer = SET_PIECE_DURATION_SEC;
          match.bannerText = outInfo.label;
          match.bannerSubtext = getTeamLabel(outInfo.team) + '快发';

          if (world.ball) {
            world.ball.ownerId = null;
            world.ball.vx *= 0.25;
            world.ball.vy *= 0.25;
            world.ball.vz = 0;
            world.ball.spin = 0;
          }
          break;
        }

        // Clear transient overtime intro banner after a couple of seconds
        if (match.isOvertime && match.bannerText === '金球加时') {
          match.phaseTimer += stepDt;
          if (match.phaseTimer > 2.0) {
            match.bannerText = '';
            match.bannerSubtext = '';
          }
        }
        break;
      }

      case 'SET_PIECE': {
        match.phaseTimer -= stepDt;
        if (world.ball) {
          world.ball.vx *= Math.exp(-8 * stepDt);
          world.ball.vy *= Math.exp(-8 * stepDt);
        }
        if (match.phaseTimer <= 0) {
          var spInfo = world._setPiece;
          var spTaker = executeSetPieceRestart(world, spInfo);
          world._setPiece = null;
          match.phase = 'PLAYING';
          match.phaseTimer = 0;
          match.bannerText = '';
          match.bannerSubtext = '';
          emitEvent(world, {
            type: 'whistle_start',
            x: world.ball ? world.ball.x : 0,
            y: world.ball ? world.ball.y : 0,
            z: 0,
            power: 0.7,
            team: spInfo ? spInfo.team : null,
            playerId: spTaker ? spTaker.id : null
          });
        }
        break;
      }

      case 'GOAL_CELEBRATION': {
        match.phaseTimer -= stepDt;
        if (world.ball) {
          world.ball.ownerId = null;
        }
        if (match.phaseTimer <= 0) {
          enterKickoff(world, match.kickoffTeam, getTeamLabel(match.kickoffTeam) + '开球');
        }
        break;
      }

      case 'FULLTIME': {
        // Frozen until resetMatch(world) is called
        if (world.ball) {
          world.ball.ownerId = null;
          world.ball.vx *= Math.exp(-5 * stepDt);
          world.ball.vy *= Math.exp(-5 * stepDt);
        }
        break;
      }

      default: {
        enterKickoff(world, 'blue', '蓝队开球');
        break;
      }
    }

    world.phase = match.phase;
    return match;
  }

  FAS.MatchRules = {
    step: step,
    resetMatch: resetMatch,
    placeKickoffFormation: placeKickoffFormation,
    CONSTANTS: {
      KICKOFF_DURATION_SEC: KICKOFF_DURATION_SEC,
      GOAL_CELEBRATION_SEC: GOAL_CELEBRATION_SEC,
      SET_PIECE_DURATION_SEC: SET_PIECE_DURATION_SEC,
      OUT_OF_BOUNDS_MARGIN: OUT_OF_BOUNDS_MARGIN
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
