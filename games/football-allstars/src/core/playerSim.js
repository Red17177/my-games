(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  /**
   * Pure player control & core football action simulation (ZERO DOM/Canvas).
   * Strict rules:
   * - NO jumping: every player's z is always 0.
   * - Minimalist 2-button control scheme:
   *   - action1: kick/tackle (context sensitive)
   *   - action2: reserved ONLY for equipped star skills (player.starSkill)
   *   - Ordinary players have NO sprint/burst speed boost.
   * - Super armor (_superArmorTimer > 0) grants true immunity to tackle stun and forced steals.
   */

  var PASS_MIN_DIST = 90;
  var PASS_MAX_DIST = 560;
  var PASS_HALF_CONE = (65 * Math.PI) / 180;
  var SWITCH_DIST_ADVANTAGE = 110;
  var SWITCH_DEBOUNCE_SEC = 0.4;
  var MANUAL_SWITCH_DEBOUNCE_SEC = 0.65;
  var DOUBLE_TAP_SWITCH_WINDOW_SEC = 0.28;
  var STUN_DURATION_SEC = 0.45;
  var STEAL_PROTECT_SEC = 0.35;

  // Calibrated ordinary player pass & shot ranges
  var PASS_SPEED_MIN = 420;
  var PASS_SPEED_MAX = 550;
  var FLICK_SPEED = 360;
  var SHOT_SPEED_MIN = 560;
  var SHOT_SPEED_MAX = 820;
  var SHOT_VZ_MIN = 65;
  var SHOT_VZ_MAX = 165;
  var MIN_SLOW_MULT = 0.45;
  var MAX_SKILL_SPEED_MULT = 2.2;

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

  function lerpAngle(current, target, t) {
    var diff = normalizeAngle(target - current);
    return normalizeAngle(current + diff * t);
  }

  function findPlayerById(players, id) {
    if (!Array.isArray(players) || !id) return null;
    for (var i = 0; i < players.length; i++) {
      if (players[i] && players[i].id === id) return players[i];
    }
    return null;
  }

  function isHardFrozenPhase(phase) {
    return phase === 'KICKOFF' || phase === 'SET_PIECE' || phase === 'FULLTIME';
  }

  function isCelebrationPhase(phase) {
    return phase === 'GOAL_CELEBRATION';
  }

  function hasSuperArmor(player) {
    return Boolean(player && typeof player._superArmorTimer === 'number' && player._superArmorTimer > 0);
  }

  function hasEquippedStarSkill(player) {
    if (!player) return false;
    if (player.starSkill) return true;
    if (player.skills && player.skills.skill2) return true;
    return false;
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
      normalized.type = String(evt.type);
      normalized.x = typeof evt.x === 'number' && Number.isFinite(evt.x) ? evt.x : 0;
      normalized.y = typeof evt.y === 'number' && Number.isFinite(evt.y) ? evt.y : 0;
      normalized.z = typeof evt.z === 'number' && Number.isFinite(evt.z) ? evt.z : 0;
      normalized.power = typeof evt.power === 'number' && Number.isFinite(evt.power) ? evt.power : 0;
      normalized.team = evt.team || null;
      normalized.playerId = evt.playerId || null;
      world.frameEvents.push(normalized);
    }
  }

  function incStat(world, team, key) {
    if (!world || (team !== 'blue' && team !== 'red')) return;
    if (!world.stats) {
      world.stats = {
        blue: { shots: 0, passes: 0, tackles: 0 },
        red: { shots: 0, passes: 0, tackles: 0 }
      };
    }
    if (!world.stats[team]) {
      world.stats[team] = { shots: 0, passes: 0, tackles: 0 };
    }
    world.stats[team][key] = (world.stats[team][key] || 0) + 1;
  }

  function getPlayerConfig() {
    var cfg = (FAS.Config && FAS.Config.PLAYER) || {};
    return {
      radius: typeof cfg.radius === 'number' ? cfg.radius : 16,
      visualHeight: typeof cfg.visualHeight === 'number' ? cfg.visualHeight : 46,
      baseSpeed: typeof cfg.baseSpeed === 'number' ? cfg.baseSpeed : 245,
      sprintSpeed: typeof cfg.sprintSpeed === 'number' ? cfg.sprintSpeed : 365,
      accel: typeof cfg.accel === 'number' ? cfg.accel : 14,
      friction: typeof cfg.friction === 'number' ? cfg.friction : 10,
      dribbleDist: typeof cfg.dribbleDist === 'number' ? cfg.dribbleDist : 23
    };
  }

  function getControlsConfig() {
    var cfg = (FAS.Config && FAS.Config.CONTROLS) || {};
    return {
      tapPassMaxSec: typeof cfg.tapPassMaxSec === 'number' ? cfg.tapPassMaxSec : 0.22,
      maxChargeSec: typeof cfg.maxChargeSec === 'number' ? cfg.maxChargeSec : 1.05,
      tackleCooldown: typeof cfg.tackleCooldown === 'number' ? cfg.tackleCooldown : 0.78,
      tackleDuration: typeof cfg.tackleDuration === 'number' ? cfg.tackleDuration : 0.36,
      tackleSpeed: typeof cfg.tackleSpeed === 'number' ? cfg.tackleSpeed : 670,
      burstCooldown: typeof cfg.burstCooldown === 'number' ? cfg.burstCooldown : 5.5,
      burstDuration: typeof cfg.burstDuration === 'number' ? cfg.burstDuration : 1.35,
      burstSpeedMult: typeof cfg.burstSpeedMult === 'number' ? cfg.burstSpeedMult : 1.42
    };
  }

  function ensurePlayerFields(player, playerCfg) {
    player.z = 0; // Hard rule: no jumping ever
    if (typeof player.vz === 'number') player.vz = 0;
    if (typeof player.x !== 'number' || !Number.isFinite(player.x)) player.x = 0;
    if (typeof player.y !== 'number' || !Number.isFinite(player.y)) player.y = 0;
    if (typeof player.vx !== 'number' || !Number.isFinite(player.vx)) player.vx = 0;
    if (typeof player.vy !== 'number' || !Number.isFinite(player.vy)) player.vy = 0;
    if (typeof player.radius !== 'number' || !Number.isFinite(player.radius)) player.radius = playerCfg.radius;
    if (typeof player.facing !== 'number' || !Number.isFinite(player.facing)) {
      player.facing = player.team === 'red' ? Math.PI : 0;
    }
    if (typeof player.animState !== 'string') player.animState = 'idle';
    if (typeof player.animTime !== 'number' || !Number.isFinite(player.animTime)) player.animTime = 0;
    if (typeof player.actionTimer !== 'number' || !Number.isFinite(player.actionTimer)) player.actionTimer = 0;

    if (typeof player._kickTimer !== 'number' || !Number.isFinite(player._kickTimer)) player._kickTimer = 0;
    if (typeof player._tackleTimer !== 'number' || !Number.isFinite(player._tackleTimer)) player._tackleTimer = 0;
    if (typeof player._tackleCooldown !== 'number' || !Number.isFinite(player._tackleCooldown)) player._tackleCooldown = 0;
    if (typeof player._burstTimer !== 'number' || !Number.isFinite(player._burstTimer)) player._burstTimer = 0;
    if (typeof player._burstCooldown !== 'number' || !Number.isFinite(player._burstCooldown)) player._burstCooldown = 0;
    if (typeof player._stunTimer !== 'number' || !Number.isFinite(player._stunTimer)) player._stunTimer = 0;
    if (typeof player._stealProtectTimer !== 'number' || !Number.isFinite(player._stealProtectTimer)) player._stealProtectTimer = 0;
    if (typeof player._superArmorTimer !== 'number' || !Number.isFinite(player._superArmorTimer)) player._superArmorTimer = 0;
    if (typeof player._slowTimer !== 'number' || !Number.isFinite(player._slowTimer)) player._slowTimer = 0;
    if (typeof player._slowFactor !== 'number' || !Number.isFinite(player._slowFactor) || player._slowFactor <= 0) {
      player._slowFactor = 1;
    }
    if (typeof player._action1HoldTime !== 'number' || !Number.isFinite(player._action1HoldTime)) player._action1HoldTime = 0;
    if (typeof player._action1Tracking !== 'boolean') player._action1Tracking = false;
    if (typeof player._tackleHitDone !== 'boolean') player._tackleHitDone = false;
    if (typeof player._gkProtected !== 'boolean') player._gkProtected = false;
  }

  function tickPlayerTimers(player, dt) {
    if (player._kickTimer > 0) player._kickTimer = Math.max(0, player._kickTimer - dt);
    if (player._tackleTimer > 0) player._tackleTimer = Math.max(0, player._tackleTimer - dt);
    if (player._tackleCooldown > 0) player._tackleCooldown = Math.max(0, player._tackleCooldown - dt);
    // Disable default ordinary-player burst timer completely
    if (!hasEquippedStarSkill(player)) {
      player._burstTimer = 0;
      player._burstCooldown = 0;
    } else {
      if (player._burstTimer > 0) player._burstTimer = Math.max(0, player._burstTimer - dt);
      if (player._burstCooldown > 0) player._burstCooldown = Math.max(0, player._burstCooldown - dt);
    }

    if (player._superArmorTimer > 0) {
      player._superArmorTimer = Math.max(0, player._superArmorTimer - dt);
      // Super armor clears any stun immediately
      player._stunTimer = 0;
    } else if (player._stunTimer > 0) {
      player._stunTimer = Math.max(0, player._stunTimer - dt);
    }

    if (player._stealProtectTimer > 0) player._stealProtectTimer = Math.max(0, player._stealProtectTimer - dt);

    if (player._slowTimer > 0) {
      player._slowTimer = Math.max(0, player._slowTimer - dt);
      if (typeof player.slowTimer === 'number') {
        player.slowTimer = Math.max(0, player.slowTimer - dt);
      }
      if (player._slowTimer <= 0) {
        player._slowFactor = 1;
        if (typeof player.speedMultiplier === 'number' && player.speedMultiplier < 1) {
          player.speedMultiplier = 1;
        }
      }
    }
  }

  function setAnimState(player, nextState, dt, forceReset) {
    if (forceReset || player.animState !== nextState) {
      player.animState = nextState;
      player.animTime = 0;
    } else {
      player.animTime += dt;
    }
  }

  function pickSlotCommand(commands, slotIndex) {
    if (!commands) return null;
    if (!Array.isArray(commands)) {
      var singleSlot = commands.slot === 1 ? 1 : 0;
      return singleSlot === slotIndex ? commands : null;
    }
    for (var i = commands.length - 1; i >= 0; i--) {
      var c = commands[i];
      if (!c) continue;
      if (c.playerId) continue; // player-targeted commands are matched by playerId
      var cSlot = c.slot === 1 ? 1 : 0;
      if (cSlot === slotIndex) return c;
    }
    return null;
  }

  function buildCommandMap(commands, world, prevControlledP1, prevControlledP2) {
    var byPlayerId = Object.create(null);
    if (!commands) return byPlayerId;

    var is2P = world && world.mode === '2P_VS_2P';
    var list = Array.isArray(commands) ? commands : [commands];
    var humanP1Cmd = null;
    var humanP2Cmd = null;

    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c) continue;

      var isP1Human = !c._isAI &&
        (c.slot === 0 || c.slot === undefined) &&
        (c._isHuman || !c.playerId || (prevControlledP1 && c.playerId === prevControlledP1));
      var isP2Human = is2P && !c._isAI &&
        c.slot === 1 &&
        (c._isHuman || !c.playerId || (prevControlledP2 && c.playerId === prevControlledP2));

      if (isP1Human) {
        humanP1Cmd = c;
      } else if (isP2Human) {
        humanP2Cmd = c;
      } else if (c.playerId) {
        byPlayerId[c.playerId] = c;
      } else if (c.slot === 1 && is2P && world.controlledPlayerIdP2) {
        humanP2Cmd = c;
      } else if (c.slot === 0 && world.controlledPlayerId) {
        humanP1Cmd = c;
      }
    }

    // Human slot commands always bind to latest controlledPlayerId (preventing auto-switch same-frame race)
    if (humanP1Cmd && world && world.controlledPlayerId) {
      byPlayerId[world.controlledPlayerId] = humanP1Cmd;
    } else {
      var slot0 = pickSlotCommand(commands, 0);
      if (slot0 && world && world.controlledPlayerId && !byPlayerId[world.controlledPlayerId]) {
        byPlayerId[world.controlledPlayerId] = slot0;
      }
    }

    if (is2P && world && world.controlledPlayerIdP2) {
      if (humanP2Cmd) {
        byPlayerId[world.controlledPlayerIdP2] = humanP2Cmd;
      } else {
        var slot1 = pickSlotCommand(commands, 1);
        if (slot1 && !byPlayerId[world.controlledPlayerIdP2]) {
          byPlayerId[world.controlledPlayerIdP2] = slot1;
        }
      }
    }

    return byPlayerId;
  }

  /**
   * Find the best teammate inside ±65° cone or within 90..560 range.
   */
  function findBestPassTarget(players, passer, aimAngle) {
    if (!Array.isArray(players) || !passer) return null;

    var bestTarget = null;
    var bestScore = -Infinity;

    for (var i = 0; i < players.length; i++) {
      var mate = players[i];
      if (!mate || mate.id === passer.id || mate.team !== passer.team) continue;

      var dx = mate.x - passer.x;
      var dy = mate.y - passer.y;
      var dist = Math.hypot(dx, dy);
      if (dist < PASS_MIN_DIST || dist > PASS_MAX_DIST) continue;

      var angleToMate = Math.atan2(dy, dx);
      var angleDiff = Math.abs(normalizeAngle(angleToMate - aimAngle));
      var inCone = angleDiff <= PASS_HALF_CONE;

      // Also allow close-range emergency outlet within 260u up to 95°
      var inCloseOutlet = dist <= 260 && angleDiff <= (95 * Math.PI) / 180;
      if (!inCone && !inCloseOutlet) continue;

      var angleScore = 1 - angleDiff / (inCone ? PASS_HALF_CONE : Math.PI);
      var idealDist = 260;
      var distScore = 1 - Math.abs(dist - idealDist) / PASS_MAX_DIST;
      var roleBonus = mate.role === 'GK' ? -0.18 : 0.08;
      var coneBonus = inCone ? 0.35 : 0;

      var score = angleScore * 1.45 + distScore * 0.55 + roleBonus + coneBonus;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = mate;
      }
    }

    return bestTarget;
  }

  function kickBallSafe(ball, vx, vy, vz, spin, heading, kickerId, cooldown) {
    if (!ball) return;
    if (FAS.Physics && typeof FAS.Physics.kickBall === 'function') {
      FAS.Physics.kickBall(ball, vx, vy, vz, spin);
    } else {
      ball.vx = vx;
      ball.vy = vy;
      ball.vz = vz;
      ball.spin = spin;
      ball.ownerId = null;
    }
    ball.heading = heading;
    ball.lastKickerId = kickerId || null;
    if (kickerId) {
      ball.lastTouchPlayerId = kickerId;
    }
    ball.pickupCooldown = typeof cooldown === 'number' ? cooldown : 0.18;
  }

  function resolveTackleHits(world, tackler, ball, players) {
    if (!ball || tackler._tackleHitDone) return;

    var dirX = Math.cos(tackler.facing);
    var dirY = Math.sin(tackler.facing);
    var hitX = tackler.x + dirX * 18;
    var hitY = tackler.y + dirY * 18;
    var bonusRadius = typeof tackler._tackleRadiusBonus === 'number' && Number.isFinite(tackler._tackleRadiusBonus)
      ? Math.max(0, tackler._tackleRadiusBonus)
      : 0;
    var hitRadius = (tackler.role === 'GK' ? 48 : 42) + bonusRadius;

    // 1. Check hitting an opponent carrying the ball
    if (ball.ownerId && ball.ownerId !== tackler.id) {
      var owner = findPlayerById(players, ball.ownerId);
      if (owner && owner.team !== tackler.team) {
        // Goalkeeper holding the ball is completely immune to enemy tackles & steals
        if (owner.role === 'GK' || owner._gkProtected) {
          return;
        }
        var distOwner = Math.hypot(owner.x - hitX, owner.y - hitY);
        var distBall = Math.hypot(ball.x - hitX, ball.y - hitY);
        if (distOwner < hitRadius + (owner.radius || 16) * 0.55 || distBall < hitRadius) {
          // Super armor truly blocks tackle stun AND forced steal
          if (hasSuperArmor(owner)) {
            tackler.vx = -dirX * 120;
            tackler.vy = -dirY * 120;
            tackler._tackleHitDone = true;
            owner._stunTimer = 0;
            return;
          }

          if (owner._stealProtectTimer <= 0) {
            owner._stunTimer = STUN_DURATION_SEC;
            owner._stealProtectTimer = STEAL_PROTECT_SEC;
            owner._action1Tracking = false;
            owner._action1HoldTime = 0;
            owner.vx *= 0.25;
            owner.vy *= 0.25;
            tackler._stealProtectTimer = STEAL_PROTECT_SEC;

            kickBallSafe(
              ball,
              dirX * 260,
              dirY * 260,
              24,
              0,
              tackler.facing,
              tackler.id,
              0.12
            );
            ball.lastTouchTeam = tackler.team;
            emitEvent(world, {
              type: 'steal',
              x: ball.x,
              y: ball.y,
              z: ball.z || 0,
              power: 0.85,
              team: tackler.team,
              playerId: tackler.id
            });
            tackler._tackleHitDone = true;
            return;
          }
        }
      }
    }

    // 2. Check poking / saving a loose low ball
    var maxBlockZ = tackler.role === 'GK' ? 48 : 28;
    if (!ball.ownerId && (ball.z || 0) < maxBlockZ) {
      var looseDist = Math.hypot(ball.x - hitX, ball.y - hitY);
      if (looseDist < hitRadius + (ball.radius || 11.5) * 0.5) {
        var incomingSpeed = Math.hypot(ball.vx || 0, ball.vy || 0);
        var isGkSave = tackler.role === 'GK' && ball.lastTouchTeam && ball.lastTouchTeam !== tackler.team;
        kickBallSafe(
          ball,
          dirX * 340,
          dirY * 340,
          18,
          0,
          tackler.facing,
          tackler.id,
          0.14
        );
        ball.lastTouchTeam = tackler.team;
        if (isGkSave) {
          emitEvent(world, {
            type: 'save',
            x: ball.x,
            y: ball.y,
            z: ball.z || 0,
            power: clamp(incomingSpeed / 800, 0.25, 1),
            team: tackler.team,
            playerId: tackler.id
          });
        }
        tackler._tackleHitDone = true;
      }
    }
  }

  function maybeAutoSwitchForSlot(world, players, controlled, ball, idField, debounceField) {
    if (!ball || !controlled) return controlled;
    if ((world[debounceField] || 0) > 0) return controlled;
    if (controlled._tackleTimer > 0 || controlled._kickTimer > 0) return controlled;

    // Only auto-switch when our team does NOT own the ball
    var owner = ball.ownerId ? findPlayerById(players, ball.ownerId) : null;
    if (owner && owner.team === controlled.team) return controlled;

    var ctrlDist = Math.hypot(ball.x - controlled.x, ball.y - controlled.y);
    var bestMate = null;
    var bestDist = ctrlDist;

    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (!p || p.team !== controlled.team || p.role === 'GK') continue;
      var d = Math.hypot(ball.x - p.x, ball.y - p.y);
      if (d < bestDist) {
        bestDist = d;
        bestMate = p;
      }
    }

    if (bestMate && bestMate.id !== controlled.id && ctrlDist - bestDist > SWITCH_DIST_ADVANTAGE) {
      controlled._action1Tracking = false;
      controlled._action1HoldTime = 0;
      world[idField] = bestMate.id;
      world[debounceField] = SWITCH_DEBOUNCE_SEC;
      return bestMate;
    }

    return controlled;
  }

  /**
   * Off-ball double-tap Action 1 manual switch to nearest (or 2nd-nearest if already
   * nearest and tackling/on cooldown) outfield teammate. Pure simulation dt, zero delay
   * on single-tap tackle.
   */
  function handleManualDoubleTapSwitch(world, players, ball, cmdByPlayerId, idField, debounceField, timerField) {
    var controlled = findPlayerById(players, world[idField]);
    if (!controlled) {
      world[timerField] = 0;
      return null;
    }

    if (isHardFrozenPhase(world.phase) || isCelebrationPhase(world.phase)) {
      world[timerField] = 0;
      return controlled;
    }

    // Carrying ball: clear off-ball double-tap window so rapid tap-pass never triggers switch
    if (ball && ball.ownerId === controlled.id) {
      world[timerField] = 0;
      return controlled;
    }

    var cmd = cmdByPlayerId[controlled.id];
    if (!cmd || !cmd.action1Pressed) {
      return controlled;
    }

    // 1st off-ball press: open double-tap window without delaying single-tap tackle
    if ((world[timerField] || 0) <= 0) {
      world[timerField] = DOUBLE_TAP_SWITCH_WINDOW_SEC;
      return controlled;
    }

    // 2nd off-ball press within window: consume timer and resolve target teammate
    world[timerField] = 0;
    if (!ball) return controlled;

    var nearest = null;
    var nearestDist = Infinity;
    var secondNearest = null;
    var secondDist = Infinity;

    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      if (!p || p.team !== controlled.team || p.role === 'GK') continue;
      var d = Math.hypot(ball.x - p.x, ball.y - p.y);
      if (d < nearestDist) {
        secondNearest = nearest;
        secondDist = nearestDist;
        nearest = p;
        nearestDist = d;
      } else if (d < secondDist) {
        secondNearest = p;
        secondDist = d;
      }
    }

    var newTarget = null;
    if (nearest && nearest.id !== controlled.id) {
      newTarget = nearest;
    } else if (
      nearest &&
      nearest.id === controlled.id &&
      (controlled._tackleTimer > 0 || controlled._tackleCooldown > 0) &&
      secondNearest &&
      secondNearest.id !== controlled.id
    ) {
      newTarget = secondNearest;
    }

    if (!newTarget) {
      return controlled;
    }

    // Clean up old controlled player action1 tracking
    controlled._action1Tracking = false;
    controlled._action1HoldTime = 0;

    // Transfer control & debounce auto-switch
    world[idField] = newTarget.id;
    world[debounceField] = MANUAL_SWITCH_DEBOUNCE_SEC;

    // Remap this frame's command: old player gets no action1Pressed; new player keeps movement but consumes action1Pressed
    cmdByPlayerId[controlled.id] = null;
    cmdByPlayerId[newTarget.id] = {
      tick: cmd.tick,
      slot: cmd.slot,
      playerId: newTarget.id,
      moveX: cmd.moveX,
      moveY: cmd.moveY,
      aimX: cmd.aimX,
      aimY: cmd.aimY,
      action1Held: false,
      action1Pressed: false,
      action1Released: false,
      action2Pressed: Boolean(cmd.action2Pressed)
    };

    emitEvent(world, {
      type: 'player_switch',
      x: newTarget.x,
      y: newTarget.y,
      z: 0,
      team: newTarget.team,
      playerId: newTarget.id
    });

    return newTarget;
  }

  /**
   * Synchronize dribbled ball smoothly in front of carrier's feet.
   * Called after Physics.stepBall so the ball stays agilely magnetized to feet.
   */
  function syncDribble(world, dt) {
    if (!world || !world.ball || !world.ball.ownerId) return;

    var ball = world.ball;
    var owner = findPlayerById(world.players, ball.ownerId);
    if (!owner) {
      ball.ownerId = null;
      return;
    }

    owner.z = 0;
    owner._gkProtected = owner.role === 'GK';
    var playerCfg = getPlayerConfig();
    var speed = Math.hypot(owner.vx || 0, owner.vy || 0);
    var speedRatio = clamp(speed / Math.max(1, playerCfg.baseSpeed), 0, 1.3);

    var cosF = Math.cos(owner.facing);
    var sinF = Math.sin(owner.facing);
    var perpX = -sinF;
    var perpY = cosF;

    // Subtle agile foot-to-foot cadence sway while dribbling
    var sway = speed > 20 ? Math.sin((owner.animTime || 0) * 11.5) * 2.2 * Math.min(1, speedRatio) : 0;
    var leadDist = playerCfg.dribbleDist + speedRatio * 3.0;

    var prevBx = ball.x;
    var prevBy = ball.y;
    var targetBx = owner.x + cosF * leadDist + perpX * sway;
    var targetBy = owner.y + sinF * leadDist + perpY * sway;
    var snap = 1 - Math.exp(-24 * dt);

    ball.x += (targetBx - ball.x) * snap;
    ball.y += (targetBy - ball.y) * snap;
    ball.z = 0;
    ball.vz = 0;
    ball.vx = owner.vx || 0;
    ball.vy = owner.vy || 0;
    ball.spin = 0;
    ball.heading = owner.facing;
    ball.lastTouchPlayerId = owner.id;

    var disp = Math.hypot(ball.x - prevBx, ball.y - prevBy);
    if (ball.radius > 0.01 && disp > 0.001) {
      ball.rollAngle = (ball.rollAngle || 0) + disp / ball.radius;
    }
  }

  /**
   * Unified single-player execution used identically by BOTH human players and AI.
   */
  function stepSinglePlayer(world, player, cmd, dt) {
    if (!world || !player) return;

    var players = Array.isArray(world.players) ? world.players : [];
    var ball = world.ball;
    var playerCfg = getPlayerConfig();
    var controlsCfg = getControlsConfig();

    ensurePlayerFields(player, playerCfg);

    // Hard-frozen phases (KICKOFF / SET_PIECE / FULLTIME): strictly no movement, kick, or tackle
    if (isHardFrozenPhase(world.phase)) {
      player.vx = 0;
      player.vy = 0;
      player.z = 0;
      player._action1Tracking = false;
      player._action1HoldTime = 0;
      player._tackleTimer = 0;
      player._kickTimer = 0;
      player.actionTimer = 0;
      setAnimState(player, 'idle', dt, false);
      return;
    }

    var moveX = 0;
    var moveY = 0;
    var action1Held = false;
    var action1Pressed = false;
    var action1Released = false;

    if (cmd) {
      moveX = typeof cmd.moveX === 'number' && Number.isFinite(cmd.moveX) ? cmd.moveX : 0;
      moveY = typeof cmd.moveY === 'number' && Number.isFinite(cmd.moveY) ? cmd.moveY : 0;
      action1Held = Boolean(cmd.action1Held);
      action1Pressed = Boolean(cmd.action1Pressed);
      action1Released = Boolean(cmd.action1Released);
    }

    var magSq = moveX * moveX + moveY * moveY;
    if (magSq > 1) {
      var invMag = 1 / Math.sqrt(magSq);
      moveX *= invMag;
      moveY *= invMag;
    }
    var hasMoveInput = magSq > 0.0001;

    // GOAL_CELEBRATION: allow slow free running for celebration, forbid kick/tackle/pickup
    if (isCelebrationPhase(world.phase)) {
      player._action1Tracking = false;
      player._action1HoldTime = 0;
      player._tackleTimer = 0;
      player._kickTimer = 0;
      player.actionTimer = 0;

      if (hasMoveInput) {
        var celebFacing = Math.atan2(moveY, moveX);
        var celebTurnAlpha = 1 - Math.exp(-12 * dt);
        player.facing = lerpAngle(player.facing, celebFacing, celebTurnAlpha);
      }
      var celebSpeed = playerCfg.baseSpeed * 0.55;
      var celebBlend = hasMoveInput ? playerCfg.accel : playerCfg.friction;
      var celebAlpha = 1 - Math.exp(-celebBlend * dt);
      player.vx += (moveX * celebSpeed - player.vx) * celebAlpha;
      player.vy += (moveY * celebSpeed - player.vy) * celebAlpha;
      if (!hasMoveInput && Math.abs(player.vx) < 0.8) player.vx = 0;
      if (!hasMoveInput && Math.abs(player.vy) < 0.8) player.vy = 0;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      player.z = 0;

      var celebSpeedNow = Math.hypot(player.vx, player.vy);
      setAnimState(player, celebSpeedNow > 15 ? 'run' : 'idle', dt, false);
      return;
    }

    var isP1Controlled = world.controlledPlayerId === player.id;
    var isP2Controlled = world.mode === '2P_VS_2P' && world.controlledPlayerIdP2 === player.id;

    // Action 2: STRICTLY reserved for equipped star skills via FAS.SkillSystem (no ordinary burst sprint!)
    if (FAS.SkillSystem && typeof FAS.SkillSystem.stepPlayerSkill === 'function') {
      FAS.SkillSystem.stepPlayerSkill(world, player, cmd, dt);
    }

    // Re-evaluate possession & stun AFTER star skill execution (a star skill may have shot or claimed the ball, or granted super armor)
    var hasBall = Boolean(ball && ball.ownerId === player.id);
    if (hasSuperArmor(player)) {
      player._stunTimer = 0;
    }
    var isStunned = player._stunTimer > 0 && !hasSuperArmor(player);

    // Action 1: Context-sensitive (with ball -> pass / charge shot; without ball -> tackle)
    // Goalkeeper holding the ball never triggers normal short-pass/charge-shot misfires; awaits GK punt
    if (hasBall && player.role === 'GK') {
      player._gkProtected = true;
      player._action1Tracking = false;
      player._action1HoldTime = 0;
    } else if (hasBall && !isStunned && player._tackleTimer <= 0) {
      if (action1Pressed) {
        player._action1Tracking = true;
        player._action1HoldTime = 0;
      }

      if (player._action1Tracking && action1Held) {
        player._action1HoldTime = Math.min(
          controlsCfg.maxChargeSec,
          player._action1HoldTime + dt
        );
      }

      if (action1Released && player._action1Tracking) {
        var holdSec = player._action1HoldTime;
        var kickAngle = hasMoveInput ? Math.atan2(moveY, moveX) : player.facing;
        player.facing = kickAngle;

        if (holdSec < controlsCfg.tapPassMaxSec) {
          // Master close-range pass (420..550 u/s, vz = 0) or quick dodge flick (360 u/s)
          var targetMate = findBestPassTarget(players, player, kickAngle);
          if (targetMate) {
            var rawDist = Math.hypot(targetMate.x - player.x, targetMate.y - player.y);
            var leadT = clamp(rawDist / 500, 0.08, 0.28);
            var aimPx = targetMate.x + (targetMate.vx || 0) * leadT;
            var aimPy = targetMate.y + (targetMate.vy || 0) * leadT;
            var passAngle = Math.atan2(aimPy - player.y, aimPx - player.x);
            var distNorm = clamp(
              (rawDist - PASS_MIN_DIST) / Math.max(1, PASS_MAX_DIST - PASS_MIN_DIST),
              0,
              1
            );
            var passSpeed = PASS_SPEED_MIN + distNorm * (PASS_SPEED_MAX - PASS_SPEED_MIN);

            player.facing = passAngle;
            kickBallSafe(
              ball,
              Math.cos(passAngle) * passSpeed,
              Math.sin(passAngle) * passSpeed,
              0,
              0,
              passAngle,
              player.id,
              0.16
            );

            ball.lastTouchTeam = player.team;
            incStat(world, player.team, 'passes');
            emitEvent(world, {
              type: 'pass',
              x: ball.x,
              y: ball.y,
              z: ball.z || 0,
              power: clamp(passSpeed / PASS_SPEED_MAX, 0.3, 1),
              team: player.team,
              playerId: player.id
            });

            player._kickTimer = 0.24;
            setAnimState(player, 'kick', dt, true);

            player._action1Tracking = false;
            player._action1HoldTime = 0;

            if (isP1Controlled && targetMate.role !== 'GK') {
              world.controlledPlayerId = targetMate.id;
              world._switchDebounce = 0.45;
            } else if (isP2Controlled && targetMate.role !== 'GK') {
              world.controlledPlayerIdP2 = targetMate.id;
              world._switchDebounceP2 = 0.45;
            }
            hasBall = false;
          } else {
            // Small dodge flick to evade incoming tackles (~360 u/s, vz = 0)
            kickBallSafe(
              ball,
              Math.cos(kickAngle) * FLICK_SPEED,
              Math.sin(kickAngle) * FLICK_SPEED,
              0,
              0,
              kickAngle,
              player.id,
              0.2
            );
            ball.lastTouchTeam = player.team;
            incStat(world, player.team, 'passes');
            emitEvent(world, {
              type: 'pass',
              x: ball.x,
              y: ball.y,
              z: ball.z || 0,
              power: 0.45,
              team: player.team,
              playerId: player.id
            });
            player._kickTimer = 0.22;
            setAnimState(player, 'kick', dt, true);
            player._action1Tracking = false;
            player._action1HoldTime = 0;
            hasBall = false;
          }
        } else {
          // Calibrated ordinary player charged shot: 560..820 u/s, vz 65..165
          var chargeSpan = Math.max(0.1, controlsCfg.maxChargeSec - controlsCfg.tapPassMaxSec);
          var shotCharge = clamp((holdSec - controlsCfg.tapPassMaxSec) / chargeSpan, 0, 1);
          var shotSpeed = SHOT_SPEED_MIN + shotCharge * (SHOT_SPEED_MAX - SHOT_SPEED_MIN);
          var shotVz = SHOT_VZ_MIN + shotCharge * (SHOT_VZ_MAX - SHOT_VZ_MIN);

          var dirX = Math.cos(kickAngle);
          var dirY = Math.sin(kickAngle);
          var cross = Math.cos(player.facing) * moveY - Math.sin(player.facing) * moveX;
          var shotSpin;
          if (Math.abs(cross) > 0.08) {
            shotSpin = clamp(cross * (0.9 + shotCharge * 1.1), -1.8, 1.8);
          } else {
            var subtleSign = dirY >= 0 ? -1 : 1;
            shotSpin = subtleSign * (0.25 + shotCharge * 0.35);
          }

          kickBallSafe(
            ball,
            dirX * shotSpeed,
            dirY * shotSpeed,
            shotVz,
            shotSpin,
            kickAngle,
            player.id,
            0.24
          );
          ball.lastTouchTeam = player.team;
          incStat(world, player.team, 'shots');
          emitEvent(world, {
            type: 'shot',
            x: ball.x,
            y: ball.y,
            z: ball.z || 0,
            power: shotCharge,
            team: player.team,
            playerId: player.id
          });

          player._kickTimer = 0.28;
          setAnimState(player, 'kick', dt, true);
          if (isP1Controlled || isP2Controlled) {
            world._lastShotPower = shotCharge;
            world._lastShotTick = world.tick || 0;
          }
          player._action1Tracking = false;
          player._action1HoldTime = 0;
          hasBall = false;
        }
      }
    } else {
      player._action1Tracking = false;
      player._action1HoldTime = 0;

      // Without ball: pressing action1 triggers slide tackle / steal
      if (
        action1Pressed &&
        !isStunned &&
        player._tackleTimer <= 0 &&
        player._tackleCooldown <= 0
      ) {
        if (hasMoveInput) {
          player.facing = Math.atan2(moveY, moveX);
        }
        player.vx = Math.cos(player.facing) * controlsCfg.tackleSpeed;
        player.vy = Math.sin(player.facing) * controlsCfg.tackleSpeed;
        player._tackleTimer = controlsCfg.tackleDuration;
        player._tackleCooldown = controlsCfg.tackleCooldown;
        player._tackleHitDone = false;
        player._kickTimer = 0;
        incStat(world, player.team, 'tackles');
        emitEvent(world, {
          type: 'tackle',
          x: player.x,
          y: player.y,
          z: 0,
          power: 0.7,
          team: player.team,
          playerId: player.id
        });
        setAnimState(player, 'tackle', dt, true);
      }
    }

    // Movement & turning (uniform ordinary speed + safe skill/slow multipliers)
    var isCharging =
      hasBall &&
      player._action1Tracking &&
      player._action1HoldTime >= controlsCfg.tapPassMaxSec;

    if (player._tackleTimer > 0) {
      var elapsedTackle = controlsCfg.tackleDuration - player._tackleTimer;
      var tackleDecayRate = elapsedTackle > controlsCfg.tackleDuration * 0.78 ? 4.5 : 1.9;
      var slideDecay = Math.exp(-tackleDecayRate * dt);
      player.vx *= slideDecay;
      player.vy *= slideDecay;
      player.x += player.vx * dt;
      player.y += player.vy * dt;

      resolveTackleHits(world, player, ball, players);
    } else if (isStunned) {
      var stunDecay = Math.exp(-9.0 * dt);
      player.vx *= stunDecay;
      player.vy *= stunDecay;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
    } else {
      if (hasMoveInput) {
        var desiredFacing = Math.atan2(moveY, moveX);
        var turnAlpha = 1 - Math.exp(-16 * dt);
        player.facing = lerpAngle(player.facing, desiredFacing, turnAlpha);
      }

      var targetSpeed = playerCfg.baseSpeed;
      if (typeof player._skillSpeedMult === 'number' && Number.isFinite(player._skillSpeedMult) && player._skillSpeedMult > 0) {
        targetSpeed *= clamp(player._skillSpeedMult, MIN_SLOW_MULT, MAX_SKILL_SPEED_MULT);
      }
      // Apply active slow debuff (e.g. Big Fat Fish water ring / Stinky Penguin ice trail) unless super-armored
      if (player._slowTimer > 0 && !hasSuperArmor(player)) {
        var slowMult = clamp(player._slowFactor || 1, MIN_SLOW_MULT, 1);
        targetSpeed *= slowMult;
      }
      if (hasBall) {
        targetSpeed *= 0.96;
      }
      if (isCharging) {
        targetSpeed *= 0.72;
      }

      var targetVx = moveX * targetSpeed;
      var targetVy = moveY * targetSpeed;
      var blendRate = hasMoveInput ? playerCfg.accel : playerCfg.friction;
      var moveAlpha = 1 - Math.exp(-blendRate * dt);

      player.vx += (targetVx - player.vx) * moveAlpha;
      player.vy += (targetVy - player.vy) * moveAlpha;

      if (!hasMoveInput && Math.abs(player.vx) < 0.8) player.vx = 0;
      if (!hasMoveInput && Math.abs(player.vy) < 0.8) player.vy = 0;

      player.x += player.vx * dt;
      player.y += player.vy * dt;
    }
    player.z = 0;
    if (typeof player.vz === 'number') player.vz = 0;

    // Auto-dribble pickup for loose low ball (GK gets slightly wider catch reach & hold protection)
    var maxPickupZ = player.role === 'GK' ? 42 : 28;
    if (
      ball &&
      !ball.ownerId &&
      !isStunned &&
      player._tackleTimer <= 0 &&
      (ball.z || 0) < maxPickupZ
    ) {
      var canPickupNow = ball.pickupCooldown <= 0 || ball.lastKickerId !== player.id;
      if (canPickupNow) {
        var interceptBonus = typeof player._interceptRadiusBonus === 'number' && Number.isFinite(player._interceptRadiusBonus)
          ? Math.max(0, player._interceptRadiusBonus)
          : 0;
        var pickupRadius = (player.role === 'GK' ? 36 : 30) + interceptBonus * 0.5;
        var distToBall = Math.hypot(ball.x - player.x, ball.y - player.y);
        if (distToBall < pickupRadius) {
          var incomingBallSpeed = Math.hypot(ball.vx || 0, ball.vy || 0);
          var wasOpponentShot = Boolean(
            player.role === 'GK' &&
            ball.lastTouchTeam &&
            ball.lastTouchTeam !== player.team &&
            incomingBallSpeed > 140
          );
          ball.ownerId = player.id;
          ball.lastKickerId = null;
          ball.lastTouchPlayerId = player.id;
          ball.lastTouchTeam = player.team;
          if (player.role === 'GK') {
            player._gkProtected = true;
            player._action1Tracking = false;
            player._action1HoldTime = 0;
          }
          player._stealProtectTimer = Math.max(
            player._stealProtectTimer || 0,
            player.role === 'GK' ? 0.55 : STEAL_PROTECT_SEC
          );
          if (wasOpponentShot) {
            emitEvent(world, {
              type: 'save',
              x: ball.x,
              y: ball.y,
              z: ball.z || 0,
              power: clamp(incomingBallSpeed / 800, 0.25, 1),
              team: player.team,
              playerId: player.id
            });
          }
          hasBall = true;
        }
      }
    }

    // Update animation state & actionTimer
    player.actionTimer = Math.max(player._kickTimer, player._tackleTimer);
    if (player._tackleTimer > 0) {
      setAnimState(player, 'tackle', dt, false);
    } else if (player._kickTimer > 0) {
      setAnimState(player, 'kick', dt, false);
    } else if (player._starSkillActive && player.animState === 'skill') {
      setAnimState(player, 'skill', dt, false);
    } else {
      var speedNow = Math.hypot(player.vx, player.vy);
      if (speedNow > 18) {
        setAnimState(player, 'run', dt, false);
      } else {
        setAnimState(player, 'idle', dt, false);
      }
    }
  }

  /**
   * Main player simulation step for one fixed tick.
   * Accepts an array of InputCommands containing both human and AI player commands.
   */
  function step(world, commands, dt) {
    if (!world) return null;

    var players = Array.isArray(world.players) ? world.players : [];
    var ball = world.ball;
    var playerCfg = getPlayerConfig();
    var controlsCfg = getControlsConfig();

    if (typeof world._switchDebounce !== 'number' || !Number.isFinite(world._switchDebounce)) {
      world._switchDebounce = 0;
    }
    if (world._switchDebounce > 0) {
      world._switchDebounce = Math.max(0, world._switchDebounce - dt);
    }
    if (typeof world._switchDebounceP2 !== 'number' || !Number.isFinite(world._switchDebounceP2)) {
      world._switchDebounceP2 = 0;
    }
    if (world._switchDebounceP2 > 0) {
      world._switchDebounceP2 = Math.max(0, world._switchDebounceP2 - dt);
    }
    if (typeof world._a1DoubleTapTimerP1 !== 'number' || !Number.isFinite(world._a1DoubleTapTimerP1)) {
      world._a1DoubleTapTimerP1 = 0;
    }
    if (world._a1DoubleTapTimerP1 > 0) {
      world._a1DoubleTapTimerP1 = Math.max(0, world._a1DoubleTapTimerP1 - dt);
    }
    if (typeof world._a1DoubleTapTimerP2 !== 'number' || !Number.isFinite(world._a1DoubleTapTimerP2)) {
      world._a1DoubleTapTimerP2 = 0;
    }
    if (world._a1DoubleTapTimerP2 > 0) {
      world._a1DoubleTapTimerP2 = Math.max(0, world._a1DoubleTapTimerP2 - dt);
    }

    if (ball) {
      if (typeof ball.pickupCooldown !== 'number' || !Number.isFinite(ball.pickupCooldown)) {
        ball.pickupCooldown = 0;
      }
      if (ball.pickupCooldown > 0) {
        ball.pickupCooldown = Math.max(0, ball.pickupCooldown - dt);
      }
    }

    // 1. Ensure player fields, GK protection flag & tick all timers
    for (var i = 0; i < players.length; i++) {
      var pl = players[i];
      if (!pl) continue;
      ensurePlayerFields(pl, playerCfg);
      pl._gkProtected = Boolean(ball && ball.ownerId === pl.id && pl.role === 'GK');
      tickPlayerTimers(pl, dt);
    }

    var controlled = findPlayerById(players, world.controlledPlayerId);
    if (!controlled && players.length > 0) {
      controlled = players[0];
      world.controlledPlayerId = controlled.id;
    }

    if (!controlled) {
      world.hudState = {
        hasBall: false,
        hasStarSkill: false,
        starSkillName: '',
        starSkillCooldown: 0,
        starSkillMaxCooldown: 0,
        starSkillActive: false,
        starSkillLabel: '',
        chargeRatio: 0,
        isCharging: false,
        passTargetId: null,
        aimAngle: 0,
        action1Cooldown: 0,
        action1MaxCooldown: controlsCfg.tackleCooldown,
        action2Cooldown: 0,
        action2MaxCooldown: 0,
        action2Active: false,
        lastShotPower: world._lastShotPower || 0,
        lastShotTick: typeof world._lastShotTick === 'number' ? world._lastShotTick : -1
      };
      return null;
    }

    var prevControlledP1 = world.controlledPlayerId;
    var prevControlledP2 = world.mode === '2P_VS_2P' ? world.controlledPlayerIdP2 : null;

    // 2. Smart auto-switch when defending / chasing loose ball (only in live play)
    if (!isHardFrozenPhase(world.phase) && !isCelebrationPhase(world.phase)) {
      controlled = maybeAutoSwitchForSlot(world, players, controlled, ball, 'controlledPlayerId', '_switchDebounce');
      if (world.mode === '2P_VS_2P') {
        var controlledP2 = findPlayerById(players, world.controlledPlayerIdP2);
        if (!controlledP2) {
          for (var k = 0; k < players.length; k++) {
            if (players[k] && players[k].team === 'red' && players[k].role !== 'GK') {
              controlledP2 = players[k];
              world.controlledPlayerIdP2 = controlledP2.id;
              break;
            }
          }
        }
        if (controlledP2) {
          maybeAutoSwitchForSlot(world, players, controlledP2, ball, 'controlledPlayerIdP2', '_switchDebounceP2');
        }
      }
    }

    // 3. Build unified command map (human + AI share identical execution path)
    var cmdByPlayerId = buildCommandMap(commands, world, prevControlledP1, prevControlledP2);

    // 3.5 Off-ball double-tap Action 1 manual switch (P1 & P2)
    if (isHardFrozenPhase(world.phase) || isCelebrationPhase(world.phase)) {
      world._a1DoubleTapTimerP1 = 0;
      world._a1DoubleTapTimerP2 = 0;
    } else {
      controlled = handleManualDoubleTapSwitch(
        world,
        players,
        ball,
        cmdByPlayerId,
        'controlledPlayerId',
        '_switchDebounce',
        '_a1DoubleTapTimerP1'
      ) || controlled;

      if (world.mode === '2P_VS_2P') {
        handleManualDoubleTapSwitch(
          world,
          players,
          ball,
          cmdByPlayerId,
          'controlledPlayerIdP2',
          '_switchDebounceP2',
          '_a1DoubleTapTimerP2'
        );
      } else {
        world._a1DoubleTapTimerP2 = 0;
      }
    }

    var humanCmd = cmdByPlayerId[controlled.id] || null;

    // 4. Execute every player through stepSinglePlayer
    for (var j = 0; j < players.length; j++) {
      var p = players[j];
      if (!p) continue;
      var pCmd = cmdByPlayerId[p.id] || null;
      stepSinglePlayer(world, p, pCmd, dt);
      p.z = 0; // Iron law post-step guard
    }

    // 4.5 Goalkeeper holding-ball absolute protection & 52px soft enemy repulsion
    enforceGoalkeeperProtection(world, players, ball);

    // Clear double-tap timers if controlled player gained possession during this tick
    if (ball && ball.ownerId) {
      if (ball.ownerId === world.controlledPlayerId) {
        world._a1DoubleTapTimerP1 = 0;
      }
      if (world.mode === '2P_VS_2P' && ball.ownerId === world.controlledPlayerIdP2) {
        world._a1DoubleTapTimerP2 = 0;
      }
    }

    // 5. Compute read-only world.hudState for indicatorRenderer & HUD
    var activeCtrl = findPlayerById(players, world.controlledPlayerId) || controlled;
    var activeHasBall = Boolean(ball && ball.ownerId === activeCtrl.id);
    var aimAngle = activeCtrl.facing;
    if (humanCmd) {
      var hmX = typeof humanCmd.moveX === 'number' && Number.isFinite(humanCmd.moveX) ? humanCmd.moveX : 0;
      var hmY = typeof humanCmd.moveY === 'number' && Number.isFinite(humanCmd.moveY) ? humanCmd.moveY : 0;
      if (hmX * hmX + hmY * hmY > 0.0001) {
        aimAngle = Math.atan2(hmY, hmX);
      }
    }
    var passTarget = activeHasBall ? findBestPassTarget(players, activeCtrl, aimAngle) : null;

    var chargeSpanNow = Math.max(0.1, controlsCfg.maxChargeSec - controlsCfg.tapPassMaxSec);
    var activeCharging =
      activeHasBall &&
      activeCtrl._action1Tracking &&
      activeCtrl._action1HoldTime >= controlsCfg.tapPassMaxSec;
    var activeChargeRatio = activeCharging
      ? clamp((activeCtrl._action1HoldTime - controlsCfg.tapPassMaxSec) / chargeSpanNow, 0, 1)
      : 0;

    var skillHud = (FAS.SkillSystem && typeof FAS.SkillSystem.getHudInfo === 'function')
      ? FAS.SkillSystem.getHudInfo(activeCtrl)
      : {
          hasStarSkill: hasEquippedStarSkill(activeCtrl),
          starSkillName: activeCtrl && activeCtrl.starSkill ? (activeCtrl.starSkill.name || activeCtrl.starSkill.label || '') : '',
          starSkillCooldown: activeCtrl && typeof activeCtrl._starSkillCooldown === 'number' ? activeCtrl._starSkillCooldown : 0,
          starSkillMaxCooldown: activeCtrl && typeof activeCtrl._starSkillMaxCooldown === 'number' ? activeCtrl._starSkillMaxCooldown : 0,
          starSkillActive: Boolean(activeCtrl && activeCtrl._starSkillActive)
        };

    world.hudState = {
      hasBall: activeHasBall,
      hasStarSkill: skillHud.hasStarSkill,
      starSkillName: skillHud.starSkillName,
      starSkillCooldown: skillHud.starSkillCooldown,
      starSkillMaxCooldown: skillHud.starSkillMaxCooldown,
      starSkillActive: skillHud.starSkillActive,
      starSkillLabel: skillHud.starSkillLabel || skillHud.starSkillName,
      chargeRatio: activeChargeRatio,
      isCharging: activeCharging,
      passTargetId: passTarget ? passTarget.id : null,
      aimAngle: aimAngle,
      action1Cooldown: activeCtrl._tackleCooldown,
      action1MaxCooldown: controlsCfg.tackleCooldown,
      action2Cooldown: skillHud.starSkillCooldown,
      action2MaxCooldown: skillHud.starSkillMaxCooldown,
      action2Active: skillHud.starSkillActive,
      lastShotPower: world._lastShotPower || 0,
      lastShotTick: typeof world._lastShotTick === 'number' ? world._lastShotTick : -1
    };

    return activeCtrl;
  }

  /**
   * Update _gkProtected flags and softly push enemy players outside 52px of a ball-holding GK.
   */
  function enforceGoalkeeperProtection(world, players, ball) {
    if (!Array.isArray(players)) return;
    var gkOwner = null;
    var ownerId = ball && ball.ownerId ? ball.ownerId : null;

    for (var i = 0; i < players.length; i++) {
      var pl = players[i];
      if (!pl) continue;
      var isProtectedGk = Boolean(ownerId && pl.id === ownerId && pl.role === 'GK');
      pl._gkProtected = isProtectedGk;
      if (isProtectedGk) {
        gkOwner = pl;
      }
    }

    if (!gkOwner) return;

    var MIN_DIST = 52;
    var pitch = (world && world.pitch) || (FAS.Config && FAS.Config.PITCH) || null;
    var maxW = pitch && typeof pitch.width === 'number' ? pitch.width : 3600;
    var maxH = pitch && typeof pitch.height === 'number' ? pitch.height : 1600;

    for (var j = 0; j < players.length; j++) {
      var opp = players[j];
      if (!opp || opp.team === gkOwner.team) continue;
      var dx = opp.x - gkOwner.x;
      var dy = opp.y - gkOwner.y;
      var dist = Math.hypot(dx, dy);
      if (dist < MIN_DIST) {
        var nx;
        var ny;
        if (dist > 0.001) {
          nx = dx / dist;
          ny = dy / dist;
        } else {
          nx = gkOwner.team === 'blue' ? 1 : -1;
          ny = 0;
        }
        opp.x = clamp(gkOwner.x + nx * MIN_DIST, 16, maxW - 16);
        opp.y = clamp(gkOwner.y + ny * MIN_DIST, 16, maxH - 16);
        var inwardVel = (opp.vx || 0) * nx + (opp.vy || 0) * ny;
        if (inwardVel < 0) {
          opp.vx -= inwardVel * nx;
          opp.vy -= inwardVel * ny;
        }
      }
    }
  }

  /**
   * Dedicated high-arc punt launcher for a ball-holding goalkeeper.
   */
  function launchGoalkeeperPunt(world, gk, targetX, targetY) {
    if (!world || !world.ball || !gk || gk.role !== 'GK') return false;
    var ball = world.ball;
    if (ball.ownerId !== gk.id) return false;

    var pitch = world.pitch || (FAS.Config && FAS.Config.PITCH) || {};
    var w = pitch.width || 3600;
    var h = pitch.height || 1600;
    var midX = w * 0.5;
    var isBlue = gk.team === 'blue';
    var tx = typeof targetX === 'number' && Number.isFinite(targetX)
      ? targetX
      : (isBlue ? midX - 180 : midX + 180);
    var ty = typeof targetY === 'number' && Number.isFinite(targetY)
      ? targetY
      : h * 0.5;
    tx = isBlue ? clamp(tx, 420, midX - 60) : clamp(tx, midX + 60, w - 420);
    ty = clamp(ty, 160, h - 160);

    var physConst = (FAS.Physics && FAS.Physics.CONSTANTS) || {};
    var gravity = typeof physConst.GRAVITY === 'number' && physConst.GRAVITY > 0 ? physConst.GRAVITY : 980;
    var airDrag = typeof physConst.AIR_DRAG_EXP === 'number' && physConst.AIR_DRAG_EXP >= 0 ? physConst.AIR_DRAG_EXP : 0.52;
    var puntAngle = Math.atan2(ty - gk.y, tx - gk.x);
    var dx = tx - (gk.x + Math.cos(puntAngle) * 18);
    var dy = ty - (gk.y + Math.sin(puntAngle) * 18);
    var dist = Math.hypot(dx, dy);
    var flightTime = clamp(0.88 + dist / 4600, 0.88, 1.09);
    var dragIntegral = airDrag > 0.0001 ? (1 - Math.exp(-airDrag * flightTime)) / airDrag : flightTime;
    var vx = dx / dragIntegral;
    var vy = dy / dragIntegral;
    var vz = 0.5 * gravity * flightTime;

    ball.x = gk.x + Math.cos(puntAngle) * 18;
    ball.y = gk.y + Math.sin(puntAngle) * 18;
    ball.z = 2;
    kickBallSafe(ball, vx, vy, vz, 0, puntAngle, gk.id, 0.24);
    ball.lastTouchTeam = gk.team;
    gk.facing = puntAngle;
    gk._gkProtected = false;
    gk._kickTimer = 0.24;
    emitEvent(world, {
      type: 'gk_punt',
      x: gk.x,
      y: gk.y,
      z: 0,
      power: 1.0,
      team: gk.team,
      playerId: gk.id
    });
    return true;
  }

  FAS.PlayerSim = {
    step: step,
    stepSinglePlayer: stepSinglePlayer,
    syncDribble: syncDribble,
    findBestPassTarget: findBestPassTarget,
    enforceGoalkeeperProtection: enforceGoalkeeperProtection,
    launchGoalkeeperPunt: launchGoalkeeperPunt
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
