(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  function clonePitchConfig(pitch) {
    return {
      width: pitch.width,
      height: pitch.height,
      margin: pitch.margin,
      goalWidth: pitch.goalWidth,
      goalDepth: pitch.goalDepth,
      goalHeight: pitch.goalHeight,
      penaltyWidth: pitch.penaltyWidth,
      penaltyHeight: pitch.penaltyHeight,
      goalAreaWidth: pitch.goalAreaWidth,
      goalAreaHeight: pitch.goalAreaHeight,
      centerRadius: pitch.centerRadius,
      penaltySpotDist: pitch.penaltySpotDist
    };
  }

  function findPlayerById(players, id) {
    if (!Array.isArray(players) || !id) return null;
    for (var i = 0; i < players.length; i++) {
      if (players[i] && players[i].id === id) return players[i];
    }
    return null;
  }

  /**
   * Pure world-state factory for deterministic simulation.
   */
  function createWorld(seed) {
    var config = FAS.Config || {};
    var pitchCfg = config.PITCH || {
      width: 2600,
      height: 1600,
      margin: 320,
      goalWidth: 260,
      goalDepth: 90,
      goalHeight: 95,
      penaltyWidth: 360,
      penaltyHeight: 720,
      goalAreaWidth: 130,
      goalAreaHeight: 380,
      centerRadius: 210,
      penaltySpotDist: 250
    };
    var pitch = clonePitchConfig(pitchCfg);
    var ballRadius = (config.BALL && config.BALL.radius) || 11.5;
    var defaultSeed = typeof config.DEFAULT_SEED === 'number' ? config.DEFAULT_SEED : 20261223;
    var normalizedSeed = (typeof seed === 'number' && Number.isFinite(seed) ? seed : defaultSeed) >>> 0;

    var centerX = pitch.width * 0.5;
    var centerY = pitch.height * 0.5;

    var players = [];
    if (FAS.Roster && typeof FAS.Roster.createTeamPlayers === 'function') {
      var blueTeam = FAS.Roster.createTeamPlayers('blue', pitch);
      var redTeam = FAS.Roster.createTeamPlayers('red', pitch);
      if (Array.isArray(blueTeam)) {
        players = players.concat(blueTeam);
      }
      if (Array.isArray(redTeam)) {
        players = players.concat(redTeam);
      }
    }

    var controlledPlayerId = 'blue_3';
    var controlled = findPlayerById(players, controlledPlayerId);
    var focusX = controlled ? controlled.x * 0.65 + centerX * 0.35 : centerX;
    var focusY = controlled ? controlled.y * 0.65 + centerY * 0.35 : centerY;

    return {
      seed: normalizedSeed,
      tick: 0,
      phase: 'SANDBOX_PITCH',
      pitch: pitch,
      ball: {
        x: centerX,
        y: centerY,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: ballRadius,
        spin: 0,
        rollAngle: 0,
        rollX: 0,
        rollY: 0,
        heading: 0,
        ownerId: null,
        pickupCooldown: 0
      },
      players: players,
      controlledPlayerId: controlledPlayerId,
      focusPoint: {
        x: focusX,
        y: focusY,
        vx: 0,
        vy: 0
      },
      score: {
        blue: 0,
        red: 0
      }
    };
  }

  FAS.State = {
    createWorld: createWorld
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
