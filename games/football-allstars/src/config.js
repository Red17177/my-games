(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  FAS.Config = {
    PITCH: {
      width: 3600,
      height: 1600,
      margin: 320,
      goalWidth: 260,
      goalDepth: 90,
      goalHeight: 95,
      penaltyWidth: 420,
      penaltyHeight: 720,
      goalAreaWidth: 150,
      goalAreaHeight: 380,
      centerRadius: 210,
      penaltySpotDist: 290
    },
    PROJECTION: {
      zScale: 0.85
    },
    SIM: {
      fixedDt: 1 / 60,
      maxFrameDt: 0.05
    },
    MATCH: {
      teamSize: 4,
      halfDurationSec: 180
    },
    BALL: {
      radius: 11.5
    },
    PLAYER: {
      radius: 16,
      visualHeight: 46,
      baseSpeed: 245,
      sprintSpeed: 365,
      accel: 14,
      friction: 10,
      dribbleDist: 23
    },
    CONTROLS: {
      tapPassMaxSec: 0.22,
      maxChargeSec: 1.05,
      tackleCooldown: 1.1,
      tackleDuration: 0.32,
      tackleSpeed: 540,
      burstCooldown: 4.2,
      burstDuration: 1.15,
      burstSpeedMult: 1.48
    },
    FREEROAM: {
      moveSpeed: 580,
      sprintSpeed: 950,
      accelRate: 12,
      decelRate: 10
    },
    DEFAULT_SEED: 20261223
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
