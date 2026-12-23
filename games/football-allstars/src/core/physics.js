(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  var GRAVITY = 980;
  var GROUND_Z_THRESHOLD = 0.5;
  var GROUND_FRICTION_EXP = 2.15;
  var GROUND_ROLL_DECEL = 68;
  var AIR_DRAG_EXP = 0.52;
  var BOUNCE_RESTITUTION = 0.58;
  var MIN_BOUNCE_VZ = 38;
  var MAGNUS_COEFF = 0.42;
  var MAGNUS_MIN_SPEED = 25;
  var MAGNUS_MAX_ACCEL = 900;
  var SPIN_DECAY_GROUND = 2.6;
  var SPIN_DECAY_AIR = 0.55;

  // Balance redline: cap horizontal ball launch & flight speed so no star can insta-score from own half
  var MAX_BALL_HORIZ_SPEED = 1020;

  var POST_RADIUS = 7;
  var POST_RESTITUTION = 0.78;
  var CROSSBAR_RADIUS = 6;
  var CROSSBAR_RESTITUTION = 0.74;
  var NET_DAMPING = 0.28;
  var WALL_RESTITUTION = 0.55;
  var DEFAULT_PLAYER_RADIUS = 16;

  function getPitchFallback() {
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

  function ensureBallFields(ball) {
    if (typeof ball.x !== 'number' || !Number.isFinite(ball.x)) ball.x = 0;
    if (typeof ball.y !== 'number' || !Number.isFinite(ball.y)) ball.y = 0;
    if (typeof ball.z !== 'number' || !Number.isFinite(ball.z)) ball.z = 0;
    if (typeof ball.vx !== 'number' || !Number.isFinite(ball.vx)) ball.vx = 0;
    if (typeof ball.vy !== 'number' || !Number.isFinite(ball.vy)) ball.vy = 0;
    if (typeof ball.vz !== 'number' || !Number.isFinite(ball.vz)) ball.vz = 0;
    if (typeof ball.radius !== 'number' || !Number.isFinite(ball.radius)) {
      ball.radius = (FAS.Config && FAS.Config.BALL && FAS.Config.BALL.radius) || 11.5;
    }
    if (typeof ball.spin !== 'number' || !Number.isFinite(ball.spin)) ball.spin = 0;
    if (typeof ball.rollAngle !== 'number' || !Number.isFinite(ball.rollAngle)) ball.rollAngle = 0;
    if (typeof ball.rollX !== 'number' || !Number.isFinite(ball.rollX)) ball.rollX = 0;
    if (typeof ball.rollY !== 'number' || !Number.isFinite(ball.rollY)) ball.rollY = 0;
  }

  function clampBallHorizontalSpeed(ball) {
    if (!ball) return;
    var hSpeed = Math.hypot(ball.vx, ball.vy);
    if (hSpeed > MAX_BALL_HORIZ_SPEED) {
      var scale = MAX_BALL_HORIZ_SPEED / hSpeed;
      ball.vx *= scale;
      ball.vy *= scale;
    }
  }

  function resolveCircleStatic(ball, cx, cy, cr, restitution) {
    var dx = ball.x - cx;
    var dy = ball.y - cy;
    var minDist = ball.radius + cr;
    var distSq = dx * dx + dy * dy;

    if (distSq >= minDist * minDist) return false;

    var dist = Math.sqrt(distSq);
    var nx = dist > 0.0001 ? dx / dist : 1;
    var ny = dist > 0.0001 ? dy / dist : 0;

    // Push ball outside static post circle
    ball.x = cx + nx * minDist;
    ball.y = cy + ny * minDist;

    var vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      var impulse = -(1 + restitution) * vn;
      ball.vx += impulse * nx;
      ball.vy += impulse * ny;
      // Subtle spin deflection on post hit
      ball.spin *= 0.85;
      return true;
    }
    return false;
  }

  function resolveCrossbar(ball, lineX, goalTop, goalBottom, goalHeight, side, events) {
    if (ball.y < goalTop - ball.radius * 0.4 || ball.y > goalBottom + ball.radius * 0.4) {
      return;
    }
    var dx = ball.x - lineX;
    var dz = ball.z - goalHeight;
    var minDist = ball.radius + CROSSBAR_RADIUS;
    var distSq = dx * dx + dz * dz;

    if (distSq >= minDist * minDist) return;

    var dist = Math.sqrt(distSq);
    var nx = dist > 0.0001 ? dx / dist : (side === 'left' ? 1 : -1);
    var nz = dist > 0.0001 ? dz / dist : 1;

    ball.x = lineX + nx * minDist;
    ball.z = Math.max(0, goalHeight + nz * minDist);

    var vn = ball.vx * nx + ball.vz * nz;
    if (vn < 0) {
      var impulse = -(1 + CROSSBAR_RESTITUTION) * vn;
      ball.vx += impulse * nx;
      ball.vz += impulse * nz;
      events.push({ type: 'post', part: 'crossbar', side: side });
    }
  }

  function resolveExteriorGoalCage(ball, prevX, prevY, minX, maxX, goalTop, goalBottom, goalHeight, side, events) {
    var r = ball.radius;
    if (ball.z > goalHeight + r) return;

    // Check if ball was outside the goal box before this substep and is penetrating the exterior side/back net
    var wasInsideY = prevY >= goalTop && prevY <= goalBottom;
    var wasInsideX = prevX >= minX && prevX <= maxX;
    if (wasInsideX && wasInsideY) return;

    var inBoxX = ball.x > minX - r && ball.x < maxX + r;
    var inBoxY = ball.y > goalTop - r && ball.y < goalBottom + r;
    if (!inBoxX || !inBoxY) return;

    if (!wasInsideY) {
      if (prevY < goalTop && ball.y > goalTop - r) {
        ball.y = goalTop - r;
        if (ball.vy > 0) {
          ball.vy = -ball.vy * NET_DAMPING;
          ball.vx *= 0.72;
          events.push({ type: 'net', side: side, part: 'ext_top' });
        }
      } else if (prevY > goalBottom && ball.y < goalBottom + r) {
        ball.y = goalBottom + r;
        if (ball.vy < 0) {
          ball.vy = -ball.vy * NET_DAMPING;
          ball.vx *= 0.72;
          events.push({ type: 'net', side: side, part: 'ext_bottom' });
        }
      }
    } else if (!wasInsideX) {
      if (side === 'left' && prevX < minX && ball.x > minX - r) {
        ball.x = minX - r;
        if (ball.vx > 0) {
          ball.vx = -ball.vx * NET_DAMPING;
          events.push({ type: 'net', side: side, part: 'ext_back' });
        }
      } else if (side === 'right' && prevX > maxX && ball.x < maxX + r) {
        ball.x = maxX + r;
        if (ball.vx < 0) {
          ball.vx = -ball.vx * NET_DAMPING;
          events.push({ type: 'net', side: side, part: 'ext_back' });
        }
      }
    }
  }

  function stepGoalCollisions(ball, pitch, prevX, prevY, events, goalEmitted) {
    var w = pitch.width;
    var h = pitch.height;
    var goalWidth = pitch.goalWidth || 260;
    var goalDepth = pitch.goalDepth || 90;
    var goalHeight = pitch.goalHeight || 95;
    var goalTop = h * 0.5 - goalWidth * 0.5;
    var goalBottom = h * 0.5 + goalWidth * 0.5;
    var r = ball.radius;

    // Goal post collisions (4 vertical posts)
    if (ball.z <= goalHeight + r) {
      if (resolveCircleStatic(ball, 0, goalTop, POST_RADIUS, POST_RESTITUTION)) {
        events.push({ type: 'post', part: 'post', side: 'left', which: 'top' });
      }
      if (resolveCircleStatic(ball, 0, goalBottom, POST_RADIUS, POST_RESTITUTION)) {
        events.push({ type: 'post', part: 'post', side: 'left', which: 'bottom' });
      }
      if (resolveCircleStatic(ball, w, goalTop, POST_RADIUS, POST_RESTITUTION)) {
        events.push({ type: 'post', part: 'post', side: 'right', which: 'top' });
      }
      if (resolveCircleStatic(ball, w, goalBottom, POST_RADIUS, POST_RESTITUTION)) {
        events.push({ type: 'post', part: 'post', side: 'right', which: 'bottom' });
      }
    }

    // Crossbar collisions (XZ plane)
    resolveCrossbar(ball, 0, goalTop, goalBottom, goalHeight, 'left', events);
    resolveCrossbar(ball, w, goalTop, goalBottom, goalHeight, 'right', events);

    // Prevent balls outside the goal cage from clipping into the goal through the exterior side/back nets
    resolveExteriorGoalCage(ball, prevX, prevY, -goalDepth, 0, goalTop, goalBottom, goalHeight, 'left', events);
    resolveExteriorGoalCage(ball, prevX, prevY, w, w + goalDepth, goalTop, goalBottom, goalHeight, 'right', events);

    // Detect goal line crossing into goal box
    var inGoalY = ball.y >= goalTop && ball.y <= goalBottom;
    var inGoalZ = ball.z < goalHeight;

    if (!goalEmitted.left && inGoalY && inGoalZ && prevX >= -r && ball.x < -r) {
      goalEmitted.left = true;
      events.push({ type: 'goal', side: 'left' });
    }
    if (!goalEmitted.right && inGoalY && inGoalZ && prevX <= w + r && ball.x > w + r) {
      goalEmitted.right = true;
      events.push({ type: 'goal', side: 'right' });
    }

    // Soft net containment: Left goal (x < 0)
    if (ball.x < r && ball.y > goalTop - r && ball.y < goalBottom + r && ball.z <= goalHeight + r) {
      var insideLeftBox = ball.x < 0 && ball.y >= goalTop && ball.y <= goalBottom && ball.z <= goalHeight;
      if (insideLeftBox) {
        // Back net
        if (ball.x < -goalDepth + r) {
          ball.x = -goalDepth + r;
          if (ball.vx < 0) {
            ball.vx = -ball.vx * NET_DAMPING;
            ball.vy *= 0.65;
            ball.vz *= 0.65;
            events.push({ type: 'net', side: 'left', part: 'back' });
          }
        }
        // Top side net
        if (ball.y < goalTop + r) {
          ball.y = goalTop + r;
          if (ball.vy < 0) {
            ball.vy = -ball.vy * NET_DAMPING;
            ball.vx *= 0.72;
            events.push({ type: 'net', side: 'left', part: 'side_top' });
          }
        }
        // Bottom side net
        if (ball.y > goalBottom - r) {
          ball.y = goalBottom - r;
          if (ball.vy > 0) {
            ball.vy = -ball.vy * NET_DAMPING;
            ball.vx *= 0.72;
            events.push({ type: 'net', side: 'left', part: 'side_bottom' });
          }
        }
        // Roof net
        if (ball.z > goalHeight - r) {
          ball.z = goalHeight - r;
          if (ball.vz > 0) {
            ball.vz = -ball.vz * NET_DAMPING;
            ball.vx *= 0.78;
            ball.vy *= 0.78;
            events.push({ type: 'net', side: 'left', part: 'top' });
          }
        }
      }
    }

    // Soft net containment: Right goal (x > w)
    if (ball.x > w - r && ball.y > goalTop - r && ball.y < goalBottom + r && ball.z <= goalHeight + r) {
      var insideRightBox = ball.x > w && ball.y >= goalTop && ball.y <= goalBottom && ball.z <= goalHeight;
      if (insideRightBox) {
        // Back net
        if (ball.x > w + goalDepth - r) {
          ball.x = w + goalDepth - r;
          if (ball.vx > 0) {
            ball.vx = -ball.vx * NET_DAMPING;
            ball.vy *= 0.65;
            ball.vz *= 0.65;
            events.push({ type: 'net', side: 'right', part: 'back' });
          }
        }
        // Top side net
        if (ball.y < goalTop + r) {
          ball.y = goalTop + r;
          if (ball.vy < 0) {
            ball.vy = -ball.vy * NET_DAMPING;
            ball.vx *= 0.72;
            events.push({ type: 'net', side: 'right', part: 'side_top' });
          }
        }
        // Bottom side net
        if (ball.y > goalBottom - r) {
          ball.y = goalBottom - r;
          if (ball.vy > 0) {
            ball.vy = -ball.vy * NET_DAMPING;
            ball.vx *= 0.72;
            events.push({ type: 'net', side: 'right', part: 'side_bottom' });
          }
        }
        // Roof net
        if (ball.z > goalHeight - r) {
          ball.z = goalHeight - r;
          if (ball.vz > 0) {
            ball.vz = -ball.vz * NET_DAMPING;
            ball.vx *= 0.78;
            ball.vy *= 0.78;
            events.push({ type: 'net', side: 'right', part: 'top' });
          }
        }
      }
    }
  }

  function stepOuterBounds(ball, pitch, events) {
    var margin = pitch.margin || 320;
    var r = ball.radius;
    var minX = -margin + r;
    var maxX = pitch.width + margin - r;
    var minY = -margin + r;
    var maxY = pitch.height + margin - r;

    if (ball.x < minX) {
      ball.x = minX;
      if (ball.vx < 0) {
        ball.vx = -ball.vx * WALL_RESTITUTION;
        events.push({ type: 'wall', side: 'left' });
      }
    } else if (ball.x > maxX) {
      ball.x = maxX;
      if (ball.vx > 0) {
        ball.vx = -ball.vx * WALL_RESTITUTION;
        events.push({ type: 'wall', side: 'right' });
      }
    }

    if (ball.y < minY) {
      ball.y = minY;
      if (ball.vy < 0) {
        ball.vy = -ball.vy * WALL_RESTITUTION;
        events.push({ type: 'wall', side: 'top' });
      }
    } else if (ball.y > maxY) {
      ball.y = maxY;
      if (ball.vy > 0) {
        ball.vy = -ball.vy * WALL_RESTITUTION;
        events.push({ type: 'wall', side: 'bottom' });
      }
    }
  }

  function stepSingleSubstep(ball, pitch, dt, events, goalEmitted) {
    clampBallHorizontalSpeed(ball);
    var onGround = ball.z <= GROUND_Z_THRESHOLD && ball.vz <= 0;

    // Magnus curve force (perpendicular to horizontal velocity)
    var speed = Math.hypot(ball.vx, ball.vy);
    if (Math.abs(ball.spin) > 0.01 && speed > MAGNUS_MIN_SPEED) {
      var nx = -ball.vy / speed;
      var ny = ball.vx / speed;
      var latAccel = ball.spin * speed * MAGNUS_COEFF;
      if (latAccel > MAGNUS_MAX_ACCEL) latAccel = MAGNUS_MAX_ACCEL;
      else if (latAccel < -MAGNUS_MAX_ACCEL) latAccel = -MAGNUS_MAX_ACCEL;

      ball.vx += nx * latAccel * dt;
      ball.vy += ny * latAccel * dt;
    }

    // Horizontal friction / air drag
    if (onGround) {
      var groundDecay = Math.exp(-GROUND_FRICTION_EXP * dt);
      ball.vx *= groundDecay;
      ball.vy *= groundDecay;

      var postSpeed = Math.hypot(ball.vx, ball.vy);
      if (postSpeed > 0.001) {
        var reduced = Math.max(0, postSpeed - GROUND_ROLL_DECEL * dt);
        var scale = reduced / postSpeed;
        ball.vx *= scale;
        ball.vy *= scale;
      }

      ball.spin *= Math.exp(-SPIN_DECAY_GROUND * dt);
      if (Math.abs(ball.spin) < 0.01) ball.spin = 0;
    } else {
      var airDecay = Math.exp(-AIR_DRAG_EXP * dt);
      ball.vx *= airDecay;
      ball.vy *= airDecay;

      ball.spin *= Math.exp(-SPIN_DECAY_AIR * dt);
      if (Math.abs(ball.spin) < 0.01) ball.spin = 0;
    }

    clampBallHorizontalSpeed(ball);

    // Integrate position
    var prevX = ball.x;
    var prevY = ball.y;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Gravity & Z bounce
    if (!onGround || ball.vz > 0 || ball.z > 0) {
      ball.vz -= GRAVITY * dt;
      ball.z += ball.vz * dt;

      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) < MIN_BOUNCE_VZ) {
          ball.vz = 0;
        } else {
          var impactVz = Math.abs(ball.vz);
          ball.vz = impactVz * BOUNCE_RESTITUTION;
          // Ground bounce slightly checks horizontal speed
          ball.vx *= 0.92;
          ball.vy *= 0.92;
          events.push({
            type: 'bounce',
            intensity: Math.min(1, impactVz / 520)
          });
        }
      }
    } else {
      ball.z = 0;
      ball.vz = 0;
    }

    // Update roll visuals from horizontal displacement
    var dispX = ball.x - prevX;
    var dispY = ball.y - prevY;
    var disp = Math.hypot(dispX, dispY);
    if (ball.radius > 0.01) {
      ball.rollAngle += disp / ball.radius;
      ball.rollX += dispX / ball.radius;
      ball.rollY += dispY / ball.radius;
    }

    // Collisions
    stepGoalCollisions(ball, pitch, prevX, prevY, events, goalEmitted);
    stepOuterBounds(ball, pitch, events);
  }

  /**
   * Step ball 2.5D physics and return collision/goal events.
   */
  function stepBall(ball, pitch, dt) {
    var events = [];
    if (!ball || typeof dt !== 'number' || !Number.isFinite(dt) || dt <= 0) {
      return events;
    }

    var activePitch = pitch || getPitchFallback();
    ensureBallFields(ball);
    clampBallHorizontalSpeed(ball);

    var speed = Math.hypot(ball.vx, ball.vy);
    var maxStepDist = Math.max(4, ball.radius * 0.85);
    var substeps = Math.ceil((speed * dt) / maxStepDist);
    if (substeps < 1) substeps = 1;
    if (substeps > 6) substeps = 6;

    var subDt = dt / substeps;
    var goalEmitted = { left: false, right: false };

    for (var i = 0; i < substeps; i++) {
      stepSingleSubstep(ball, activePitch, subDt, events, goalEmitted);
    }

    return events;
  }

  /**
   * Safely launch or pass the ball, clamping horizontal speed to 1020 u/s, and release ownership.
   */
  function kickBall(ball, vx, vy, vz, spin) {
    if (!ball) return;
    ensureBallFields(ball);
    ball.vx = typeof vx === 'number' && Number.isFinite(vx) ? vx : 0;
    ball.vy = typeof vy === 'number' && Number.isFinite(vy) ? vy : 0;
    ball.vz = typeof vz === 'number' && Number.isFinite(vz) ? vz : 0;
    ball.spin = typeof spin === 'number' && Number.isFinite(spin) ? spin : 0;
    clampBallHorizontalSpeed(ball);
    if (ball.vz > 0 && ball.z < 0) ball.z = 0;
    ball.ownerId = null;
  }

  function pushPlayerOutOfPost(p, rp, px, py) {
    var dx = p.x - px;
    var dy = p.y - py;
    var minDist = rp + POST_RADIUS;
    var distSq = dx * dx + dy * dy;
    if (distSq < minDist * minDist) {
      var dist = Math.sqrt(distSq);
      var nx = dist > 0.0001 ? dx / dist : 1;
      var ny = dist > 0.0001 ? dy / dist : 0;
      p.x = px + nx * minDist;
      p.y = py + ny * minDist;
      var vn = (p.vx || 0) * nx + (p.vy || 0) * ny;
      if (vn < 0) {
        p.vx -= vn * nx;
        p.vy -= vn * ny;
      }
    }
  }

  /**
   * Soft circular separation between players, post avoidance, z=0 guard, and pitch boundary clamping.
   */
  function resolvePlayerCollisions(players, pitch) {
    if (!Array.isArray(players) || players.length === 0) return;
    var activePitch = pitch || getPitchFallback();
    var margin = activePitch.margin || 320;
    var goalWidth = activePitch.goalWidth || 260;
    var goalTop = activePitch.height * 0.5 - goalWidth * 0.5;
    var goalBottom = activePitch.height * 0.5 + goalWidth * 0.5;

    // Pairwise soft separation
    for (var i = 0; i < players.length; i++) {
      var a = players[i];
      if (!a) continue;
      a.z = 0;
      var ra = typeof a.radius === 'number' && a.radius > 0 ? a.radius : DEFAULT_PLAYER_RADIUS;

      for (var j = i + 1; j < players.length; j++) {
        var b = players[j];
        if (!b) continue;
        b.z = 0;
        var rb = typeof b.radius === 'number' && b.radius > 0 ? b.radius : DEFAULT_PLAYER_RADIUS;

        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var minDist = ra + rb;
        var distSq = dx * dx + dy * dy;

        if (distSq < minDist * minDist) {
          var dist = Math.sqrt(distSq);
          var nx = dist > 0.0001 ? dx / dist : 1;
          var ny = dist > 0.0001 ? dy / dist : 0;
          var overlap = (minDist - dist) * 0.5;

          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          // Damp closing velocity gently
          if (typeof a.vx === 'number' && typeof b.vx === 'number') {
            var rvx = b.vx - a.vx;
            var rvy = b.vy - a.vy;
            var vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              var damp = -vn * 0.35;
              a.vx -= nx * damp;
              a.vy -= ny * damp;
              b.vx += nx * damp;
              b.vy += ny * damp;
            }
          }
        }
      }
    }

    // Clamp players within playable + margin area & keep clear of solid goal posts
    for (var k = 0; k < players.length; k++) {
      var p = players[k];
      if (!p) continue;
      p.z = 0;
      if (typeof p.vz === 'number') p.vz = 0;
      var rp = typeof p.radius === 'number' && p.radius > 0 ? p.radius : DEFAULT_PLAYER_RADIUS;

      pushPlayerOutOfPost(p, rp, 0, goalTop);
      pushPlayerOutOfPost(p, rp, 0, goalBottom);
      pushPlayerOutOfPost(p, rp, activePitch.width, goalTop);
      pushPlayerOutOfPost(p, rp, activePitch.width, goalBottom);

      var minX = -margin + rp;
      var maxX = activePitch.width + margin - rp;
      var minY = -margin + rp;
      var maxY = activePitch.height + margin - rp;

      if (p.x < minX) {
        p.x = minX;
        if (typeof p.vx === 'number' && p.vx < 0) p.vx = 0;
      } else if (p.x > maxX) {
        p.x = maxX;
        if (typeof p.vx === 'number' && p.vx > 0) p.vx = 0;
      }

      if (p.y < minY) {
        p.y = minY;
        if (typeof p.vy === 'number' && p.vy < 0) p.vy = 0;
      } else if (p.y > maxY) {
        p.y = maxY;
        if (typeof p.vy === 'number' && p.vy > 0) p.vy = 0;
      }
    }
  }

  FAS.Physics = {
    stepBall: stepBall,
    kickBall: kickBall,
    resolvePlayerCollisions: resolvePlayerCollisions,
    CONSTANTS: {
      GRAVITY: GRAVITY,
      BOUNCE_RESTITUTION: BOUNCE_RESTITUTION,
      GROUND_FRICTION_EXP: GROUND_FRICTION_EXP,
      AIR_DRAG_EXP: AIR_DRAG_EXP,
      MAGNUS_COEFF: MAGNUS_COEFF,
      MAX_BALL_HORIZ_SPEED: MAX_BALL_HORIZ_SPEED,
      POST_RADIUS: POST_RADIUS,
      DEFAULT_PLAYER_RADIUS: DEFAULT_PLAYER_RADIUS
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
