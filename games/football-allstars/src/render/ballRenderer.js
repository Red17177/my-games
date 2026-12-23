(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  var MAX_TRAIL_POINTS = 10;
  var TRAIL_SPEED_THRESHOLD = 480;
  var TELEPORT_RESET_DIST = 350;

  var trail = [];
  var lastTime = null;

  function getZScale() {
    return (FAS.Config && FAS.Config.PROJECTION && FAS.Config.PROJECTION.zScale) || 0.85;
  }

  function resetTrail() {
    trail.length = 0;
    lastTime = null;
  }

  function pushTrailSample(ball, speed, time) {
    var x = ball.x;
    var y = ball.y;
    var z = ball.z || 0;

    if (trail.length > 0) {
      var prev = trail[trail.length - 1];
      var jumpDist = Math.hypot(x - prev.x, y - prev.y);
      if (jumpDist > TELEPORT_RESET_DIST) {
        trail.length = 0;
      } else if (lastTime !== null && typeof time === 'number' && Math.abs(time - lastTime) < 0.008) {
        // Avoid duplicating points when rendered multiple times at the same timestamp
        return;
      }
    }

    lastTime = typeof time === 'number' ? time : null;
    trail.push({ x: x, y: y, z: z, speed: speed });
    if (trail.length > MAX_TRAIL_POINTS) {
      trail.shift();
    }
  }

  function drawTrail(ctx, ball, zScale, speed) {
    if (speed <= TRAIL_SPEED_THRESHOLD || trail.length < 2) return;

    var r = ball.radius || 13;
    var intensity = Math.min(1, (speed - TRAIL_SPEED_THRESHOLD) / 620);
    var count = trail.length;

    ctx.save();

    // Soft curved ribbon behind the ball
    for (var i = 1; i < count; i++) {
      var p0 = trail[i - 1];
      var p1 = trail[i];
      var t = i / (count - 1);
      var alpha = t * t * (0.38 * intensity + 0.12);
      var width = r * (0.35 + 1.15 * t);

      ctx.strokeStyle =
        Math.abs(ball.spin || 0) > 1.2
          ? 'rgba(125, 211, 252, ' + alpha.toFixed(3) + ')'
          : 'rgba(255, 255, 255, ' + alpha.toFixed(3) + ')';
      ctx.lineWidth = width;
      ctx.lineCap = 'round';

      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y - p0.z * zScale);
      ctx.lineTo(p1.x, p1.y - p1.z * zScale);
      ctx.stroke();
    }

    // Subtle crisp ghost orbs near the head
    for (var j = Math.max(0, count - 4); j < count - 1; j++) {
      var pt = trail[j];
      var jt = (j + 1) / count;
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (jt * 0.18 * intensity).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - pt.z * zScale, r * (0.45 + 0.35 * jt), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawShadow(ctx, x, y, z, r) {
    var heightNorm = Math.min(1, z / 220);
    var scaleX = Math.max(0.45, 1.05 - heightNorm * 0.48);
    var scaleY = Math.max(0.22, 0.56 - heightNorm * 0.24);
    var alpha = Math.max(0.11, 0.42 - heightNorm * 0.28);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scaleX, scaleY);

    var grad = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.15);
    grad.addColorStop(0, 'rgba(6, 16, 10, ' + alpha.toFixed(3) + ')');
    grad.addColorStop(0.65, 'rgba(6, 16, 10, ' + (alpha * 0.55).toFixed(3) + ')');
    grad.addColorStop(1, 'rgba(6, 16, 10, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHeightGuide(ctx, x, y, visualY, z, r) {
    if (z <= 20) return;

    var alpha = Math.min(0.42, (z - 20) / 140);
    ctx.save();

    // Subtle vertical dashed height line
    ctx.strokeStyle = 'rgba(255, 255, 255, ' + (alpha * 0.65).toFixed(3) + ')';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, visualY + r * 0.6);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small landing indicator ring on the turf
    var ringRx = r * (0.7 + Math.min(0.4, z / 280));
    var ringRy = ringRx * 0.52;
    ctx.strokeStyle = 'rgba(255, 255, 255, ' + alpha.toFixed(3) + ')';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(x, y, ringRx, ringRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawPolygon(ctx, cx, cy, radius, sides, rotation) {
    ctx.beginPath();
    for (var i = 0; i < sides; i++) {
      var a = rotation + (i * Math.PI * 2) / sides;
      var px = cx + Math.cos(a) * radius;
      var py = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawBallBody(ctx, x, visualY, r, heading, rollAngle) {
    ctx.save();
    ctx.translate(x, visualY);

    // Clip to sphere silhouette
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    // Base 3D shaded sphere gradient
    var baseGrad = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.12, 0, 0, r * 1.08);
    baseGrad.addColorStop(0, '#ffffff');
    baseGrad.addColorStop(0.55, '#f1f5f9');
    baseGrad.addColorStop(0.86, '#cbd5e1');
    baseGrad.addColorStop(1, '#7a8796');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);

    // Rotating classic black pentagon patches along movement heading + rollAngle
    var phase = rollAngle % (Math.PI * 2);
    var dirX = Math.cos(heading);
    var dirY = Math.sin(heading);
    var perpX = -dirY;
    var perpY = dirX;

    ctx.fillStyle = '#182230';
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
    ctx.lineWidth = 0.85;

    // 3 evenly spaced primary pentagon spots rotating smoothly over the hemisphere
    var patchOffsets = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
    for (var i = 0; i < patchOffsets.length; i++) {
      var a = phase + patchOffsets[i];
      var depth = Math.cos(a);
      if (depth <= -0.25) continue;

      var travel = Math.sin(a) * r * 0.72;
      var lat = Math.sin(a * 0.5 + i * 2.1) * r * 0.16;
      var px = dirX * travel + perpX * lat;
      var py = dirY * travel + perpY * lat;
      var patchR = r * (0.31 + 0.08 * Math.max(0, depth));

      ctx.globalAlpha = Math.max(0.28, Math.min(0.95, 0.55 + depth * 0.45));
      drawPolygon(ctx, px, py, patchR, 5, heading + a * 0.65);
      ctx.fill();
      ctx.stroke();
    }

    // Secondary edge patches for crisp 360-degree silhouette readability
    for (var j = 0; j < 2; j++) {
      var sa = phase + Math.PI * 0.5 + j * Math.PI;
      var sDepth = Math.cos(sa);
      if (sDepth <= -0.2) continue;

      var spx = perpX * Math.sin(sa) * r * 0.78 - dirX * r * 0.12;
      var spy = perpY * Math.sin(sa) * r * 0.78 - dirY * r * 0.12;
      ctx.globalAlpha = Math.max(0.22, Math.min(0.85, 0.4 + sDepth * 0.45));
      drawPolygon(ctx, spx, spy, r * 0.24, 5, -heading + sa * 0.4);
      ctx.fill();
    }

    ctx.globalAlpha = 1;

    // Hemisphere ambient occlusion rim inside the clip
    var shadeGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.35, 0, 0, r * 1.05);
    shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    shadeGrad.addColorStop(0.76, 'rgba(15, 23, 42, 0.08)');
    shadeGrad.addColorStop(1, 'rgba(15, 23, 42, 0.36)');
    ctx.fillStyle = shadeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Glossy specular highlight
    var specGrad = ctx.createRadialGradient(-r * 0.36, -r * 0.38, 0.5, -r * 0.32, -r * 0.34, r * 0.38);
    specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = specGrad;
    ctx.beginPath();
    ctx.arc(-r * 0.32, -r * 0.34, r * 0.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Crisp outer outline stroke
    ctx.save();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(x, visualY, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draw 2.5D soccer ball with ground shadow, height indicator, trail, and rolling pattern.
   * Strictly avoids ctx.shadowBlur for consistent 60fps performance.
   */
  function draw(ctx, ball, time) {
    if (!ctx || !ball) return;

    var zScale = getZScale();
    var x = ball.x || 0;
    var y = ball.y || 0;
    var z = Math.max(0, ball.z || 0);
    var r = ball.radius || 13;
    var vx = ball.vx || 0;
    var vy = ball.vy || 0;
    var speed = Math.hypot(vx, vy);
    var heading = speed > 8 ? Math.atan2(vy, vx) : (ball.heading || 0);
    var rollAngle = typeof ball.rollAngle === 'number' ? ball.rollAngle : 0;
    var visualY = y - z * zScale;

    pushTrailSample(ball, speed, time);

    drawShadow(ctx, x, y, z, r);
    drawHeightGuide(ctx, x, y, visualY, z, r);
    drawTrail(ctx, ball, zScale, speed);
    drawBallBody(ctx, x, visualY, r, heading, rollAngle);
  }

  FAS.BallRenderer = {
    draw: draw,
    resetTrail: resetTrail
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
