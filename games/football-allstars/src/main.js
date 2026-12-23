(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  function bootstrap() {
    var canvas = document.getElementById('gameCanvas');
    if (!canvas) {
      throw new Error('Canvas element #gameCanvas not found.');
    }

    var config = FAS.Config || {};
    var simCfg = config.SIM || { fixedDt: 1 / 60, maxFrameDt: 0.05 };
    var fixedDt = simCfg.fixedDt || 1 / 60;
    var maxFrameDt = simCfg.maxFrameDt || 0.05;

    var transport = FAS.Transport.createLocal();
    FAS.Engine.init(config.DEFAULT_SEED);
    FAS.Input.init(canvas);

    if (FAS.Sound && typeof FAS.Sound.init === 'function') {
      FAS.Sound.init();
    }

    var hasRenderer = Boolean(FAS.Renderer && typeof FAS.Renderer.render === 'function');
    if (hasRenderer && typeof FAS.Renderer.init === 'function') {
      FAS.Renderer.init(canvas);
    }

    var ctx = !hasRenderer ? canvas.getContext('2d') : null;
    var viewWidth = 0;
    var viewHeight = 0;
    var viewDpr = 1;

    function handleResize() {
      var rect = canvas.getBoundingClientRect();
      viewWidth = Math.max(1, Math.floor(rect.width || window.innerWidth));
      viewHeight = Math.max(1, Math.floor(rect.height || window.innerHeight));
      viewDpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(viewWidth * viewDpr);
      canvas.height = Math.round(viewHeight * viewDpr);

      if (hasRenderer && typeof FAS.Renderer.resize === 'function') {
        FAS.Renderer.resize(viewWidth, viewHeight, viewDpr);
      } else if (ctx) {
        ctx.setTransform(viewDpr, 0, 0, viewDpr, 0, 0);
      }
    }

    FAS.Input.onZoom(function (detail) {
      if (FAS.Camera && typeof FAS.Camera.zoomBy === 'function') {
        FAS.Camera.zoomBy(detail.factor);
      } else if (FAS.Camera && typeof FAS.Camera.adjustZoom === 'function') {
        FAS.Camera.adjustZoom(detail.direction * 0.08);
      }
    });

    window.addEventListener('resize', handleResize);
    handleResize();

    var accumulator = 0;
    var lastTimeMs = performance.now();
    var rafId = 0;

    function renderFallback(world) {
      if (!ctx) return;
      ctx.save();
      ctx.fillStyle = '#0f2419';
      ctx.fillRect(0, 0, viewWidth, viewHeight);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '14px sans-serif';
      ctx.fillText(
        'FAS Engine Ready | tick: ' +
          world.tick +
          ' | focus: (' +
          world.focusPoint.x.toFixed(1) +
          ', ' +
          world.focusPoint.y.toFixed(1) +
          ')',
        16,
        28
      );
      ctx.restore();
    }

    function frame(nowMs) {
      if (document.hidden) {
        lastTimeMs = nowMs;
        accumulator = 0;
        rafId = window.requestAnimationFrame(frame);
        return;
      }

      var frameDt = (nowMs - lastTimeMs) / 1000;
      lastTimeMs = nowMs;

      if (frameDt < 0) frameDt = 0;
      if (frameDt > maxFrameDt) frameDt = maxFrameDt;

      accumulator += frameDt;

      var hasSlotSampler = typeof FAS.Input.sampleForSlot === 'function';

      while (accumulator >= fixedDt) {
        var currentWorld = FAS.Engine.getWorld();
        var nextTick = currentWorld.tick + 1;
        var mode = currentWorld.mode || '1P_VS_AI';

        var cmdP1 = hasSlotSampler
          ? FAS.Input.sampleForSlot(nextTick, 0, currentWorld.controlledPlayerId, mode)
          : FAS.Input.sample(nextTick, currentWorld.controlledPlayerId);
        transport.sendCommand(cmdP1);

        if (mode === '2P_VS_2P') {
          var p2Id = currentWorld.controlledPlayerIdP2 || currentWorld.p2ControlledPlayerId || null;
          var cmdP2 = hasSlotSampler
            ? FAS.Input.sampleForSlot(nextTick, 1, p2Id, mode)
            : FAS.Input.sample(nextTick, p2Id, 1, mode);
          transport.sendCommand(cmdP2);
        }

        var commands = transport.pollCommands(nextTick);
        FAS.Engine.step(fixedDt, commands);

        var steppedWorld = FAS.Engine.getWorld();
        if (
          FAS.Sound &&
          typeof FAS.Sound.playEvents === 'function' &&
          steppedWorld &&
          steppedWorld.frameEvents
        ) {
          FAS.Sound.playEvents(steppedWorld.frameEvents, steppedWorld.tick);
        }

        accumulator -= fixedDt;
      }

      var alpha = accumulator / fixedDt;
      var world = FAS.Engine.getWorld();

      if (hasRenderer) {
        FAS.Renderer.render(world, alpha);
      } else {
        renderFallback(world);
      }

      rafId = window.requestAnimationFrame(frame);
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        accumulator = 0;
        if (FAS.Sound && typeof FAS.Sound.suspend === 'function') {
          FAS.Sound.suspend();
        }
      } else {
        lastTimeMs = performance.now();
        accumulator = 0;
        if (FAS.Sound && typeof FAS.Sound.resume === 'function') {
          FAS.Sound.resume();
        }
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);

    rafId = window.requestAnimationFrame(frame);

    FAS._runtime = {
      transport: transport,
      stop: function () {
        if (rafId) window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', handleResize);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        FAS.Input.destroy();
      }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
