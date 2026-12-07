(function (global) {
  'use strict';

  var NR = (global.NaiguaRun = global.NaiguaRun || {});
  var Config = NR.Config || {};
  var P = Config.PHYSICS || {
    VIEW_W: 960,
    VIEW_H: 540,
    GROUND_Y: 432,
    BASE_SPEED: 315,
    MAX_SPEED: 540,
    PIXELS_PER_METER: 26
  };

  // =========================================================================
  // 1. 5 级人数门槛载具规格（严格对齐 2/4/8/12/16 门槛与奖励）
  // =========================================================================
  var WORLD_VEHICLES = [
    {
      tier: 1,
      required: 2,
      assetKey: 'vehicle_2',
      name: '牛奶桶',
      shortName: '牛奶桶',
      w: 62,
      h: 58,
      hoverY: 0,
      rewardMode: 'frogOrPearls', // +1 蛙 或 6 珍珠
      rewardMembers: 1,
      altRewardPearls: 6,
      rewardPearls: 2,
      minDistance: 0,
      color: '#F8FAFC',
      accent: '#38BDF8',
      stroke: '#475569',
      textColor: '#1E293B'
    },
    {
      tier: 2,
      required: 4,
      assetKey: 'vehicle_4',
      name: '小黄鸭送奶车',
      shortName: '鸭送奶车',
      w: 108,
      h: 70,
      hoverY: 0,
      rewardMode: 'frogs', // +1 蛙
      rewardMembers: 1,
      rewardPearls: 4,
      minDistance: 45,
      color: '#FFD84D',
      accent: '#FF9248',
      stroke: '#6E4725',
      textColor: '#432711'
    },
    {
      tier: 3,
      required: 8,
      assetKey: 'vehicle_8',
      name: '双层奶酪巴士',
      shortName: '奶酪巴士',
      w: 144,
      h: 94,
      hoverY: 0,
      rewardMode: 'frogs', // +2 蛙
      rewardMembers: 2,
      rewardPearls: 8,
      minDistance: 140,
      color: '#FFB833',
      accent: '#FFF3B0',
      stroke: '#6E4725',
      textColor: '#432711'
    },
    {
      tier: 4,
      required: 12,
      assetKey: 'vehicle_12',
      name: '重装大螃蟹',
      shortName: '大螃蟹',
      w: 162,
      h: 92,
      hoverY: 0,
      rewardMode: 'frogs', // +3 蛙
      rewardMembers: 3,
      rewardPearls: 12,
      minDistance: 280,
      color: '#EF4444',
      accent: '#FDBA74',
      stroke: '#7F1D1D',
      textColor: '#FFFDF7'
    },
    {
      tier: 5,
      required: 16,
      assetKey: 'vehicle_16',
      name: '牛奶飞艇',
      shortName: '牛奶飞艇',
      w: 192,
      h: 96,
      hoverY: 22, // 低空浮空飞艇
      rewardMode: 'frogs', // +4 蛙
      rewardMembers: 4,
      rewardPearls: 16,
      minDistance: 460,
      color: '#FFFDF7',
      accent: '#60A5FA',
      stroke: '#1E3A8A',
      textColor: '#1E293B'
    }
  ];

  // 同步更新全局 ASSETS_CONFIG 与 NR.Config.VEHICLES，保持占位名称 100% 一致
  if (global.ASSETS_CONFIG) {
    for (var vi = 0; vi < WORLD_VEHICLES.length; vi++) {
      var vSpec = WORLD_VEHICLES[vi];
      var aCfg = global.ASSETS_CONFIG[vSpec.assetKey];
      if (aCfg) {
        aCfg.label = vSpec.name;
        aCfg.shortLabel = vSpec.shortName;
        aCfg.color = vSpec.color;
        aCfg.accent = vSpec.accent;
        aCfg.stroke = vSpec.stroke;
        aCfg.textColor = vSpec.textColor;
      }
    }
    if (global.ASSETS_CONFIG.trap_puffer) {
      global.ASSETS_CONFIG.trap_puffer.label = '暴躁刺豚';
      global.ASSETS_CONFIG.trap_puffer.shortLabel = '刺豚';
    }
    if (global.ASSETS_CONFIG.trap_roomba) {
      global.ASSETS_CONFIG.trap_roomba.label = '暴走扫地机';
      global.ASSETS_CONFIG.trap_roomba.shortLabel = '扫地机';
    }
  }
  if (NR.Config) {
    NR.Config.VEHICLES = WORLD_VEHICLES;
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function getThemes() {
    if (NR.Config && NR.Config.THEMES && NR.Config.THEMES.length >= 2) {
      return NR.Config.THEMES;
    }
    return [
      {
        id: 'lotus_pond',
        name: '奶香荷塘',
        subtitle: '巨型荷叶、奶盒小屋与清甜池塘',
        skyTop: '#4FB9F5',
        skyMid: '#98E0FF',
        skyBottom: '#FFF3D6',
        sunColor: '#FFF59D',
        cloudColor: 'rgba(255, 253, 245, 0.9)',
        farHillColor: '#8EDB9E',
        midHillColor: '#5DC27A',
        propPrimary: '#3DA35D',
        propSecondary: '#FFFFFF',
        propAccent: '#FF9EBB',
        groundTop: '#F7C46C',
        groundEdge: '#FFF7E0',
        groundBody: '#B87442',
        groundGrid: '#9C5C2E',
        pitLiquidTop: '#FFF8E7',
        pitLiquidBody: '#AEDFF7',
        waterfallColor: '#FFFDF7',
        waterfallFoam: '#FFE599'
      },
      {
        id: 'cheese_town',
        name: '甜品奶酪小镇',
        subtitle: '芝士塔、风车工坊与草莓冰淇淋山',
        skyTop: '#63B8FF',
        skyMid: '#B9E3FF',
        skyBottom: '#FFE0C2',
        sunColor: '#FFE066',
        cloudColor: 'rgba(255, 244, 232, 0.92)',
        farHillColor: '#FFC2D4',
        midHillColor: '#FFE08A',
        propPrimary: '#FFD147',
        propSecondary: '#E8A86B',
        propAccent: '#FF7597',
        groundTop: '#F3B45A',
        groundEdge: '#FFF5DB',
        groundBody: '#9F5C33',
        groundGrid: '#7C4321',
        pitLiquidTop: '#FFF4DC',
        pitLiquidBody: '#F2CFA0',
        waterfallColor: '#FFF8E7',
        waterfallFoam: '#FFC8DD'
      }
    ];
  }

  // =========================================================================
  // 2. 世界生成器与场景渲染器（World）
  // =========================================================================
  function World() {
    this.themes = getThemes();
    this.themeSwitchMeters = (NR.Config && NR.Config.THEME_SWITCH_METERS) || 800;

    this.segments = [];
    this.pearls = [];
    this.npcs = [];
    this.mysteryBoxes = [];
    this.vehicles = [];
    this.traps = [];
    this.particles = [];
    this.popTexts = [];

    // 3 层视差滚动位移与距离统计
    this.distancePx = 0;
    this.distanceMeters = 0;
    this.bgScrollFar = 0;
    this.bgScrollMid = 0;
    this.bgScrollNear = 0;

    // 800m 牛奶瀑布转场状态
    this.themeIndex = 0;
    this.prevThemeIndex = 0;
    this.nextThemeSwitchAt = this.themeSwitchMeters;
    this.waterfall = {
      active: false,
      x: P.VIEW_W + 180,
      width: 240,
      speed: 980,
      fromThemeIndex: 0,
      toThemeIndex: 1,
      drops: []
    };

    // 定时生成器状态
    this.segmentCounter = 0;
    this.nextBoxMeter = 90;
    this.gooseCooldown = 9.5;
    this.shakeMag = 0;

    this.reset();
  }

  World.prototype.reset = function () {
    this.themes = getThemes();
    this.segments = [];
    this.pearls = [];
    this.npcs = [];
    this.mysteryBoxes = [];
    this.vehicles = [];
    this.traps = [];
    this.particles = [];
    this.popTexts = [];

    this.distancePx = 0;
    this.distanceMeters = 0;
    this.bgScrollFar = 0;
    this.bgScrollMid = 0;
    this.bgScrollNear = 0;

    this.themeIndex = 0;
    this.prevThemeIndex = 0;
    this.nextThemeSwitchAt = this.themeSwitchMeters;
    this.waterfall.active = false;
    this.waterfall.x = P.VIEW_W + 220;
    this.waterfall.drops = [];

    this.segmentCounter = 0;
    this.nextBoxMeter = 85;
    this.gooseCooldown = 8.5;
    this.shakeMag = 0;

    // 铺设安全宽敞的起步跑道（约 1150px），开场立刻有珍珠弧线、1 个可同化路人和 1 个 2 人牛奶桶教学体验
    var startSeg = {
      x: -80,
      w: 1180,
      y: P.GROUND_Y,
      hasBridge: false,
      themeIdx: 0
    };
    this.segments.push(startSeg);

    this.spawnPearlArc(420, P.GROUND_Y - 26, 6, 36, 56);
    this._spawnNpc(670, P.GROUND_Y);
    this._spawnVehicle(WORLD_VEHICLES[0], 890, P.GROUND_Y);

    // 预生成足够宽的后续地形
    this._ensureGeneratedAhead(1, 0);
  };

  World.prototype.getCurrentTheme = function () {
    return this.themes[this.themeIndex % this.themes.length];
  };

  World.prototype.getDistanceMeters = function () {
    return this.distanceMeters;
  };

  // 计算当前路面高度（落在实心段上返回该段顶沿 Y，悬崖缺口上方返回 Infinity）
  World.prototype.getGroundYAt = function (screenX, prevFootY, entityW) {
    var halfW = (entityW || 32) * 0.34;
    var leftX = screenX - halfW;
    var rightX = screenX + halfW;
    var bestY = Infinity;

    for (var i = 0; i < this.segments.length; i++) {
      var seg = this.segments[i];
      if (rightX > seg.x + 2 && leftX < seg.x + seg.w - 2) {
        // 允许从上方落到高低差路面上
        if (prevFootY == null || prevFootY <= seg.y + 24) {
          if (seg.y < bestY) bestY = seg.y;
        }
      }
    }
    return bestY;
  };

  // =========================================================================
  // 3. 实体生成工具（珍珠弧线 / 爆散珍珠 / NPC / 奶茶箱 / 5级载具 / 3类陷阱）
  // =========================================================================
  World.prototype.spawnPearlArc = function (startX, baseY, count, spacing, arcHeight) {
    var n = Math.max(1, count || 5);
    var step = spacing || 34;
    var peak = arcHeight != null ? arcHeight : 54;
    for (var i = 0; i < n; i++) {
      var t = n > 1 ? i / (n - 1) : 0.5;
      var lift = Math.sin(t * Math.PI) * peak;
      this.pearls.push({
        x: startX + i * step,
        y: baseY - lift,
        w: 22,
        h: 22,
        vx: 0,
        vy: 0,
        bouncy: false,
        collected: false,
        phase: i * 0.45
      });
    }
  };

  // 供巨无霸激光、忍者自动斩击、推翻载具爆出弹跳珍珠（与 swarm.js 接口完全对齐）
  World.prototype.spawnPearlsAt = function (cx, cy, count) {
    var n = Math.max(1, count || 3);
    for (var i = 0; i < n; i++) {
      var spread = n > 1 ? (i / (n - 1) - 0.5) * 2 : 0;
      this.pearls.push({
        x: cx - 11 + spread * 18,
        y: cy - 11,
        w: 22,
        h: 22,
        vx: spread * 130 + (Math.random() - 0.5) * 40,
        vy: -240 - Math.random() * 140,
        bouncy: true,
        floorY: Math.min(P.GROUND_Y - 24, cy + 28),
        collected: false,
        phase: Math.random() * Math.PI * 2
      });
    }
  };

  World.prototype._spawnNpc = function (x, groundY) {
    var role =
      NR.Config && typeof NR.Config.pickWeightedMember === 'function'
        ? NR.Config.pickWeightedMember()
        : pickRandom(
            (NR.Config && NR.Config.MEMBER_POOL) || [
              { id: 'naidan', name: '奶蛋', assetKey: 'member_naidan' },
              { id: 'xiaonaigua', name: '小奶蛙', assetKey: 'member_xiaonaigua' },
              { id: 'naishu', name: '奶鼠', assetKey: 'member_naishu' },
              { id: 'naigou', name: '奶狗', assetKey: 'member_naigou' },
              { id: 'naitu', name: '奶兔', assetKey: 'member_naitu' },
              { id: 'naiji', name: '奶鸡', assetKey: 'member_naiji' }
            ]
          );
    var isEgg = !!role.isEasterEgg;
    var w = isEgg ? 42 : 34;
    var h = isEgg ? 48 : 40;
    this.npcs.push({
      x: x,
      y: groundY - h,
      w: w,
      h: h,
      roleId: role.id,
      assetKey: role.assetKey || 'npc_survivor',
      roleName: role.name,
      isEasterEgg: isEgg,
      collected: false,
      phase: Math.random() * Math.PI * 2
    });
  };

  World.prototype._spawnMysteryBox = function (x, groundY, elevated) {
    var w = 48;
    var h = 56;
    var lift = elevated ? 96 : 24;
    this.mysteryBoxes.push({
      x: x,
      y: groundY - h - lift,
      baseY: groundY - h - lift,
      w: w,
      h: h,
      collected: false,
      phase: Math.random() * Math.PI * 2
    });
  };

  World.prototype._spawnVehicle = function (spec, x, groundY) {
    var y = groundY - spec.h - (spec.hoverY || 0);
    this.vehicles.push({
      tier: spec.tier,
      required: spec.required,
      assetKey: spec.assetKey,
      name: spec.name,
      shortName: spec.shortName,
      rewardMode: spec.rewardMode,
      rewardMembers: spec.rewardMembers,
      altRewardPearls: spec.altRewardPearls || 0,
      rewardPearls: spec.rewardPearls || 0,
      x: x,
      y: y,
      baseY: y,
      hoverY: spec.hoverY || 0,
      w: spec.w,
      h: spec.h,
      flipped: false,
      destroyed: false,
      vx: 0,
      vy: 0,
      rot: 0,
      vRot: 0,
      fade: 1,
      phase: Math.random() * Math.PI * 2
    });
  };

  World.prototype._pickVehicleSpec = function (swarmCount, meters) {
    // 结合当前距离与队伍人数挑选合适等级载具（既有能立刻撞翻的爽快载具，也有激励凑人数的进阶载具）
    var eligible = [];
    for (var i = 0; i < WORLD_VEHICLES.length; i++) {
      var v = WORLD_VEHICLES[i];
      if (meters >= v.minDistance || swarmCount >= v.required - 2) {
        eligible.push(v);
      }
    }
    if (eligible.length === 0) return WORLD_VEHICLES[0];

    // 倾向选择所需人数在 [1, swarmCount + 5] 范围内的载具，确保绝不长期出现完全无解的车队
    var weighted = [];
    for (var j = 0; j < eligible.length; j++) {
      var item = eligible[j];
      var weight = 2;
      if (item.required <= swarmCount + 2) weight = 5;
      else if (item.required <= swarmCount + 6) weight = 3;
      else weight = 1;
      for (var k = 0; k < weight; k++) weighted.push(item);
    }
    return pickRandom(weighted);
  };

  World.prototype._spawnPufferTrap = function (x, groundY) {
    var w = 44;
    var h = 40;
    this.traps.push({
      kind: 'puffer',
      assetKey: 'trap_puffer',
      name: '暴躁刺豚',
      x: x,
      y: groundY - h,
      baseY: groundY - h,
      w: w,
      h: h,
      phase: Math.random() * Math.PI * 2,
      destroyed: false,
      removed: false
    });
  };

  World.prototype._spawnRoombaTrap = function (x, groundY, segLeft, segRight) {
    var w = 54;
    var h = 28;
    // 高速迎面暴走扫地机（自带路面边界约束，不掉进悬崖）
    this.traps.push({
      kind: 'roomba',
      assetKey: 'trap_roomba',
      name: '暴走扫地机',
      x: x,
      y: groundY - h,
      w: w,
      h: h,
      extraSpeed: randRange(135, 195), // 额外向左高速暴走速度
      minRelX: segLeft,
      maxRelX: segRight,
      wheelPhase: 0,
      exhaustTimer: 0,
      destroyed: false,
      removed: false
    });
  };

  // 空中带红色 ! 预警的俯冲大白鹅
  World.prototype.spawnDivingGoose = function (targetY) {
    var spec = (NR.Config && NR.Config.TRAPS && NR.Config.TRAPS.goose) || {
      w: 64,
      h: 42,
      warningDuration: 1.15,
      diveSpeed: 660
    };
    var laneOptions = [P.GROUND_Y - 46, P.GROUND_Y - 118, P.GROUND_Y - 178];
    var y = targetY != null ? targetY : pickRandom(laneOptions);

    var goose = {
      kind: 'goose',
      assetKey: 'trap_goose',
      name: '俯冲大白鹅',
      state: 'warning', // 'warning' -> 'diving'
      warningTimer: spec.warningDuration || 1.15,
      warningDuration: spec.warningDuration || 1.15,
      diveSpeed: spec.diveSpeed || 660,
      x: P.VIEW_W + 46, // 预警期间停在视野右侧外，不会误触碰撞
      y: y,
      baseY: y,
      w: spec.w || 64,
      h: spec.h || 42,
      phase: Math.random() * Math.PI * 2,
      destroyed: false,
      removed: false
    };
    this.traps.push(goose);

    if (NR.Audio && NR.Audio.playWarning) {
      NR.Audio.playWarning();
    }
    return goose;
  };

  // 推翻 2 人牛奶桶或其它载具时，计算最终奖励（供 game.js 直接调用）
  World.prototype.resolveVehicleReward = function (veh) {
    if (!veh) return { members: 0, pearls: 0, text: '' };
    if (veh.rewardMode === 'frogOrPearls') {
      // 2 人牛奶桶：+1 蛙 或 +6 珍珠
      if (Math.random() < 0.58) {
        return { members: 1, pearls: 0, text: '牛奶桶 +1奶蛙!' };
      }
      return { members: 0, pearls: veh.altRewardPearls || 6, text: '牛奶桶 +6珍珠!' };
    }
    return {
      members: veh.rewardMembers || 1,
      pearls: veh.rewardPearls || 0,
      text: veh.name + ' +' + (veh.rewardMembers || 1) + '奶蛙!'
    };
  };

  // 触发载具被推翻抛飞动画
  World.prototype.flipVehicle = function (veh, pushSpeed) {
    if (!veh || veh.flipped) return;
    veh.flipped = true;
    veh.vx = (pushSpeed || 320) * 0.72 + 120;
    veh.vy = -440 - Math.random() * 110;
    veh.vRot = 5.5 + Math.random() * 3.5;
    this.addShake(Math.min(12, 4.5 + (veh.tier || 1) * 1.4));
    this.spawnBurst(veh.x + veh.w * 0.5, veh.y + veh.h * 0.5, veh.accent || '#FFD94A', 14);
  };

  // =========================================================================
  // 4. 程序化地形与关卡元素铺设引擎
  // =========================================================================
  // 地雷/刺豚等地面陷阱安全间距校验：严禁在悬崖落点、高台刚落地处、载具正后方紧贴生成
  World.prototype._isSafeForGroundTrap = function (trapX, trapW, seg, trapSafeMinX, trapSafeMaxRightX, projectedMeters) {
    if (trapX < trapSafeMinX) return false;
    if (trapX + trapW > trapSafeMaxRightX) return false;

    // 1. 与所有未翻覆载具保持前后安全窗口（严禁载具正后方紧贴生成地雷）
    var behindVehicleClearance = 250;
    var frontVehicleClearance = 170;
    for (var v = 0; v < this.vehicles.length; v++) {
      var veh = this.vehicles[v];
      if (!veh || veh.flipped || veh.destroyed) continue;
      if (trapX >= veh.x && trapX < veh.x + veh.w + behindVehicleClearance) {
        return false;
      }
      if (trapX + trapW > veh.x - frontVehicleClearance && trapX < veh.x + veh.w) {
        return false;
      }
    }

    // 2. 与相邻地面陷阱保持距离（前 500m~800m 大幅拉开密度）
    var minTrapGap = projectedMeters < 500 ? 520 : projectedMeters < 800 ? 400 : 280;
    var trapCenterX = trapX + trapW * 0.5;
    for (var t = 0; t < this.traps.length; t++) {
      var tr = this.traps[t];
      if (!tr || tr.removed || tr.destroyed || tr.kind === 'goose') continue;
      var otherCenterX = tr.x + tr.w * 0.5;
      if (Math.abs(trapCenterX - otherCenterX) < minTrapGap) {
        return false;
      }
    }

    return true;
  };

  World.prototype._ensureGeneratedAhead = function (swarmCount, meters) {
    var rightEdge = 0;
    var lastY = P.GROUND_Y;
    if (this.segments.length > 0) {
      var lastSeg = this.segments[this.segments.length - 1];
      rightEdge = lastSeg.x + lastSeg.w;
      lastY = lastSeg.y;
    }

    var pxPerMeter = P.PIXELS_PER_METER || 26;
    var leaderAnchorX = P.LEADER_ANCHOR_X || 235;

    while (rightEdge < P.VIEW_W + 1300) {
      this.segmentCounter += 1;

      // 1. 悬崖缺口宽度随距离温和成长，并严格限制在单跳/滑翔可稳定跨越的安全范围内
      var difficulty = clamp(meters / 1400, 0, 1);
      var hasGap = this.segmentCounter > 1 && Math.random() < (0.58 + difficulty * 0.16);
      var gapW = hasGap ? Math.round(randRange(96 + difficulty * 24, 152 + difficulty * 42)) : 0;

      // 2. 路面高度平滑微调（普通路面 / 略高甜品高台），高度差严格 <= 68px 防止跳不上去
      var targetY = P.GROUND_Y;
      var elevRoll = Math.random();
      if (elevRoll < 0.22 && lastY === P.GROUND_Y) {
        targetY = P.GROUND_Y - 56;
      } else if (elevRoll < 0.12 && lastY < P.GROUND_Y) {
        targetY = P.GROUND_Y - 84;
      } else {
        targetY = P.GROUND_Y;
      }
      if (lastY - targetY > 66) targetY = lastY - 62;

      var segX = rightEdge + gapW;
      var segW = Math.round(randRange(480, 860));

      var seg = {
        x: segX,
        w: segW,
        y: targetY,
        hasBridge: hasGap && gapW > 130 && Math.random() < 0.25,
        themeIdx: this.themeIndex
      };
      this.segments.push(seg);

      // 3. 在悬崖缺口上方铺设引导跳跃的抛物线珍珠
      if (hasGap) {
        var arcStart = rightEdge - 14;
        var arcCount = gapW > 135 ? 6 : 5;
        var arcStep = (gapW + 28) / Math.max(1, arcCount - 1);
        var arcBaseY = Math.min(lastY, targetY) - 34;
        this.spawnPearlArc(arcStart, arcBaseY, arcCount, arcStep, 76);
      }

      // 4. 计算本段地面陷阱安全区：悬崖落点与高台刚落地处留出充足起跳/缓冲窗口
      var dropDelta = Math.max(0, targetY - lastY);
      var climbDelta = Math.max(0, lastY - targetY);
      var trapStartSafeMargin = 190;
      if (hasGap) {
        trapStartSafeMargin = Math.max(trapStartSafeMargin, Math.round(230 + gapW * 0.65));
      }
      if (dropDelta > 0) {
        trapStartSafeMargin = Math.max(trapStartSafeMargin, Math.round(260 + dropDelta * 1.8));
      } else if (climbDelta > 0) {
        trapStartSafeMargin = Math.max(trapStartSafeMargin, 230);
      }
      var trapSafeMinX = segX + trapStartSafeMargin;
      var trapSafeMaxRightX = segX + segW - 165;

      // 5. 在该段路面上按安全间距排布实体（避免陷阱和载具叠在一起）
      var cursorX = segX + 105;
      var safeEndX = segX + segW - 110;
      var projectedMeters = meters + Math.max(0, (segX - leaderAnchorX) / pxPerMeter);

      // 前期（0~500m~800m）大幅降低地雷/刺豚刷新概率与单段上限
      var pufferChance =
        projectedMeters < 150
          ? 0.03
          : projectedMeters < 500
            ? 0.06
            : projectedMeters < 800
              ? 0.11
              : clamp(0.14 + ((projectedMeters - 800) / 3000) * 0.06, 0.14, 0.20);
      var roombaChance =
        projectedMeters < 120
          ? 0
          : projectedMeters < 500
            ? 0.04
            : projectedMeters < 800
              ? 0.08
              : 0.12;
      var maxPuffersOnSeg = projectedMeters < 800 ? 1 : 2;
      var puffersOnSeg = 0;

      // 是否在本段放置魔法奶茶问号箱
      var placedBoxHere = false;
      if (projectedMeters >= this.nextBoxMeter && safeEndX - cursorX > 160) {
        this._spawnMysteryBox(cursorX + 40, targetY, Math.random() < 0.55);
        this.nextBoxMeter = projectedMeters + randRange(135, 195);
        cursorX += 185;
        placedBoxHere = true;
      }

      var npcThreshold = 0.24;
      var vehicleThreshold = 0.50;
      var pufferThreshold = vehicleThreshold + pufferChance;
      var roombaThreshold = pufferThreshold + roombaChance;

      while (cursorX < safeEndX) {
        var roll = Math.random();
        var remain = safeEndX - cursorX;

        if (roll < npcThreshold && remain >= 140) {
          // 路边可同化 NPC（偶尔配小段珍珠引导）
          this._spawnNpc(cursorX, targetY);
          if (Math.random() < 0.45 && remain >= 210) {
            this.spawnPearlArc(cursorX + 54, targetY - 24, 4, 30, 32);
            cursorX += 195;
          } else {
            cursorX += 155;
          }
        } else if (roll < vehicleThreshold && remain >= 210) {
          // 5 级人数门槛甜点载具
          var vSpec = this._pickVehicleSpec(swarmCount || 1, projectedMeters);
          if (remain >= vSpec.w + 90) {
            this._spawnVehicle(vSpec, cursorX, targetY);
            // 载具上方偶尔加一串高跳珍珠奖励
            if (Math.random() < 0.5) {
              this.spawnPearlArc(cursorX + 12, targetY - vSpec.h - (vSpec.hoverY || 0) - 34, 4, Math.max(26, (vSpec.w - 24) / 3), 36);
            }
            cursorX += vSpec.w + 150;
          } else {
            this.spawnPearlArc(cursorX, targetY - 24, 4, 30, 38);
            cursorX += 150;
          }
        } else if (
          roll < pufferThreshold &&
          remain >= 150 &&
          puffersOnSeg < maxPuffersOnSeg &&
          this._isSafeForGroundTrap(cursorX + 36, 44, seg, trapSafeMinX, trapSafeMaxRightX, projectedMeters)
        ) {
          // 暴躁刺豚 + 上方引导起跳的抛物线珍珠（已通过落点/载具/密度安全校验）
          this._spawnPufferTrap(cursorX + 36, targetY);
          puffersOnSeg += 1;
          this.spawnPearlArc(cursorX - 18, targetY - 28, 5, 34, 68);
          cursorX += 215;
        } else if (
          roll < roombaThreshold &&
          remain >= 220 &&
          projectedMeters >= 120 &&
          this._isSafeForGroundTrap(cursorX + 90, 54, seg, trapSafeMinX, trapSafeMaxRightX, projectedMeters)
        ) {
          // 地面高速暴走扫地机（限制巡逻左边界，不侵入悬崖落点或载具正后方）
          var roombaMinX = Math.max(trapSafeMinX, segX + 18);
          for (var rv = 0; rv < this.vehicles.length; rv++) {
            var rVeh = this.vehicles[rv];
            if (!rVeh || rVeh.flipped || rVeh.destroyed) continue;
            if (rVeh.x < cursorX + 90 && rVeh.x + rVeh.w > segX) {
              roombaMinX = Math.max(roombaMinX, rVeh.x + rVeh.w + 220);
            }
          }
          var roombaMaxX = segX + segW - 24;
          if (roombaMaxX - roombaMinX >= 140 && cursorX + 90 >= roombaMinX) {
            this._spawnRoombaTrap(cursorX + 90, targetY, roombaMinX, roombaMaxX);
            this.spawnPearlArc(cursorX + 10, targetY - 36, 4, 34, 58);
            cursorX += 235;
          } else {
            var fallbackCnt = Math.min(5, Math.max(3, Math.floor(remain / 36)));
            this.spawnPearlArc(cursorX, targetY - 26, fallbackCnt, 34, 54);
            cursorX += fallbackCnt * 34 + 95;
          }
        } else {
          // 纯粹爽快的抛物线珍珠阵
          var cnt = Math.min(6, Math.max(3, Math.floor(remain / 36)));
          this.spawnPearlArc(cursorX, targetY - 26, cnt, 34, placedBoxHere ? 42 : 58);
          cursorX += cnt * 34 + 95;
        }
      }

      rightEdge = segX + segW;
      lastY = targetY;
    }
  };

  // =========================================================================
  // 5. 800m 牛奶瀑布过渡与粒子/震屏工具
  // =========================================================================
  World.prototype._triggerWaterfallTransition = function (callbacks) {
    var nextIdx = (this.themeIndex + 1) % this.themes.length;
    this.waterfall.active = true;
    this.waterfall.x = P.VIEW_W + 180;
    this.waterfall.fromThemeIndex = this.themeIndex;
    this.waterfall.toThemeIndex = nextIdx;
    this.waterfall.drops = [];

    for (var i = 0; i < 42; i++) {
      this.waterfall.drops.push({
        ox: (Math.random() - 0.5) * this.waterfall.width,
        y: Math.random() * P.VIEW_H,
        vy: 360 + Math.random() * 340,
        r: 5 + Math.random() * 11
      });
    }

    this.prevThemeIndex = this.themeIndex;
    this.themeIndex = nextIdx;
    this.addShake(6);

    if (NR.Audio && NR.Audio.playWaterfall) {
      NR.Audio.playWaterfall();
    }
    if (callbacks && callbacks.onThemeSwitch) {
      callbacks.onThemeSwitch(this.themes[nextIdx], Math.floor(this.distanceMeters));
    }
  };

  World.prototype.addShake = function (amount) {
    this.shakeMag = Math.min(18, Math.max(this.shakeMag, amount || 0));
  };

  World.prototype.getShakeOffset = function () {
    if (this.shakeMag <= 0.25) return { x: 0, y: 0 };
    var a = Math.random() * Math.PI * 2;
    return { x: Math.cos(a) * this.shakeMag, y: Math.sin(a) * this.shakeMag };
  };

  World.prototype.spawnBurst = function (x, y, color, count) {
    var n = count || 10;
    for (var i = 0; i < n; i++) {
      var a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.4;
      var spd = 70 + Math.random() * 180;
      this.particles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 60,
        r: 3.5 + Math.random() * 4.5,
        color: i % 3 === 0 ? '#FFFDF7' : (color || '#FFD94A'),
        life: 0.35 + Math.random() * 0.28,
        maxLife: 0.63,
        gravity: 480
      });
    }
  };

  World.prototype.spawnPopText = function (x, y, text, color) {
    this.popTexts.push({
      x: x,
      y: y,
      vy: -62,
      text: text,
      color: color || '#FFD94A',
      life: 0.95,
      maxLife: 0.95
    });
  };

  // =========================================================================
  // 6. 主更新循环（供 game.js 调用）
  // =========================================================================
  World.prototype.update = function (dt, runSpeed, swarmCount, timeSec, callbacks) {
    var spd = Math.max(0, runSpeed || 0);
    var dx = spd * dt;
    var cb = callbacks || {};

    // 1. 距离累计与 3 层视差滚动
    this.distancePx += dx;
    this.distanceMeters = this.distancePx / (P.PIXELS_PER_METER || 26);
    this.bgScrollFar += dx * 0.14;
    this.bgScrollMid += dx * 0.38;
    this.bgScrollNear += dx * 0.68;

    // 每 800m 触发一次牛奶瀑布切换主题
    if (this.distanceMeters >= this.nextThemeSwitchAt && !this.waterfall.active) {
      this.nextThemeSwitchAt += this.themeSwitchMeters;
      this._triggerWaterfallTransition(cb);
    }

    if (this.waterfall.active) {
      this.waterfall.x -= this.waterfall.speed * dt;
      for (var d = 0; d < this.waterfall.drops.length; d++) {
        var drop = this.waterfall.drops[d];
        drop.y += drop.vy * dt;
        if (drop.y > P.VIEW_H + 20) drop.y = -20;
      }
      if (this.waterfall.x + this.waterfall.width * 0.6 < -60) {
        this.waterfall.active = false;
      }
    }

    // 2. 推进地面路段并清理离屏段
    for (var s = this.segments.length - 1; s >= 0; s--) {
      this.segments[s].x -= dx;
      if (this.segments[s].x + this.segments[s].w < -220) {
        this.segments.splice(s, 1);
      }
    }

    // 3. 更新珍珠（静态弧线珍珠随世界左移；爆散珍珠自带弹跳物理）
    for (var p = this.pearls.length - 1; p >= 0; p--) {
      var pearl = this.pearls[p];
      if (pearl.collected) {
        this.pearls.splice(p, 1);
        continue;
      }
      if (pearl.bouncy) {
        pearl.vy += 980 * dt;
        pearl.x += (pearl.vx - spd * 0.55) * dt;
        pearl.y += pearl.vy * dt;
        if (pearl.y >= pearl.floorY) {
          pearl.y = pearl.floorY;
          pearl.vy *= -0.45;
          pearl.vx *= 0.72;
          if (Math.abs(pearl.vy) < 40) {
            pearl.bouncy = false;
            pearl.vy = 0;
            pearl.vx = 0;
          }
        }
      } else {
        pearl.x -= dx;
      }
      if (pearl.x + pearl.w < -80 || pearl.y > P.VIEW_H + 80) {
        this.pearls.splice(p, 1);
      }
    }

    // 4. 更新路边 NPC
    for (var n = this.npcs.length - 1; n >= 0; n--) {
      var npc = this.npcs[n];
      npc.x -= dx;
      if (npc.collected || npc.x + npc.w < -80) {
        this.npcs.splice(n, 1);
      }
    }

    // 5. 更新魔法奶茶问号箱
    for (var b = this.mysteryBoxes.length - 1; b >= 0; b--) {
      var box = this.mysteryBoxes[b];
      box.x -= dx;
      box.y = box.baseY + Math.sin(timeSec * 4.5 + box.phase) * 6;
      if (box.collected || box.x + box.w < -90) {
        this.mysteryBoxes.splice(b, 1);
      }
    }

    // 6. 更新 5 级载具（含被推翻后的抛飞旋转与浮空飞艇上下微浮）
    for (var v = this.vehicles.length - 1; v >= 0; v--) {
      var veh = this.vehicles[v];
      if (veh.flipped) {
        veh.vy += 1260 * dt;
        veh.x += (veh.vx - spd * 0.35) * dt;
        veh.y += veh.vy * dt;
        veh.rot += veh.vRot * dt;
        veh.fade = Math.max(0, veh.fade - dt * 0.85);
        if (veh.y > P.VIEW_H + 180 || veh.fade <= 0) {
          this.vehicles.splice(v, 1);
        }
      } else {
        veh.x -= dx;
        if (veh.hoverY > 0) {
          veh.y = veh.baseY + Math.sin(timeSec * 3.8 + veh.phase) * 7;
        }
        if (veh.x + veh.w < -160) {
          this.vehicles.splice(v, 1);
        }
      }
    }

    // 7. 定时触发空中俯冲大白鹅（100m 后开始周期性来袭，随距离略加快频率）
    if (this.distanceMeters >= 90 && spd > 50) {
      this.gooseCooldown -= dt;
      if (this.gooseCooldown <= 0) {
        this.spawnDivingGoose();
        var diffFactor = clamp(this.distanceMeters / 1600, 0, 1);
        this.gooseCooldown = randRange(7.2 - diffFactor * 2.4, 11.2 - diffFactor * 3.0);
      }
    }

    // 8. 更新 3 类致命陷阱
    for (var t = this.traps.length - 1; t >= 0; t--) {
      var tr = this.traps[t];
      if (tr.removed || tr.destroyed) {
        this.traps.splice(t, 1);
        continue;
      }

      if (tr.kind === 'puffer') {
        tr.x -= dx;
        tr.y = tr.baseY - Math.abs(Math.sin(timeSec * 4.6 + tr.phase)) * 8;
      } else if (tr.kind === 'roomba') {
        // 暴走扫地机迎面高速冲刺，遇路段左沿后停止越出悬崖
        tr.minRelX -= dx;
        tr.maxRelX -= dx;
        tr.x -= dx + tr.extraSpeed * dt;
        if (tr.x < tr.minRelX) {
          tr.x = tr.minRelX;
          tr.extraSpeed = -Math.abs(tr.extraSpeed) * 0.65; // 碰到悬崖边反向巡逻
        } else if (tr.x + tr.w > tr.maxRelX) {
          tr.x = tr.maxRelX - tr.w;
          tr.extraSpeed = Math.abs(tr.extraSpeed);
        }
        tr.wheelPhase += dt * 16;

        // 暴走扫地机尾气烟团与警示火星粒子
        tr.exhaustTimer = (tr.exhaustTimer || 0) - dt;
        if (tr.exhaustTimer <= 0 && tr.x > -40 && tr.x < P.VIEW_W + 40 && this.particles.length < 180) {
          tr.exhaustTimer = 0.055 + Math.random() * 0.04;
          var goingLeft = tr.extraSpeed >= 0;
          var tailX = goingLeft ? tr.x + tr.w - 2 : tr.x + 2;
          var tailDir = goingLeft ? 1 : -1;
          var isSpark = Math.random() < 0.25;
          this.particles.push({
            x: tailX,
            y: tr.y + tr.h - 8 + (Math.random() - 0.5) * 6,
            vx: tailDir * (45 + Math.random() * 55) - spd * 0.22,
            vy: isSpark ? -65 - Math.random() * 45 : -28 - Math.random() * 24,
            r: isSpark ? 2.4 + Math.random() * 1.4 : 5.5 + Math.random() * 4.5,
            color: isSpark ? '#FB7185' : 'rgba(226, 232, 240, 0.82)',
            life: isSpark ? 0.24 : 0.42 + Math.random() * 0.2,
            maxLife: isSpark ? 0.24 : 0.62,
            gravity: isSpark ? 190 : -26,
            softSmoke: !isSpark
          });
        }
      } else if (tr.kind === 'goose') {
        if (tr.state === 'warning') {
          tr.warningTimer -= dt;
          if (tr.warningTimer <= 0) {
            tr.state = 'diving';
            tr.x = P.VIEW_W + 18;
          }
        } else {
          tr.x -= tr.diveSpeed * dt;
          tr.y = tr.baseY + Math.sin(timeSec * 11 + tr.phase) * 9;
        }
      }

      if (tr.kind !== 'goose' && tr.x + tr.w < -120) {
        this.traps.splice(t, 1);
      } else if (tr.kind === 'goose' && tr.state === 'diving' && tr.x + tr.w < -140) {
        this.traps.splice(t, 1);
      }
    }

    // 9. 更新粒子、飘字与震屏衰减
    if (this.shakeMag > 0) {
      this.shakeMag *= Math.pow(0.02, dt);
      if (this.shakeMag < 0.25) this.shakeMag = 0;
    }

    for (var i = this.particles.length - 1; i >= 0; i--) {
      var pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += (pt.gravity || 0) * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    for (var j = this.popTexts.length - 1; j >= 0; j--) {
      var ft = this.popTexts[j];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) this.popTexts.splice(j, 1);
    }

    // 10. 持续向右侧补齐新地形与实体
    this._ensureGeneratedAhead(swarmCount, this.distanceMeters);
  };

  // =========================================================================
  // 7. 渲染管线（3层视差背景 + 牛奶瀑布分屏切换 + 地形与全实体 + 红色 ! 预警）
  // =========================================================================
  World.prototype.drawBackground = function (ctx, timeSec) {
    var t = timeSec || 0;
    if (this.waterfall.active) {
      var splitX = clamp(this.waterfall.x, 0, P.VIEW_W);

      // 瀑布左侧：旧主题
      if (splitX > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, splitX, P.VIEW_H);
        ctx.clip();
        this._drawThemeLayers(ctx, this.themes[this.waterfall.fromThemeIndex], t);
        ctx.restore();
      }

      // 瀑布右侧：新主题
      if (splitX < P.VIEW_W) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(splitX, 0, P.VIEW_W - splitX, P.VIEW_H);
        ctx.clip();
        this._drawThemeLayers(ctx, this.themes[this.waterfall.toThemeIndex], t);
        ctx.restore();
      }
    } else {
      this._drawThemeLayers(ctx, this.getCurrentTheme(), t);
    }
  };

  // 3 层视差背景渲染
  World.prototype._drawThemeLayers = function (ctx, theme, timeSec) {
    var w = P.VIEW_W;
    var h = P.VIEW_H;

    // 0. 渐变晴空
    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(0.58, theme.skyMid);
    sky.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 柔和暖日
    ctx.save();
    ctx.fillStyle = 'rgba(255, 250, 200, 0.32)';
    ctx.beginPath();
    ctx.arc(w - 125, 86, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.sunColor;
    ctx.beginPath();
    ctx.arc(w - 125, 86, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // --- 第 1 层（远景 0.14x）：漂浮奶油云 + 绵延甜点远山 ---
    this._drawClouds(ctx, this.bgScrollFar, theme.cloudColor, timeSec);
    this._drawWaveHills(ctx, this.bgScrollFar * 1.1, 355, 68, theme.farHillColor);

    // --- 第 2 层（中景 0.38x）：主题标志性地标建筑群 ---
    this._drawMidLandmarks(ctx, this.bgScrollMid, theme, timeSec);

    // --- 第 3 层（近景 0.68x）：贴近路面的草丛/荷叶/饼干护栏装饰 ---
    this._drawNearDecor(ctx, this.bgScrollNear, theme, timeSec);
  };

  World.prototype._drawClouds = function (ctx, shift, color, timeSec) {
    ctx.fillStyle = color;
    var span = 270;
    var off = ((shift + timeSec * 10) % span + span) % span;
    for (var x = -off - span; x < P.VIEW_W + span; x += span) {
      var cy = 84 + Math.sin(x * 0.018) * 20;
      ctx.beginPath();
      ctx.arc(x, cy, 24, 0, Math.PI * 2);
      ctx.arc(x + 24, cy - 11, 30, 0, Math.PI * 2);
      ctx.arc(x + 54, cy - 5, 25, 0, Math.PI * 2);
      ctx.arc(x + 28, cy + 8, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  World.prototype._drawWaveHills = function (ctx, shift, baseY, amp, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, P.VIEW_H);
    var step = 36;
    for (var x = 0; x <= P.VIEW_W + step; x += step) {
      var wx = x + shift;
      var y = baseY - Math.abs(Math.sin(wx * 0.0042)) * amp - Math.sin(wx * 0.011) * 14;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(P.VIEW_W, P.VIEW_H);
    ctx.closePath();
    ctx.fill();
  };

  World.prototype._drawMidLandmarks = function (ctx, shift, theme, timeSec) {
    var span = 340;
    var off = ((shift % span) + span) % span;
    var baseY = P.GROUND_Y + 6;
    var isLotus = theme.id === 'lotus_pond';

    for (var x = -off - span; x < P.VIEW_W + span; x += span) {
      if (isLotus) {
        // 奶香荷塘：牛奶盒小屋 + 巨型荷叶伞 + 荷花
        // 牛奶盒小屋
        ctx.fillStyle = '#F8FBFF';
        ctx.strokeStyle = '#6E8BA6';
        ctx.lineWidth = 2;
        ctx.fillRect(x + 36, baseY - 124, 72, 124);
        ctx.strokeRect(x + 36, baseY - 124, 72, 124);
        ctx.fillStyle = '#CFE9FF';
        ctx.beginPath();
        ctx.moveTo(x + 36, baseY - 124);
        ctx.lineTo(x + 72, baseY - 156);
        ctx.lineTo(x + 108, baseY - 124);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 屋顶条纹雨棚 + 中文标识
        ctx.fillStyle = '#FF7E9D';
        ctx.fillRect(x + 48, baseY - 62, 48, 12);
        ctx.fillStyle = '#4A7EB5';
        ctx.font = '900 15px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('牛奶', x + 72, baseY - 88);

        // 巨型荷叶伞
        ctx.strokeStyle = '#2B7A44';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x + 210, baseY);
        ctx.quadraticCurveTo(x + 216, baseY - 65, x + 206, baseY - 118);
        ctx.stroke();

        ctx.fillStyle = theme.propPrimary;
        ctx.strokeStyle = '#246638';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x + 206, baseY - 120, 56, 16, -0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 粉红荷花
        ctx.fillStyle = theme.propAccent;
        ctx.beginPath();
        ctx.arc(x + 286, baseY - 14, 14, Math.PI, 0);
        ctx.fill();
      } else {
        // 甜品奶酪小镇：孔洞芝士塔 + 华夫风车 + 草莓冰淇淋山
        // 草莓冰淇淋尖顶山
        ctx.fillStyle = '#FFB3C6';
        ctx.beginPath();
        ctx.moveTo(x + 10, baseY);
        ctx.quadraticCurveTo(x + 62, baseY - 165, x + 118, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FF7597';
        ctx.beginPath();
        ctx.arc(x + 64, baseY - 118, 14, 0, Math.PI * 2);
        ctx.fill();

        // 孔洞芝士高塔
        ctx.fillStyle = theme.propPrimary;
        ctx.strokeStyle = '#B87B14';
        ctx.lineWidth = 2;
        ctx.fillRect(x + 144, baseY - 134, 72, 134);
        ctx.strokeRect(x + 144, baseY - 134, 72, 134);
        ctx.fillStyle = '#E6A817';
        ctx.beginPath();
        ctx.arc(x + 165, baseY - 100, 9, 0, Math.PI * 2);
        ctx.arc(x + 194, baseY - 64, 11, 0, Math.PI * 2);
        ctx.arc(x + 166, baseY - 36, 7, 0, Math.PI * 2);
        ctx.fill();

        // 饼干风车工坊（带旋转叶片）
        ctx.fillStyle = '#F2D0A4';
        ctx.strokeStyle = '#8C592B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 252, baseY);
        ctx.lineTo(x + 264, baseY - 112);
        ctx.lineTo(x + 298, baseY - 112);
        ctx.lineTo(x + 310, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.save();
        ctx.translate(x + 281, baseY - 102);
        ctx.rotate(timeSec * 0.9);
        ctx.fillStyle = '#E8A86B';
        ctx.strokeStyle = '#6E4725';
        ctx.lineWidth = 1.6;
        for (var b = 0; b < 4; b++) {
          ctx.rotate(Math.PI * 0.5);
          ctx.fillRect(-5, -48, 10, 44);
          ctx.strokeRect(-5, -48, 10, 44);
        }
        ctx.restore();
      }
    }
  };

  World.prototype._drawNearDecor = function (ctx, shift, theme) {
    var span = 180;
    var off = ((shift % span) + span) % span;
    var baseY = P.GROUND_Y + 4;
    ctx.fillStyle = theme.midHillColor;
    for (var x = -off - span; x < P.VIEW_W + span; x += span) {
      ctx.beginPath();
      ctx.arc(x + 40, baseY, 26, Math.PI, 0);
      ctx.arc(x + 68, baseY, 20, Math.PI, 0);
      ctx.arc(x + 128, baseY, 22, Math.PI, 0);
      ctx.fill();
    }
  };

  // 绘制路面、深坑奶池、实体、特效及前景牛奶瀑布
  World.prototype.drawWorld = function (ctx, timeSec, swarmCount, canCrushVehicles) {
    var t = timeSec || 0;
    var theme = this.getCurrentTheme();

    // 1. 底部悬崖奶香池塘 / 奶昔河液面（位于路面下方）
    var liquidY = P.VIEW_H - 54;
    ctx.fillStyle = theme.pitLiquidBody;
    ctx.fillRect(0, liquidY, P.VIEW_W, 56);
    ctx.fillStyle = theme.pitLiquidTop;
    ctx.beginPath();
    ctx.moveTo(0, liquidY + 12);
    for (var lx = 0; lx <= P.VIEW_W + 24; lx += 24) {
      ctx.lineTo(lx, liquidY + Math.sin(lx * 0.045 + t * 4.2) * 4);
    }
    ctx.lineTo(P.VIEW_W, liquidY + 16);
    ctx.lineTo(0, liquidY + 16);
    ctx.closePath();
    ctx.fill();

    // 2. 程序化甜品华夫饼路面路段
    for (var s = 0; s < this.segments.length; s++) {
      this._drawSegment(ctx, this.segments[s], theme);
    }

    // 3. 抛物线珍珠
    for (var p = 0; p < this.pearls.length; p++) {
      var pearl = this.pearls[p];
      if (pearl.collected || pearl.x + pearl.w < -40 || pearl.x > P.VIEW_W + 40) continue;
      var bob = pearl.bouncy ? 0 : Math.sin(t * 5.2 + pearl.phase) * 3.5;
      if (NR.Assets && NR.Assets.draw) {
        NR.Assets.draw(ctx, 'pearl', pearl.x, pearl.y + bob, pearl.w, pearl.h, { fontSize: 10 });
      }
    }

    // 4. 路边可同化 NPC（稀有彩蛋奔跑奶蛙在路边原地全力摆臂热身 + 金色招手气泡！）
    for (var n = 0; n < this.npcs.length; n++) {
      var npc = this.npcs[n];
      if (npc.collected || npc.x + npc.w < -40 || npc.x > P.VIEW_W + 40) continue;
      if (npc.isEasterEgg) {
        if (NR.Assets && NR.Assets.draw) {
          NR.Assets.draw(ctx, 'member_runner_naigua', npc.x, npc.y, npc.w, npc.h, {
            animPhase: t * 14 + npc.phase,
            inAir: false,
            drawShadow: true,
            showAura: true
          });
        }
        ctx.save();
        var eggPulse = Math.sin(t * 9 + npc.phase) * 2.5;
        ctx.fillStyle = '#FEF3C7';
        ctx.strokeStyle = '#D97706';
        ctx.lineWidth = 2;
        if (NR.Assets && NR.Assets.traceRoundRect) {
          NR.Assets.traceRoundRect(ctx, npc.x - 16, npc.y - 26 + eggPulse, 74, 20, 9);
          ctx.fill();
          ctx.stroke();
        }
        ctx.font = '900 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#B45309';
        ctx.fillText('★彩蛋·奔跑蛙', npc.x + 21, npc.y - 16 + eggPulse);
        ctx.restore();
        continue;
      }

      var hop = -Math.abs(Math.sin(t * 6.5 + npc.phase)) * 6;
      if (NR.Assets && NR.Assets.draw) {
        NR.Assets.draw(ctx, 'npc_survivor', npc.x, npc.y + hop, npc.w, npc.h, {
          label: npc.roleName || '救我',
          fontSize: 10
        });
      }
      // 头顶招手气泡
      ctx.save();
      ctx.fillStyle = '#FFFDF7';
      ctx.strokeStyle = '#6E4725';
      ctx.lineWidth = 1.6;
      if (NR.Assets && NR.Assets.traceRoundRect) {
        NR.Assets.traceRoundRect(ctx, npc.x - 4, npc.y + hop - 22, 42, 18, 8);
        ctx.fill();
        ctx.stroke();
      }
      ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#D9468F';
      ctx.fillText('带我走', npc.x + 17, npc.y + hop - 13);
      ctx.restore();
    }

    // 5. 魔法奶茶问号箱
    for (var b = 0; b < this.mysteryBoxes.length; b++) {
      var box = this.mysteryBoxes[b];
      if (box.collected || box.x + box.w < -50 || box.x > P.VIEW_W + 50) continue;
      // 彩虹光环
      ctx.save();
      var pulse = 1 + Math.sin(t * 7 + box.phase) * 0.1;
      var glow = ctx.createRadialGradient(
        box.x + box.w * 0.5,
        box.y + box.h * 0.5,
        4,
        box.x + box.w * 0.5,
        box.y + box.h * 0.5,
        38 * pulse
      );
      glow.addColorStop(0, 'rgba(255, 232, 130, 0.72)');
      glow.addColorStop(0.55, 'rgba(232, 121, 249, 0.34)');
      glow.addColorStop(1, 'rgba(232, 121, 249, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(box.x + box.w * 0.5, box.y + box.h * 0.5, 38 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (NR.Assets && NR.Assets.draw) {
        NR.Assets.draw(ctx, 'milk_tea_box', box.x, box.y, box.w, box.h, {
          label: '奶茶?',
          fontSize: 12
        });
      }
    }

    // 6. 5 级人数门槛甜点载具（顶部清晰标出所需人数）
    for (var v = 0; v < this.vehicles.length; v++) {
      this._drawVehicle(ctx, this.vehicles[v], t, swarmCount || 1, !!canCrushVehicles);
    }

    // 7. 3 类致命陷阱（含右侧红色 ! 大白鹅预警）
    for (var trIdx = 0; trIdx < this.traps.length; trIdx++) {
      this._drawTrap(ctx, this.traps[trIdx], t);
    }
  };

  // 前景特效层（粒子、飘字与 800m 牛奶瀑布幕布，放在 swarm 之后绘制最具沉浸感）
  World.prototype.drawForeground = function (ctx, timeSec) {
    // 1. 粒子
    for (var i = 0; i < this.particles.length; i++) {
      var pt = this.particles[i];
      var a = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. 飘字
    for (var j = 0; j < this.popTexts.length; j++) {
      var ft = this.popTexts[j];
      var fa = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = fa;
      ctx.font = '900 16px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#432711';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 3. 800m 牛奶瀑布过渡幕布
    if (this.waterfall.active) {
      this._drawWaterfallCurtain(ctx, timeSec || 0);
    }
  };

  World.prototype._drawSegment = function (ctx, seg, theme) {
    if (seg.x + seg.w < -20 || seg.x > P.VIEW_W + 20) return;

    var x = Math.round(seg.x);
    var y = Math.round(seg.y);
    var w = Math.round(seg.w);
    var h = P.VIEW_H - y + 10;

    ctx.save();

    // 焦糖饼干土层底
    ctx.fillStyle = theme.groundBody;
    ctx.fillRect(x, y + 18, w, h);

    // 华夫饼格纹路面顶层
    ctx.fillStyle = theme.groundTop;
    if (NR.Assets && NR.Assets.traceRoundRect) {
      NR.Assets.traceRoundRect(ctx, x - 2, y, w + 4, 24, 9);
      ctx.fill();
    } else {
      ctx.fillRect(x, y, w, 24);
    }

    // 华夫格线
    ctx.strokeStyle = theme.groundGrid;
    ctx.lineWidth = 1.6;
    for (var gx = x + 24; gx < x + w - 8; gx += 32) {
      ctx.beginPath();
      ctx.moveTo(gx, y + 4);
      ctx.lineTo(gx, y + 22);
      ctx.stroke();
    }

    // 浓香奶油/炼乳滴落顶边
    ctx.fillStyle = theme.groundEdge;
    ctx.fillRect(x + 2, y + 1, w - 4, 6);
    for (var dx = x + 16; dx < x + w - 16; dx += 44) {
      ctx.beginPath();
      ctx.arc(dx, y + 7, 7, 0, Math.PI);
      ctx.fill();
    }

    // 外框
    ctx.strokeStyle = '#6E4725';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(x, y, w, h);

    ctx.restore();
  };

  World.prototype._drawVehicle = function (ctx, veh, timeSec, swarmCount, canCrushVehicles) {
    if (veh.x + veh.w < -120 || veh.x > P.VIEW_W + 120) return;

    ctx.save();
    ctx.globalAlpha = veh.fade;

    var cx = veh.x + veh.w * 0.5;
    var cy = veh.y + veh.h * 0.5;
    ctx.translate(cx, cy);
    if (veh.flipped) ctx.rotate(veh.rot);

    // 牛奶飞艇尾翼螺旋桨装饰
    if (veh.tier === 5 && !veh.flipped) {
      ctx.fillStyle = '#93C5FD';
      ctx.strokeStyle = '#1E3A8A';
      ctx.lineWidth = 2;
      var propH = 12 + Math.sin(timeSec * 28) * 10;
      ctx.fillRect(veh.w * 0.5 - 2, -propH * 0.5, 10, propH);
      ctx.strokeRect(veh.w * 0.5 - 2, -propH * 0.5, 10, propH);
    }

    // 核心载具绘制（自动兼容 ASSETS_CONFIG 贴图与占位图形）
    if (NR.Assets && NR.Assets.draw) {
      NR.Assets.draw(ctx, veh.assetKey, -veh.w * 0.5, -veh.h * 0.5, veh.w, veh.h, {
        label: veh.name,
        fontSize: veh.w >= 140 ? 15 : 12
      });
    }

    ctx.restore();

    // 未推翻状态：顶部清晰标出所需人数徽章（满足人数时绿光脉冲提示可冲翻！）
    if (!veh.flipped) {
      var canFlip = canCrushVehicles || swarmCount >= veh.required;
      var badgeW = 66;
      var badgeH = 26;
      var bx = veh.x + veh.w * 0.5 - badgeW * 0.5;
      var by = veh.y - badgeH - 9 + (canFlip ? Math.sin(timeSec * 10) * 2.5 : 0);

      ctx.save();
      ctx.fillStyle = canFlip ? '#22C55E' : '#F43F5E';
      ctx.strokeStyle = '#432711';
      ctx.lineWidth = 2.4;
      if (NR.Assets && NR.Assets.traceRoundRect) {
        NR.Assets.traceRoundRect(ctx, bx, by, badgeW, badgeH, 10);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(bx, by, badgeW, badgeH);
        ctx.strokeRect(bx, by, badgeW, badgeH);
      }

      // 下指小三角
      ctx.beginPath();
      ctx.moveTo(bx + badgeW * 0.5 - 5, by + badgeH - 1);
      ctx.lineTo(bx + badgeW * 0.5 + 5, by + badgeH - 1);
      ctx.lineTo(bx + badgeW * 0.5, by + badgeH + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(canFlip ? '撞! ' + veh.required : '需 ' + veh.required + ' 蛙', bx + badgeW * 0.5, by + badgeH * 0.52);
      ctx.restore();
    }
  };

  World.prototype._drawTrap = function (ctx, tr, timeSec) {
    if (tr.kind === 'goose' && tr.state === 'warning') {
      // 空中红色 ! 预警提示 + 虚线俯冲轨道
      var blink = Math.sin(timeSec * 26) > -0.25;
      var warnX = P.VIEW_W - 44;
      var warnY = tr.y + tr.h * 0.5;

      ctx.save();
      // 红色预警弹道虚线
      ctx.strokeStyle = blink ? 'rgba(239, 68, 68, 0.72)' : 'rgba(239, 68, 68, 0.25)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(80, warnY);
      ctx.lineTo(warnX - 26, warnY);
      ctx.stroke();
      ctx.setLineDash([]);

      // 右侧闪烁红色三角/圆形 ! 警报牌
      var scale = 1 + Math.sin(timeSec * 22) * 0.12;
      ctx.translate(warnX, warnY);
      ctx.scale(scale, scale);

      ctx.fillStyle = blink ? '#EF4444' : '#FCA5A5';
      ctx.strokeStyle = '#7F1D1D';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '900 24px Consolas, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('!', 0, 1);

      // 小标签提示
      ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = '#B91C1C';
      ctx.fillText('大白鹅!', 0, 32);
      ctx.restore();
      return;
    }

    if (tr.x + tr.w < -80 || tr.x > P.VIEW_W + 80) return;

    ctx.save();

    // 暴走扫地机底部警示红光与速度线
    if (tr.kind === 'roomba') {
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.7)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tr.x + tr.w + 4, tr.y + 10);
      ctx.lineTo(tr.x + tr.w + 22, tr.y + 10);
      ctx.moveTo(tr.x + tr.w + 6, tr.y + 18);
      ctx.lineTo(tr.x + tr.w + 28, tr.y + 18);
      ctx.stroke();
    }

    // 俯冲大白鹅高速气流尾迹
    if (tr.kind === 'goose') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tr.x + tr.w + 4, tr.y + 12);
      ctx.lineTo(tr.x + tr.w + 38, tr.y + 12);
      ctx.moveTo(tr.x + tr.w + 6, tr.y + 28);
      ctx.lineTo(tr.x + tr.w + 48, tr.y + 28);
      ctx.stroke();
    }

    if (NR.Assets && NR.Assets.draw) {
      NR.Assets.draw(ctx, tr.assetKey, tr.x, tr.y, tr.w, tr.h, {
        fontSize: tr.kind === 'goose' ? 12 : 10
      });
    }

    ctx.restore();
  };

  World.prototype._drawWaterfallCurtain = function (ctx, timeSec) {
    var wf = this.waterfall;
    var left = wf.x - wf.width * 0.5;
    var theme = this.themes[wf.toThemeIndex] || this.getCurrentTheme();

    ctx.save();
    var grad = ctx.createLinearGradient(left, 0, left + wf.width, 0);
    grad.addColorStop(0, 'rgba(255, 253, 247, 0)');
    grad.addColorStop(0.22, 'rgba(255, 253, 247, 0.94)');
    grad.addColorStop(0.5, theme.waterfallColor || '#FFFDF7');
    grad.addColorStop(0.78, 'rgba(255, 253, 247, 0.94)');
    grad.addColorStop(1, 'rgba(255, 253, 247, 0)');

    ctx.fillStyle = grad;
    ctx.fillRect(left, 0, wf.width, P.VIEW_H);

    // 瀑布纵向奶流高光条
    ctx.fillStyle = 'rgba(255, 232, 165, 0.5)';
    for (var k = -2; k <= 2; k++) {
      var sx = wf.x + k * 28 + Math.sin(timeSec * 12 + k) * 6;
      ctx.fillRect(sx - 5, 0, 10, P.VIEW_H);
    }

    // 下坠牛奶水珠与底部浪花泡沫
    ctx.fillStyle = theme.waterfallFoam || '#FFE599';
    for (var i = 0; i < wf.drops.length; i++) {
      var d = wf.drops[i];
      ctx.beginPath();
      ctx.arc(wf.x + d.ox, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#FFFFFF';
    for (var f = -4; f <= 4; f++) {
      var fx = wf.x + f * 26;
      var fr = 18 + Math.sin(timeSec * 14 + f) * 5;
      ctx.beginPath();
      ctx.arc(fx, P.VIEW_H - 12, fr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  NR.World = World;
  NR.WORLD_VEHICLES = WORLD_VEHICLES;
})(window);
