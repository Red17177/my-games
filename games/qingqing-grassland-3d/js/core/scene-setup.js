(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  function createSceneSystem(canvas) {
    var cfg = QQG.CONFIG;
    var renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: !cfg.isMobile,
      powerPreference: 'high-performance'
    });

    var dpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    if ('toneMapping' in renderer && THREE.ACESFilmicToneMapping !== undefined) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
    }
    if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }

    var scene = new THREE.Scene();
    var fogDay = new THREE.Color(0xcceeff);
    var fogWolf = new THREE.Color(0x4b3d66);
    scene.fog = new THREE.FogExp2(fogDay.getHex(), 0.0028);

    var camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.2,
      620
    );

    // 1. 真实感渐变天空穹顶（支持晴天明蓝 ↔ 狼堡暗紫平滑插值 + 太阳方向暖光晕）
    var sunDir = new THREE.Vector3(-0.56, 0.54, -0.46).normalize();
    var skyUniforms = {
      uTopColor: { value: new THREE.Color(0x3a98f0) },
      uMidColor: { value: new THREE.Color(0x88d4ff) },
      uHorizonColor: { value: new THREE.Color(0xeef9ff) },
      uSunDir: { value: sunDir },
      uSunGlow: { value: 1.0 }
    };

    var skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: [
        'varying vec3 vWorldDir;',
        'void main() {',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorldDir = normalize(position);',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uTopColor;',
        'uniform vec3 uMidColor;',
        'uniform vec3 uHorizonColor;',
        'uniform vec3 uSunDir;',
        'uniform float uSunGlow;',
        'varying vec3 vWorldDir;',
        'void main() {',
        '  vec3 d = normalize(vWorldDir);',
        '  float h = clamp(d.y, 0.0, 1.0);',
        '  vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));',
        '  col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));',
        '  float sunDot = max(dot(d, normalize(uSunDir)), 0.0);',
        '  col += vec3(1.0, 0.96, 0.82) * pow(sunDot, 28.0) * 0.45 * uSunGlow;',
        '  col += vec3(1.0, 0.99, 0.92) * smoothstep(0.9965, 0.9992, sunDot) * 0.95 * uSunGlow;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });

    var skyDome = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), skyMat);
    scene.add(skyDome);

    // 1.5 雪夜璀璨星空与皎洁明月（在雪夜模式下平滑淡入）
    var starCount = cfg.isMobile ? 260 : 480;
    var starPos = new Float32Array(starCount * 3);
    for (var st = 0; st < starCount; st++) {
      var theta = (st * 2.39996) % (Math.PI * 2);
      var phi = Math.acos(0.18 + ((st * 37) % 100) / 122);
      var sr = 365;
      starPos[st * 3] = sr * Math.sin(phi) * Math.cos(theta);
      starPos[st * 3 + 1] = sr * Math.cos(phi);
      starPos[st * 3 + 2] = sr * Math.sin(phi) * Math.sin(theta);
    }
    var starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    var starMat = new THREE.PointsMaterial({
      color: 0xeaf4ff,
      size: cfg.isMobile ? 2.6 : 3.2,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      fog: false
    });
    var starField = new THREE.Points(starGeo, starMat);
    starField.visible = false;
    scene.add(starField);

    var moonMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6, transparent: true, opacity: 0.0, fog: false });
    var moonMesh = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 12), moonMat);
    moonMesh.visible = false;
    scene.add(moonMesh);

    // 2. 光照系统：自然半球天光 + 暖阳光主灯 + 柔和反光补光
    var hemiLight = new THREE.HemisphereLight(0xf2f9ff, 0x5da854, 0.88);
    hemiLight.position.set(0, 140, 0);
    scene.add(hemiLight);

    var sunLight = new THREE.DirectionalLight(0xfff4d6, 1.28);
    sunLight.position.set(-60, 96, -48);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = cfg.shadowMapSize;
    sunLight.shadow.mapSize.height = cfg.shadowMapSize;
    sunLight.shadow.camera.near = 15;
    sunLight.shadow.camera.far = 250;
    var sRange = cfg.isMobile ? 55 : 78;
    sunLight.shadow.camera.left = -sRange;
    sunLight.shadow.camera.right = sRange;
    sunLight.shadow.camera.top = sRange;
    sunLight.shadow.camera.bottom = -sRange;
    sunLight.shadow.bias = -0.0006;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // 柔和背光补光（避免阴影面死黑，增强动画通透感）
    var rimLight = new THREE.DirectionalLight(0xb8dcff, 0.35);
    rimLight.position.set(70, 45, 65);
    scene.add(rimLight);

    // 3. 分区云层（Step 7 InstancedMesh 合批：48 球体压降至仅 2 DrawCall）
    var dayCloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.92
    });
    var stormCloudMat = new THREE.MeshStandardMaterial({
      color: 0x4c4063,
      emissive: 0x1c142a,
      emissiveIntensity: 0.4,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.9
    });

    var cloudPuffs = [
      [0, 0, 0, 5.6],
      [4.8, -0.6, 0.7, 4.4],
      [-4.6, -0.8, -0.4, 4.2],
      [2.2, 1.8, -0.6, 3.8],
      [-2.0, 1.5, 0.8, 3.6],
      [7.8, -1.3, -0.3, 3.0]
    ];
    var dayCloudSpecs = [
      { x: -115, y: 66, z: -76, s: 1.35, speed: 0.55 },
      { x: -48,  y: 74, z: -102, s: 1.15, speed: 0.77 },
      { x: -120, y: 62, z: 54, s: 1.25, speed: 0.99 },
      { x: -30,  y: 70, z: 86, s: 1.10, speed: 0.55 },
      { x: -72,  y: 78, z: -6, s: 0.95, speed: 0.77 }
    ];
    var stormCloudSpecs = [
      { x: 96,  y: 54, z: -8, s: 1.55, speed: 0.99 },
      { x: 118, y: 58, z: 36, s: 1.35, speed: 0.55 },
      { x: 84,  y: 56, z: -46, s: 1.25, speed: 0.77 }
    ];

    var unitSphereGeo = new THREE.SphereGeometry(1, 10, 8);
    var dayCloudInst = new THREE.InstancedMesh(unitSphereGeo, dayCloudMat, dayCloudSpecs.length * cloudPuffs.length);
    var stormCloudInst = new THREE.InstancedMesh(unitSphereGeo, stormCloudMat, stormCloudSpecs.length * cloudPuffs.length);
    dayCloudInst.frustumCulled = false;
    stormCloudInst.frustumCulled = false;
    scene.add(dayCloudInst, stormCloudInst);

    var cloudDummy = new THREE.Object3D();
    function updateCloudInst(inst, specs, elapsed, offsetSeed) {
      var idx = 0;
      for (var i = 0; i < specs.length; i++) {
        var cs = specs[i];
        var cx = cs.x + Math.sin(elapsed * 0.035 * cs.speed + i + offsetSeed) * 16;
        for (var p = 0; p < cloudPuffs.length; p++) {
          var pf = cloudPuffs[p];
          cloudDummy.position.set(
            cx + pf[0] * cs.s * 1.35,
            cs.y + pf[1] * cs.s * 0.68,
            cs.z + pf[2] * cs.s
          );
          cloudDummy.scale.set(pf[3] * cs.s * 1.35, pf[3] * cs.s * 0.68, pf[3] * cs.s);
          cloudDummy.updateMatrix();
          inst.setMatrixAt(idx++, cloudDummy.matrix);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
    }
    updateCloudInst(dayCloudInst, dayCloudSpecs, 0, 0);
    updateCloudInst(stormCloudInst, stormCloudSpecs, 0, 5);

    // 晴阴与雪夜插值目标色
    var topDay = new THREE.Color(0x3a98f0);
    var midDay = new THREE.Color(0x88d4ff);
    var horDay = new THREE.Color(0xeef9ff);
    var topWolf = new THREE.Color(0x281e3d);
    var midWolf = new THREE.Color(0x4a3966);
    var horWolf = new THREE.Color(0x6d5785);
    var topNight = new THREE.Color(0x0a1533);
    var midNight = new THREE.Color(0x162b58);
    var horNight = new THREE.Color(0x274173);
    var fogNight = new THREE.Color(0x1a2c50);
    var hemiSkyDay = new THREE.Color(0xf2f9ff);
    var hemiSkyNight = new THREE.Color(0x5c82c4);
    var hemiGroundDay = new THREE.Color(0x5da854);
    var hemiGroundWolf = new THREE.Color(0x362e48);
    var hemiGroundNight = new THREE.Color(0x202c45);
    var sunColorDay = new THREE.Color(0xfff4d6);
    var sunColorWolf = new THREE.Color(0xb8a4d9);
    var sunColorNight = new THREE.Color(0x9ec4ff);
    var cloudDayColor = new THREE.Color(0xffffff);
    var cloudNightColor = new THREE.Color(0x627ba8);

    var nightTarget = 0.0;
    var nightBlend = 0.0;
    function setNightMode(enabled) { nightTarget = enabled ? 1.0 : 0.0; }
    function getNightBlend() { return nightBlend; }

    function updateAtmosphere(playerPos, elapsed) {
      nightBlend += (nightTarget - nightBlend) * 0.045;
      if (Math.abs(nightTarget - nightBlend) < 0.002) nightBlend = nightTarget;

      // 天空穹顶与星空明月跟随玩家水平中心，永无穿帮边缘
      skyDome.position.set(playerPos.x, 0, playerPos.z);
      starField.position.set(playerPos.x, 0, playerPos.z);
      starField.visible = nightBlend > 0.02;
      if (starField.visible) {
        starMat.opacity = nightBlend * (0.78 + Math.sin(elapsed * 2.2) * 0.14);
      }
      moonMesh.visible = nightBlend > 0.02;
      if (moonMesh.visible) {
        moonMesh.position.set(playerPos.x - 160, 175, playerPos.z - 140);
        moonMat.opacity = nightBlend * 0.95;
      }

      // 经典“晴阴分界线”：X 从 22 过渡到 72，再叠加雪夜氛围层次
      var wolfBlend = QQG.Collision.smoothstep(22, 72, playerPos.x);

      skyUniforms.uTopColor.value.copy(topDay).lerp(topWolf, wolfBlend).lerp(topNight, nightBlend);
      skyUniforms.uMidColor.value.copy(midDay).lerp(midWolf, wolfBlend).lerp(midNight, nightBlend);
      skyUniforms.uHorizonColor.value.copy(horDay).lerp(horWolf, wolfBlend).lerp(horNight, nightBlend);
      skyUniforms.uSunGlow.value = (1.0 - wolfBlend * 0.78) * (1.0 - nightBlend * 0.85);

      scene.fog.color.copy(fogDay).lerp(fogWolf, wolfBlend).lerp(fogNight, nightBlend);
      scene.fog.density = 0.0026 + wolfBlend * 0.0024 + nightBlend * 0.0014;

      sunLight.color.copy(sunColorDay).lerp(sunColorWolf, wolfBlend).lerp(sunColorNight, nightBlend);
      sunLight.intensity = (1.28 - wolfBlend * 0.42) * (1.0 - nightBlend * 0.58);
      hemiLight.color.copy(hemiSkyDay).lerp(hemiSkyNight, nightBlend);
      hemiLight.intensity = (0.88 - wolfBlend * 0.24) * (1.0 - nightBlend * 0.44);
      hemiLight.groundColor.copy(hemiGroundDay).lerp(hemiGroundWolf, wolfBlend).lerp(hemiGroundNight, nightBlend);
      rimLight.intensity = 0.35 + nightBlend * 0.22;
      dayCloudMat.color.copy(cloudDayColor).lerp(cloudNightColor, nightBlend);

      // 狼堡乌云偶尔柔和远雷微闪
      var lightningPulse = Math.pow(Math.max(0, Math.sin(elapsed * 0.55) * Math.sin(elapsed * 3.7)), 14);
      stormCloudMat.emissiveIntensity = 0.35 + lightningPulse * 1.4;

      // 阴影视锥平滑跟随玩家
      sunLight.target.position.set(playerPos.x, 0, playerPos.z);
      sunLight.position.set(playerPos.x - 58, 96, playerPos.z - 46);
      sunLight.target.updateMatrixWorld();

      // 云朵缓慢飘动（仅更新实例矩阵）
      updateCloudInst(dayCloudInst, dayCloudSpecs, elapsed, 0);
      updateCloudInst(stormCloudInst, stormCloudSpecs, elapsed, 5);
    }

    // =========================================================================
    // 动态点光源池（将全图 28 处点光源合批为 PC 6 盏 / 手机 4 盏真实 PointLight，
    // 按距离玩家由近到远每帧无缝接管，大幅降低片元着色器光照开销）
    // =========================================================================
    var poolSize = cfg.isMobile ? 4 : 6;
    var realPoolLights = [];
    for (var pl = 0; pl < poolSize; pl++) {
      var rl = new THREE.PointLight(0xffffff, 0, 24, 1.7);
      rl.position.set(0, -100, 0);
      scene.add(rl);
      realPoolLights.push(rl);
    }
    var virtualLights = [];
    var poolTmpPos = new THREE.Vector3();
    var poolPicked = [];

    QQG.LightPool = {
      create: function (color, intensity, distance, decay) {
        var anchor = new THREE.Object3D();
        anchor.color = new THREE.Color(color !== undefined ? color : 0xffffff);
        anchor.intensity = intensity !== undefined ? intensity : 1.0;
        anchor.distance = distance !== undefined ? distance : 20;
        anchor.decay = decay !== undefined ? decay : 1.7;
        anchor.isVirtualPointLight = true;
        virtualLights.push(anchor);
        return anchor;
      },
      update: function (playerPos) {
        if (!playerPos) return;
        poolPicked.length = 0;
        for (var vi = 0; vi < virtualLights.length; vi++) {
          var v = virtualLights[vi];
          if (v.intensity <= 0.01) continue;
          v.getWorldPosition(poolTmpPos);
          var dx = poolTmpPos.x - playerPos.x;
          var dy = poolTmpPos.y - playerPos.y;
          var dz = poolTmpPos.z - playerPos.z;
          var dSq = dx * dx + dy * dy + dz * dz;
          var maxR = v.distance + 40;
          if (dSq > maxR * maxR) continue;
          poolPicked.push({
            v: v,
            x: poolTmpPos.x,
            y: poolTmpPos.y,
            z: poolTmpPos.z,
            dSq: dSq
          });
        }
        poolPicked.sort(function (a, b) { return a.dSq - b.dSq; });
        for (var pi = 0; pi < poolSize; pi++) {
          var rLight = realPoolLights[pi];
          if (pi < poolPicked.length) {
            var pick = poolPicked[pi];
            rLight.position.set(pick.x, pick.y, pick.z);
            rLight.color.copy(pick.v.color);
            rLight.intensity = pick.v.intensity;
            rLight.distance = pick.v.distance;
            rLight.decay = pick.v.decay;
          } else {
            rLight.intensity = 0;
          }
        }
      },
      getStats: function () {
        return { real: poolSize, virtual: virtualLights.length, active: Math.min(poolSize, poolPicked.length) };
      }
    };

    var api = {
      renderer: renderer,
      scene: scene,
      camera: camera,
      dpr: dpr,
      setNightMode: setNightMode,
      getNightBlend: getNightBlend,
      updateAtmosphere: updateAtmosphere,
      dispose: function () {
        window.removeEventListener('resize', onResize);
        scene.traverse(function (obj) {
          if (obj.geometry && obj.geometry.dispose) obj.geometry.dispose();
          if (obj.material) {
            var mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (var m = 0; m < mats.length; m++) {
              if (mats[m].map && mats[m].map.dispose) mats[m].map.dispose();
              if (mats[m].dispose) mats[m].dispose();
            }
          }
        });
        renderer.dispose();
      }
    };

    function onResize() {
      var curDpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr);
      api.dpr = curDpr;
      renderer.setPixelRatio(curDpr);
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
      camera.updateProjectionMatrix();
    }

    window.addEventListener('resize', onResize);
    return api;
  }

  QQG.SceneSetup = {
    create: createSceneSystem
  };
})(window);
