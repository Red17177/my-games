(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  function createMinimapHud(controls, sceneSys) {
    var cfg = QQG.CONFIG;
    var col = QQG.Collision;

    var mmCanvas = document.getElementById('minimap-canvas');
    var mmCtx = mmCanvas ? mmCanvas.getContext('2d') : null;
    var zoneNameEl = document.getElementById('zone-name');
    var zoneDotEl = document.getElementById('zone-dot');
    var zoneCoordsEl = document.getElementById('zone-coords');

    var btnTeleport = document.getElementById('btn-teleport');
    var btnCloseTp = document.getElementById('btn-close-teleport');
    var drawer = document.getElementById('teleport-drawer');
    var tpList = document.getElementById('teleport-list');

    var btnFps = document.getElementById('btn-fps');
    var fpsPanel = document.getElementById('fps-panel');
    var statFps = document.getElementById('stat-fps');
    var statCalls = document.getElementById('stat-calls');
    var statTris = document.getElementById('stat-tris');
    var statDpr = document.getElementById('stat-dpr');

    if (statDpr) statDpr.textContent = sceneSys.dpr.toFixed(2);

    var mapSize = mmCanvas ? mmCanvas.width : 156;
    var staticCanvas = document.createElement('canvas');
    staticCanvas.width = mapSize;
    staticCanvas.height = mapSize;
    var sctx = staticCanvas.getContext('2d');

    function worldToMap(wx, wz) {
      var half = cfg.worldSize * 0.5;
      return {
        x: ((wx + half) / cfg.worldSize) * mapSize,
        y: ((wz + half) / cfg.worldSize) * mapSize
      };
    }

    function paintStaticMap() {
      sctx.fillStyle = '#6ec962';
      sctx.fillRect(0, 0, mapSize, mapSize);

      var forestPatches = [
        [-125, -105, 16], [-55, -118, 15], [-135, -15, 14],
        [-130, 88, 17], [-55, 108, 16], [-25, 62, 11]
      ];
      sctx.fillStyle = 'rgba(46, 138, 62, 0.34)';
      for (var fp = 0; fp < forestPatches.length; fp++) {
        var fpt = worldToMap(forestPatches[fp][0], forestPatches[fp][1]);
        sctx.beginPath();
        sctx.arc(fpt.x, fpt.y, forestPatches[fp][2], 0, Math.PI * 2);
        sctx.fill();
      }

      var grad = sctx.createLinearGradient(mapSize * 0.54, 0, mapSize * 0.82, 0);
      grad.addColorStop(0, 'rgba(84, 71, 108, 0)');
      grad.addColorStop(1, 'rgba(66, 51, 92, 0.94)');
      sctx.fillStyle = grad;
      sctx.fillRect(mapSize * 0.52, 0, mapSize * 0.48, mapSize);

      var vb = cfg.villageBounds;
      var vc = worldToMap(vb.cx, vb.cz);
      sctx.save();
      sctx.fillStyle = 'rgba(174, 240, 128, 0.48)';
      sctx.strokeStyle = '#384654';
      sctx.lineWidth = 2.0;
      sctx.beginPath();
      sctx.ellipse(
        vc.x, vc.y,
        (vb.rx / cfg.worldSize) * mapSize,
        (vb.rz / cfg.worldSize) * mapSize,
        0, 0, Math.PI * 2
      );
      sctx.fill();
      sctx.stroke();
      sctx.restore();

      sctx.save();
      sctx.strokeStyle = '#3bb7e8';
      sctx.lineWidth = 8.5;
      sctx.lineCap = 'round';
      sctx.beginPath();
      for (var wz = -195; wz <= 195; wz += 10) {
        var pt = worldToMap(col.getRiverCenterX(wz), wz);
        if (wz === -195) sctx.moveTo(pt.x, pt.y);
        else sctx.lineTo(pt.x, pt.y);
      }
      sctx.stroke();
      sctx.restore();

      var rStart = worldToMap(-96, 4);
      var rPlaza = worldToMap(-62, 4);
      var rGate = worldToMap(-25, 0);
      var rEnd = worldToMap(88, 0);
      var rSchool = worldToMap(-72, -16);
      sctx.strokeStyle = '#ecd095';
      sctx.lineWidth = 2.4;
      sctx.beginPath();
      sctx.moveTo(rStart.x, rStart.y);
      sctx.lineTo(rPlaza.x, rPlaza.y);
      sctx.lineTo(rGate.x, rGate.y);
      sctx.lineTo(rEnd.x, rEnd.y);
      sctx.moveTo(rPlaza.x, rPlaza.y);
      sctx.lineTo(rSchool.x, rSchool.y);
      sctx.stroke();

      var scTopLeft = worldToMap(-87.5, -42.5);
      var scBotRight = worldToMap(-56.5, -14);
      sctx.fillStyle = 'rgba(236, 224, 198, 0.85)';
      sctx.fillRect(scTopLeft.x, scTopLeft.y, scBotRight.x - scTopLeft.x, scBotRight.y - scTopLeft.y);

      var mbTL = worldToMap(-81, -40);
      var mbBR = worldToMap(-63, -30.5);
      sctx.fillStyle = '#d95b38';
      sctx.fillRect(mbTL.x, mbTL.y, mbBR.x - mbTL.x, mbBR.y - mbTL.y);

      var spTL = worldToMap(-108, -36);
      var spBR = worldToMap(-90, -14);
      sctx.fillStyle = 'rgba(72, 184, 72, 0.9)';
      sctx.fillRect(spTL.x, spTL.y, spBR.x - spTL.x, spBR.y - spTL.y);

      var plPt = worldToMap(-62, 4);
      sctx.fillStyle = '#efe5ce';
      sctx.beginPath();
      sctx.arc(plPt.x, plPt.y, 4.6, 0, Math.PI * 2);
      sctx.fill();

      var houseDots = [
        [-62, 36, '#3ea6f5'], [-78, 40, '#ff7eb3'], [-94, 34, '#ffb833'],
        [-106, 20, '#e0682b'], [-80, 21, '#a37be8'], [-45, -18, '#c85a32']
      ];
      for (var h = 0; h < houseDots.length; h++) {
        var hp = worldToMap(houseDots[h][0], houseDots[h][1]);
        sctx.fillStyle = houseDots[h][2];
        sctx.beginPath();
        sctx.arc(hp.x, hp.y, 2.6, 0, Math.PI * 2);
        sctx.fill();
      }

      var moatTL = worldToMap(78, -16);
      var moatBR = worldToMap(84, 16);
      sctx.fillStyle = 'rgba(70, 168, 104, 0.72)';
      sctx.fillRect(moatTL.x, moatTL.y, moatBR.x - moatTL.x, moatBR.y - moatTL.y);

      var wcTL = worldToMap(88, -12.5);
      var wcBR = worldToMap(116, 12.5);
      sctx.fillStyle = '#5a4e73';
      sctx.strokeStyle = '#9e3866';
      sctx.lineWidth = 1.6;
      sctx.fillRect(wcTL.x, wcTL.y, wcBR.x - wcTL.x, wcBR.y - wcTL.y);
      sctx.strokeRect(wcTL.x, wcTL.y, wcBR.x - wcTL.x, wcBR.y - wcTL.y);

      for (var i = 0; i < cfg.mapMarkers.length; i++) {
        var m = cfg.mapMarkers[i];
        var mp = worldToMap(m.x, m.z);
        sctx.fillStyle = m.color;
        sctx.beginPath();
        sctx.arc(mp.x, mp.y, m.r, 0, Math.PI * 2);
        sctx.fill();
      }
    }

    paintStaticMap();

    if (tpList) {
      cfg.teleports.forEach(function (tp) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tp-item';
        btn.innerHTML =
          '<div><div class="tp-name">' + tp.name + '</div><div class="tp-desc">' + tp.desc + '</div></div>' +
          '<span class="tp-tag ' + tp.zone + '">' + tp.tag + '</span>';
        btn.addEventListener('click', function () {
          controls.teleportTo(tp);
          if (QQG.runtime && QQG.runtime.audio) QQG.runtime.audio.playSfx('teleport');
          drawer.classList.add('hidden');
        });
        tpList.appendChild(btn);
      });
    }

    function toggleDrawer() {
      if (!drawer) return;
      drawer.classList.toggle('hidden');
      var codexEl = document.getElementById('codex-drawer');
      if (codexEl && !drawer.classList.contains('hidden')) codexEl.classList.add('hidden');
      if (!drawer.classList.contains('hidden') && document.pointerLockElement) {
        document.exitPointerLock();
      }
    }

    if (btnTeleport) btnTeleport.addEventListener('click', toggleDrawer);
    if (btnCloseTp) btnCloseTp.addEventListener('click', function () { drawer.classList.add('hidden'); });

    var btnWeather = document.getElementById('btn-weather');
    var weatherIcon = document.getElementById('weather-icon');
    var weatherLabel = document.getElementById('weather-label');
    var weatherModes = [
      { id: 'heavy', icon: '❄️', label: '大雪', night: false },
      { id: 'snowy_night', icon: '🌙', label: '雪夜', night: true },
      { id: 'blizzard', icon: '🌨️', label: '暴雪', night: false },
      { id: 'clear', icon: '☀️', label: '晴天', night: false }
    ];
    var weatherIdx = 0;
    function cycleWeather() {
      weatherIdx = (weatherIdx + 1) % weatherModes.length;
      var wm = weatherModes[weatherIdx];
      if (weatherIcon) weatherIcon.textContent = wm.icon;
      if (weatherLabel) weatherLabel.textContent = wm.label;
      if (QQG.runtime && QQG.runtime.ecologySys && QQG.runtime.ecologySys.setWeatherMode) {
        QQG.runtime.ecologySys.setWeatherMode(wm.id);
      }
      if (sceneSys && sceneSys.setNightMode) {
        sceneSys.setNightMode(!!wm.night);
      }
      if (QQG.runtime && QQG.runtime.interactions && QQG.runtime.interactions.showToast) {
        var msg = wm.id === 'snowy_night'
          ? '🌙 已切换至【雪夜模式】：星月低垂、大雪纷飞，羊村路灯与家家暖窗已点亮！'
          : ('天气已切换为：' + wm.icon + ' ' + wm.label);
        QQG.runtime.interactions.showToast(msg, wm.night ? 'info' : 'sheep');
      }
    }
    if (btnWeather) btnWeather.addEventListener('click', cycleWeather);

    window.addEventListener('keydown', function (e) {
      if (e.code === 'KeyT' && !e.repeat) toggleDrawer();
      if (e.code === 'KeyV' && !e.repeat) cycleWeather();
      if (e.code === 'Escape' && drawer) drawer.classList.add('hidden');
    });

    var fpsVisible = false;
    if (btnFps && fpsPanel) {
      btnFps.addEventListener('click', function () {
        fpsVisible = !fpsVisible;
        fpsPanel.classList.toggle('hidden', !fpsVisible);
        btnFps.classList.toggle('active', fpsVisible);
      });
    }

    var frameCount = 0;
    var fpsAcc = 0;
    var hudAcc = 0;

    function update(dt) {
      var st = controls.state;

      if (mmCtx) {
        mmCtx.drawImage(staticCanvas, 0, 0);
        var p = worldToMap(st.position.x, st.position.z);

        var dirAngle = -st.yaw - Math.PI * 0.5;
        mmCtx.save();
        mmCtx.translate(p.x, p.y);
        mmCtx.rotate(dirAngle);

        mmCtx.fillStyle = 'rgba(255, 240, 120, 0.36)';
        mmCtx.beginPath();
        mmCtx.moveTo(0, 0);
        mmCtx.arc(0, 0, 16, -0.45, 0.45);
        mmCtx.closePath();
        mmCtx.fill();

        mmCtx.fillStyle = '#ff4d4f';
        mmCtx.strokeStyle = '#ffffff';
        mmCtx.lineWidth = 1.8;
        mmCtx.beginPath();
        mmCtx.arc(0, 0, 4.2, 0, Math.PI * 2);
        mmCtx.fill();
        mmCtx.stroke();
        mmCtx.restore();
      }

      hudAcc += dt;
      frameCount++;
      fpsAcc += dt;

      if (hudAcc >= 0.25) {
        hudAcc = 0;
        var zone = col.getZoneInfo(st.position.x, st.position.z, st.position.y);
        if (zoneNameEl) zoneNameEl.textContent = zone.name;
        if (zoneDotEl) {
          zoneDotEl.style.background = zone.dot;
          zoneDotEl.style.boxShadow = '0 0 8px ' + zone.dot;
        }
        if (zoneCoordsEl) {
          zoneCoordsEl.textContent =
            'X: ' + Math.round(st.position.x) +
            ' · Z: ' + Math.round(st.position.z) +
            ' · ' + (st.isFlying ? '飞翔' : '步行');
        }
      }

      if (fpsAcc >= 0.5) {
        if (fpsVisible) {
          var fps = Math.round(frameCount / fpsAcc);
          var info = sceneSys.renderer.info.render;
          if (statFps) statFps.textContent = String(fps);
          if (statCalls) statCalls.textContent = String(info.calls);
          if (statTris) statTris.textContent = String(info.triangles);
          if (statDpr) statDpr.textContent = sceneSys.dpr.toFixed(2);
        }
        frameCount = 0;
        fpsAcc = 0;
      }
    }

    return {
      update: update
    };
  }

  QQG.MinimapHud = {
    create: createMinimapHud
  };
})(window);
