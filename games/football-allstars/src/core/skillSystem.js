(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  /**
   * Pure all-star active skill system (ZERO DOM / Canvas).
   * Unified contract across all 14+ stars:
   * - Resolves skill from player.starSkill || player.skills.skill2
   * - Supports trigger || execute || onTrigger with dual (api + cmd) context
   * - Supports continuous per-frame update || onUpdate AND active-window onTick
   * - Enforces player.z = 0 before and after every skill hook (NO jumping)
   */

  var DEFAULT_COOLDOWN_SEC = 7.5;

  function clamp(v, min, max) {
    if (v < min) return min;
    if (v > max) return max;
    return v;
  }

  function isFrozenOrCelebrationPhase(phase) {
    return (
      phase === 'KICKOFF' ||
      phase === 'SET_PIECE' ||
      phase === 'FULLTIME' ||
      phase === 'GOAL_CELEBRATION'
    );
  }

  function resolvePlayerSkill(player) {
    if (!player) return null;
    if (player.starSkill && typeof player.starSkill === 'object') {
      return player.starSkill;
    }
    if (player.skills && player.skills.skill2 && typeof player.skills.skill2 === 'object') {
      // Backfill player.starSkill so HUD, renderer, and playerSim see a single source of truth
      player.starSkill = player.skills.skill2;
      return player.starSkill;
    }
    // Ensure every generic outfield player automatically receives generic_sprint on the unified skill pipeline
    if (!player.starId && player.role !== 'GK' && FAS.GenericRig && typeof FAS.GenericRig.createGenericSprintSkill === 'function') {
      player.starSkill = FAS.GenericRig.createGenericSprintSkill();
      return player.starSkill;
    }
    return null;
  }

  function resolveMaxCooldown(skill) {
    if (!skill) return 0;
    if (typeof skill.maxCooldown === 'number' && Number.isFinite(skill.maxCooldown) && skill.maxCooldown > 0) {
      return skill.maxCooldown;
    }
    if (typeof skill.cooldownSec === 'number' && Number.isFinite(skill.cooldownSec) && skill.cooldownSec > 0) {
      return skill.cooldownSec;
    }
    if (typeof skill.cooldown === 'number' && Number.isFinite(skill.cooldown) && skill.cooldown > 0) {
      return skill.cooldown;
    }
    return DEFAULT_COOLDOWN_SEC;
  }

  function resolveDuration(skill) {
    if (!skill) return 0;
    if (typeof skill.duration === 'number' && Number.isFinite(skill.duration) && skill.duration > 0) {
      return skill.duration;
    }
    return 0;
  }

  function resolveSkillName(skill) {
    if (!skill) return '';
    if (typeof skill.name === 'string' && skill.name.trim()) return skill.name.trim();
    if (typeof skill.label === 'string' && skill.label.trim()) return skill.label.trim();
    return '专属技';
  }

  function resolveTriggerFn(skill) {
    if (!skill) return null;
    if (typeof skill.trigger === 'function') return skill.trigger;
    if (typeof skill.execute === 'function') return skill.execute;
    if (typeof skill.onTrigger === 'function') return skill.onTrigger;
    return null;
  }

  function resolveContinuousUpdateFn(skill) {
    if (!skill) return null;
    if (typeof skill.update === 'function') return skill.update;
    if (typeof skill.onUpdate === 'function') return skill.onUpdate;
    return null;
  }

  function fallbackKickBall(ball, vx, vy, vz, spin) {
    if (!ball) return;
    var svx = typeof vx === 'number' && Number.isFinite(vx) ? vx : 0;
    var svy = typeof vy === 'number' && Number.isFinite(vy) ? vy : 0;
    var svz = typeof vz === 'number' && Number.isFinite(vz) ? vz : 0;
    var sspin = typeof spin === 'number' && Number.isFinite(spin) ? spin : 0;
    var maxSpd = (FAS.Physics && FAS.Physics.CONSTANTS && FAS.Physics.CONSTANTS.MAX_BALL_HORIZ_SPEED) || 1020;
    var hSpd = Math.hypot(svx, svy);
    if (hSpd > maxSpd) {
      var scale = maxSpd / hSpd;
      svx *= scale;
      svy *= scale;
    }
    ball.vx = svx;
    ball.vy = svy;
    ball.vz = svz;
    ball.spin = sspin;
    if (ball.vz > 0 && ball.z < 0) ball.z = 0;
    ball.ownerId = null;
  }

  function createPushEvent(world) {
    if (FAS.Engine && typeof FAS.Engine.pushEvent === 'function') {
      return FAS.Engine.pushEvent;
    }
    return function fallbackPushEvent(evt) {
      if (!world || !evt || !evt.type) return null;
      if (!Array.isArray(world.frameEvents)) {
        world.frameEvents = [];
      }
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
      return normalized;
    };
  }

  /**
   * Build a dual-compatible 3rd argument for star skill triggers:
   * - Stars written as trigger(world, player, api) get .kickBall and .pushEvent
   * - Stars written as trigger(world, player, cmd, dt) get .moveX, .moveY, .aimX, .aimY, etc.
   */
  function buildTriggerContext(cmd, api) {
    var ctx = {
      kickBall: api.kickBall,
      pushEvent: api.pushEvent,
      api: api,
      cmd: cmd || null,
      moveX: 0,
      moveY: 0,
      aimX: 0,
      aimY: 0,
      action1Held: false,
      action1Pressed: false,
      action1Released: false,
      action2Pressed: true
    };
    if (cmd && typeof cmd === 'object') {
      for (var key in cmd) {
        if (Object.prototype.hasOwnProperty.call(cmd, key) && key !== 'kickBall' && key !== 'pushEvent') {
          ctx[key] = cmd[key];
        }
      }
    }
    return ctx;
  }

  /**
   * Keep persistent ice trails (e.g. Stinky Penguin) ticking even after glide duration finishes,
   * so ice patches decay naturally and apply slow to opponents stepping on them.
   */
  function tickPersistentIceTrail(world, player, dt) {
    if (!player || !Array.isArray(player._iceTrail) || player._iceTrail.length === 0) return;
    if (player._starSkillActive) return; // Already ticked inside skill.onTick during active glide

    for (var i = player._iceTrail.length - 1; i >= 0; i--) {
      var node = player._iceTrail[i];
      if (!node) {
        player._iceTrail.splice(i, 1);
        continue;
      }
      node.ttl = (typeof node.ttl === 'number' ? node.ttl : 0) - dt;
      if (node.ttl <= 0) {
        player._iceTrail.splice(i, 1);
      }
    }

    if (!world || !Array.isArray(world.players) || player._iceTrail.length === 0) return;

    for (var pIdx = 0; pIdx < world.players.length; pIdx++) {
      var opp = world.players[pIdx];
      if (!opp || opp.id === player.id || opp.team === player.team) continue;
      if (opp._superArmorTimer > 0) continue;

      var onIce = false;
      for (var tIdx = 0; tIdx < player._iceTrail.length; tIdx++) {
        var patch = player._iceTrail[tIdx];
        var dist = Math.hypot((opp.x || 0) - patch.x, (opp.y || 0) - patch.y);
        if (dist <= 34) {
          onIce = true;
          break;
        }
      }
      if (onIce) {
        opp._slowTimer = Math.max(opp._slowTimer || 0, 0.14);
        opp._slowFactor = Math.min(typeof opp._slowFactor === 'number' && opp._slowFactor > 0 ? opp._slowFactor : 1, 0.75);
        var damp = Math.pow(0.75, clamp(dt * 10, 0.12, 1.0));
        opp.vx = (opp.vx || 0) * damp;
        opp.vy = (opp.vy || 0) * damp;
      }
    }
  }

  function ensureSkillState(player) {
    if (!player) return;
    var skill = resolvePlayerSkill(player);
    if (!skill) {
      player._starSkillCooldown = 0;
      player._starSkillMaxCooldown = 0;
      player._starSkillActiveTimer = 0;
      player._starSkillDuration = 0;
      player._starSkillActive = false;
      return;
    }

    var maxCd = resolveMaxCooldown(skill);
    var dur = resolveDuration(skill);

    player._starSkillMaxCooldown = maxCd;
    player._starSkillDuration = dur;

    if (typeof player._starSkillCooldown !== 'number' || !Number.isFinite(player._starSkillCooldown)) {
      player._starSkillCooldown = 0;
    }
    if (typeof player._starSkillActiveTimer !== 'number' || !Number.isFinite(player._starSkillActiveTimer)) {
      player._starSkillActiveTimer = 0;
    }
    if (typeof player._starSkillActive !== 'boolean') {
      player._starSkillActive = player._starSkillActiveTimer > 0;
    }
  }

  function resetPlayerSkill(player) {
    if (!player) return;
    var skill = resolvePlayerSkill(player);
    player._starSkillCooldown = 0;
    player._starSkillMaxCooldown = skill ? resolveMaxCooldown(skill) : 0;
    player._starSkillActiveTimer = 0;
    player._starSkillDuration = skill ? resolveDuration(skill) : 0;
    player._starSkillActive = false;
    player._skillSpeedMult = 1;

    // Clear per-star legacy cooldown/effect fields so newly selected stars always start at 0 cooldown
    player._skill2Cooldown = 0;
    player.skillCooldown = 0;
    player._skillActiveTimer = 0;
    player._skillState = null;
    player._superArmorTimer = 0;
    player._slowTimer = 0;
    player.slowTimer = 0;
    player._slowFactor = 1;
    player.speedMultiplier = 1;
    player._waveTailSlowTimer = 0;
    player._interceptRadiusBonus = 0;
    player._tackleRadiusBonus = 0;
    player._examKingPredictTimer = 0;
    if (Array.isArray(player._iceTrail)) {
      player._iceTrail.length = 0;
    }
    if (player._haalandFx) {
      player._haalandFx.armorTimer = 0;
      player._haalandFx.surgeTimer = 0;
      player._haalandFx.cannonTimer = 0;
      player._haalandFx.lastTriggerTick = -99999;
    }
    if (player._kaneFx) {
      player._kaneFx.guideTimer = 0;
      player._kaneFx.guidePoints = null;
      player._kaneFx.positionTimer = 0;
      player._kaneFx.hasPocket = false;
      player._kaneFx.lastTriggerTick = -99999;
    }
    if (player._examKingFx) {
      player._examKingFx.lensGlintTimer = 0;
      player._examKingFx.parabolaTimer = 0;
      player._examKingFx.parabolaPoints = null;
      player._examKingFx.predictTimer = 0;
      player._examKingFx.lastTriggerTick = -99999;
    }
    if (player._naiwaFx) {
      player._naiwaFx.ringTimer = 0;
      player._naiwaFx.reboundTimer = 0;
      player._naiwaFx.hitIds = Object.create(null);
    }

    // Unconditionally zero skill.cooldown when skill defines a separate maxCooldown/cooldownSec capacity
    if (skill && ((typeof skill.maxCooldown === 'number' && skill.maxCooldown > 0) ||
      (typeof skill.cooldownSec === 'number' && skill.cooldownSec > 0))) {
      if (typeof skill.cooldown === 'number') {
        skill.cooldown = 0;
      }
      if (typeof skill._lastCastWorldTime === 'number') {
        skill._lastCastWorldTime = -999;
      }
    }
    if (skill && typeof skill.reset === 'function') {
      skill.reset(player);
    }
  }

  function getHudInfo(player) {
    var skill = resolvePlayerSkill(player);
    if (!player || !skill) {
      return {
        hasStarSkill: false,
        starSkillName: '',
        starSkillLabel: '',
        starSkillCooldown: 0,
        starSkillMaxCooldown: 0,
        starSkillActive: false
      };
    }

    ensureSkillState(player);
    var activeNow = Boolean(
      player._starSkillActive ||
      (player._skillActiveTimer && player._skillActiveTimer > 0) ||
      (player._superArmorTimer && player._superArmorTimer > 0)
    );
    var skillName = resolveSkillName(skill);
    var skillLabel = (typeof skill.label === 'string' && skill.label.trim()) ? skill.label.trim() : skillName;
    return {
      hasStarSkill: true,
      starSkillName: skillName,
      starSkillLabel: skillLabel,
      starSkillCooldown: Math.max(0, player._starSkillCooldown || 0),
      starSkillMaxCooldown: Math.max(0.01, player._starSkillMaxCooldown || DEFAULT_COOLDOWN_SEC),
      starSkillActive: activeNow
    };
  }

  /**
   * Step a single player's exclusive all-star skill cooldown, continuous update, active tick, and trigger.
   * @param {Object} world
   * @param {Object} player
   * @param {Object|null} cmd
   * @param {number} dt
   * @returns {boolean} true if skill was triggered on this tick
   */
  function stepPlayerSkill(world, player, cmd, dt) {
    if (!world || !player) return false;

    // Hard iron rule: no jumping ever
    player.z = 0;
    if (typeof player.vz === 'number') player.vz = 0;

    var skill = resolvePlayerSkill(player);
    if (!skill) {
      ensureSkillState(player);
      return false;
    }

    ensureSkillState(player);

    var safeDt = typeof dt === 'number' && Number.isFinite(dt) && dt > 0 ? dt : 0;
    var kickBallFn = (FAS.Physics && typeof FAS.Physics.kickBall === 'function')
      ? FAS.Physics.kickBall
      : fallbackKickBall;
    var pushEventFn = createPushEvent(world);
    var api = {
      kickBall: kickBallFn,
      pushEvent: pushEventFn
    };

    // 1. Tick cooldown
    if (player._starSkillCooldown > 0) {
      player._starSkillCooldown = Math.max(0, player._starSkillCooldown - safeDt);
    }

    // 2. Drive continuous per-frame update/onUpdate hook even outside activeTimer
    // (fixes Haaland super armor, Ronaldo knuckleball dip, Big Fat Fish water ring, Exam King predict, Messi glide)
    var updateFn = resolveContinuousUpdateFn(skill);
    if (updateFn && !isFrozenOrCelebrationPhase(world.phase)) {
      updateFn.call(skill, world, player, safeDt, api);
      player.z = 0;
      if (typeof player.vz === 'number') player.vz = 0;
    }

    // 3. Tick active skill duration & per-frame onTick hook
    if (player._starSkillActiveTimer > 0) {
      player._starSkillActiveTimer = Math.max(0, player._starSkillActiveTimer - safeDt);
      player._starSkillActive = true;

      if (typeof skill.onTick === 'function') {
        skill.onTick.call(skill, world, player, safeDt, api);
        player.z = 0;
        if (typeof player.vz === 'number') player.vz = 0;
      }

      if (player._starSkillActiveTimer <= 0) {
        player._starSkillActive = false;
        player._starSkillActiveTimer = 0;
        if (typeof skill.onEnd === 'function') {
          skill.onEnd.call(skill, world, player, api);
          player.z = 0;
          if (typeof player.vz === 'number') player.vz = 0;
        }
      }
    } else {
      player._starSkillActive = false;
    }

    // 4. Tick persistent ice trails after glide ends
    if (!isFrozenOrCelebrationPhase(world.phase)) {
      tickPersistentIceTrail(world, player, safeDt);
    }

    // 5. Trigger on Key 2 (action2Pressed) when ready and in live play
    var action2Pressed = Boolean(cmd && cmd.action2Pressed);
    if (!action2Pressed) return false;
    if (isFrozenOrCelebrationPhase(world.phase)) return false;
    if (player._stunTimer > 0 && !(player._superArmorTimer > 0)) return false;
    if (player._starSkillCooldown > 0) return false;

    var triggerFn = resolveTriggerFn(skill);
    if (!triggerFn) return false;

    // If skill tracks its own internal cooldown and SkillSystem says it is ready, clear stale residual
    if (typeof player._skill2Cooldown === 'number' && player._skill2Cooldown > 0) {
      player._skill2Cooldown = 0;
    }
    if (skill && ((typeof skill.maxCooldown === 'number' && skill.maxCooldown > 0) ||
      (typeof skill.cooldownSec === 'number' && skill.cooldownSec > 0))) {
      if (typeof skill.cooldown === 'number' && skill.cooldown > 0 && skill.cooldown < player._starSkillMaxCooldown) {
        skill.cooldown = 0;
      }
    }

    var hasBallBefore = Boolean(world.ball && world.ball.ownerId === player.id);
    var triggerCtx = buildTriggerContext(cmd, api);
    var triggerResult = triggerFn.call(skill, world, player, triggerCtx, safeDt);

    player.z = 0;
    if (typeof player.vz === 'number') player.vz = 0;

    // Allow skill trigger to explicitly cancel by returning false
    if (triggerResult === false) {
      return false;
    }

    player._starSkillCooldown = player._starSkillMaxCooldown;
    player._starSkillActiveTimer = player._starSkillDuration;
    player._starSkillActive = player._starSkillDuration > 0;

    var alreadyEmittedStarSkill = false;
    if (Array.isArray(world.frameEvents)) {
      var targetPlayerId = player.id || null;
      for (var fe = 0; fe < world.frameEvents.length; fe++) {
        var existingEvt = world.frameEvents[fe];
        if (existingEvt && existingEvt.type === 'star_skill' && existingEvt.playerId === targetPlayerId) {
          alreadyEmittedStarSkill = true;
          break;
        }
      }
    }

    if (!alreadyEmittedStarSkill) {
      pushEventFn({
        type: 'star_skill',
        starId: player.starId || player.id || null,
        skillId: skill.id || null,
        skillName: resolveSkillName(skill),
        x: typeof player.x === 'number' && Number.isFinite(player.x) ? player.x : 0,
        y: typeof player.y === 'number' && Number.isFinite(player.y) ? player.y : 0,
        z: 0,
        power: 1,
        team: player.team || null,
        playerId: player.id || null,
        hasBall: hasBallBefore
      });
    }

    return true;
  }

  FAS.SkillSystem = {
    stepPlayerSkill: stepPlayerSkill,
    ensureSkillState: ensureSkillState,
    resetPlayerSkill: resetPlayerSkill,
    getHudInfo: getHudInfo,
    resolvePlayerSkill: resolvePlayerSkill,
    resolveMaxCooldown: resolveMaxCooldown
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
