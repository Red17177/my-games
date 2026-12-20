(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  function showBootError(title, msg) {
    var overlay = document.getElementById('boot-overlay');
    var tEl = document.getElementById('boot-title');
    var mEl = document.getElementById('boot-msg');
    if (tEl) tEl.textContent = title;
    if (mEl) mEl.textContent = msg;
    if (overlay) overlay.classList.remove('hidden');
  }

  function boot() {
    if (typeof global.THREE === 'undefined') {
      showBootError(
        '未检测到 Three.js 引擎',
        '请确认本目录位于 games/qingqing-grassland-3d/ 下，且同级目录存在 ../naiwa-run-3d/vendor/three.min.js。'
      );
      return;
    }

    var canvas = document.getElementById('scene-canvas');
    var sceneSys = QQG.SceneSetup.create(canvas);
    var terrainSys = QQG.TerrainRiver.build(sceneSys.scene);
    var sheepGateSchool = QQG.SheepGateSchool.build(sceneSys.scene);
    var sheepVillageCore = QQG.SheepVillageCore.build(sceneSys.scene);
    var wolfCastle = QQG.WolfCastle.build(sceneSys.scene);
    var ecologySys = QQG.GrasslandEcology.build(sceneSys.scene);
    var audio = QQG.Audio.create();
    var controls = QQG.PlayerControls.create(sceneSys.camera, canvas);
    var hud = QQG.MinimapHud.create(controls, sceneSys);

    QQG.runtime = {
      sceneSys: sceneSys,
      terrainSys: terrainSys,
      sheepGateSchool: sheepGateSchool,
      sheepVillageCore: sheepVillageCore,
      wolfCastle: wolfCastle,
      ecologySys: ecologySys,
      audio: audio,
      controls: controls,
      hud: hud,
      requestScreenshot: null
    };

    var interactions = QQG.Interactions.create(QQG.runtime);
    QQG.runtime.interactions = interactions;

    var lastTime = performance.now();
    var elapsed = 0;

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) lastTime = performance.now();
    });
    window.addEventListener('pagehide', function () {
      if (sceneSys && sceneSys.dispose) sceneSys.dispose();
    });

    function animate(now) {
      requestAnimationFrame(animate);
      var dt = Math.min((now - lastTime) * 0.001, 0.05);
      lastTime = now;
      elapsed += dt;

      controls.update(dt);
      sceneSys.updateAtmosphere(controls.state.position, elapsed);
      var nightBlend = sceneSys.getNightBlend ? sceneSys.getNightBlend() : 0;
      terrainSys.update(elapsed, nightBlend);
      sheepGateSchool.update(dt, elapsed);
      sheepVillageCore.update(dt, elapsed, nightBlend);
      wolfCastle.update(dt, elapsed, nightBlend);
      ecologySys.update(dt, elapsed, controls.state.position, nightBlend);
      if (QQG.LightPool) QQG.LightPool.update(controls.state.position);
      audio.update(dt, controls.state.position);
      interactions.update(dt, controls.state.position);
      hud.update(dt);

      sceneSys.renderer.render(sceneSys.scene, sceneSys.camera);

      // 拍照模式同帧截取高清 PNG（无需开启 preserveDrawingBuffer）
      if (QQG.runtime.requestScreenshot) {
        var cb = QQG.runtime.requestScreenshot;
        QQG.runtime.requestScreenshot = null;
        try {
          cb(canvas.toDataURL('image/png'));
        } catch (err) {}
      }
    }

    requestAnimationFrame(animate);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
