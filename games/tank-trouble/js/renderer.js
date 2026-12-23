(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r || 0, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, radius);
      return;
    }
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  class Renderer {
    constructor(mainCanvas, minimapCanvas) {
      this.canvas = mainCanvas;
      this.ctx = mainCanvas.getContext('2d');
      this.minimapCanvas = minimapCanvas || null;
      this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
      this.mazeWidth = mainCanvas.width;
      this.mazeHeight = mainCanvas.height;
    }

    resizeForMaze(maze) {
      if (!maze) return;
      this.mazeWidth = maze.width;
      this.mazeHeight = maze.height;

      // 合作打 Boss 大地图启用独立宽广视口并配合摄像机跟随；经典模式保持与迷宫尺寸 1:1 完全不变
      const targetW = maze.isBossArena && maze.viewportWidth ? maze.viewportWidth : maze.width;
      const targetH = maze.isBossArena && maze.viewportHeight ? maze.viewportHeight : maze.height;

      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
      if (this.minimapCanvas) {
        const aspect = maze.height / maze.width;
        const mw = 180;
        const mh = Math.max(96, Math.round(mw * aspect));
        this.minimapCanvas.width = mw;
        this.minimapCanvas.height = mh;
      }
    }

    render(world, timeSec) {
      if (!world || !world.maze) return;
      const ctx = this.ctx;
      const maze = world.maze;
      const t = timeSec || 0;
      const cam = world.camera && world.camera.active ? world.camera : null;

      ctx.save();
      if (cam) {
        ctx.fillStyle = '#060a14';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      }

      // 应用屏幕微震动（若有大地图摄像机则叠加相机平移）
      const shake = world.effects ? world.effects.getShakeOffset() : { x: 0, y: 0 };
      if (cam) {
        ctx.translate(-Math.round(cam.x) + shake.x, -Math.round(cam.y) + shake.y);
      }

      // 1. 背景地板与战术网格
      this._drawFloor(ctx, maze, t);

      if (!cam) {
        ctx.translate(shake.x, shake.y);
      }

      // 2. 坦克履带痕迹
      if (world.effects) {
        this._drawTracks(ctx, world.effects.tracks);
      }

      // 3. 道具箱
      this._drawPickups(ctx, world.pickups, t);

      // 3.5 合作模式 Boss 召唤传送阵与技能预警线
      if (world.mode === 'coopBoss' && world.boss) {
        this._drawBossSummonPortals(ctx, world.boss, t);
        this._drawBossSkillTelegraphs(ctx, world.boss, t);
      }

      // 4. 反弹激光瞄准线（在坦克下方或炮口前方绘制，清晰可见）
      this._drawLaserPreviews(ctx, world, t);

      // 5. 坦克本体（含合作模式超大体型重装 Boss）
      for (let i = 0; i < world.tanks.length; i++) {
        const tank = world.tanks[i];
        if (tank.alive) {
          this._drawTank(ctx, tank, t);
        }
      }
      if (world.mode === 'coopBoss' && world.boss && world.boss.alive) {
        this._drawBossTank(ctx, world.boss, t);
      }

      // 6. 弹药与轨迹拖尾
      this._drawProjectiles(ctx, world.projectiles, t);

      // 7. 激光束残影、冲击波、粒子、浮动拾取文字
      if (world.effects) {
        this._drawBeams(ctx, world.effects.beams);
        this._drawShockwaves(ctx, world.effects.shockwaves);
        this._drawParticles(ctx, world.effects.particles);
      }

      // 8. 迷宫霓虹墙体（压在履带与边缘特效之上，保证边界利落）
      this._drawWalls(ctx, maze);

      // 9. 浮动提示文字绘制在最顶层避免被墙遮挡
      if (world.effects) {
        this._drawFloatingTexts(ctx, world.effects.floatingTexts);
      }

      ctx.restore();

      // 10. 屏幕空间 HUD 提示（残局缓冲倒计时 / Boss 大地图区位标签）
      if (world.roundEnding && world.roundEndTimer > 0) {
        this._drawGraceVignette(ctx, maze, world.roundEndTimer, cam);
      }

      // 11. 同步渲染战术小地图
      this.renderMinimap(world, t);
    }

    _drawFloor(ctx, maze, t) {
      const w = maze.width;
      const h = maze.height;

      // 深蓝黑战术底板
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      grad.addColorStop(0, '#101a2e');
      grad.addColorStop(1, '#080d18');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 合作打 Boss 专属大地图地面战区标识（不影响经典模式）
      if (maze.isBossArena && maze.zones) {
        this._drawBossArenaFloorOverlay(ctx, maze, t || 0);
      }

      // 迷宫单元细网格线
      const cs = maze.cellSize;
      const pad = maze.pad;
      ctx.strokeStyle = 'rgba(56, 114, 196, 0.11)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 0; c <= maze.cols; c++) {
        const x = pad + c * cs + 0.5;
        ctx.moveTo(x, pad);
        ctx.lineTo(x, h - pad);
      }
      for (let r = 0; r <= maze.rows; r++) {
        const y = pad + r * cs + 0.5;
        ctx.moveTo(pad, y);
        ctx.lineTo(w - pad, y);
      }
      ctx.stroke();

      // 每个格子中心放置极淡战术十字准星点
      ctx.fillStyle = 'rgba(0, 240, 255, 0.09)';
      for (let r = 0; r < maze.rows; r++) {
        for (let c = 0; c < maze.cols; c++) {
          if (maze.cells[r] && maze.cells[r][c] && maze.cells[r][c].blocked) continue;
          const cx = pad + (c + 0.5) * cs;
          const cy = pad + (r + 0.5) * cs;
          ctx.fillRect(cx - 1, cy - 1, 2, 2);
        }
      }
    }

    _drawBossArenaFloorOverlay(ctx, maze, t) {
      const z = maze.zones;
      ctx.save();

      // 左侧联军出生阵地微青光区
      if (z.staging) {
        ctx.fillStyle = 'rgba(0, 240, 255, 0.045)';
        ctx.fillRect(z.staging.x, z.staging.y, z.staging.w, z.staging.h);
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.18)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(z.staging.x + z.staging.w, z.staging.y);
        ctx.lineTo(z.staging.x + z.staging.w, z.staging.y + z.staging.h);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 右侧 Boss 核心巢穴警示暗红区
      if (z.bossChamber) {
        const bc = z.bossChamber;
        const bGrad = ctx.createLinearGradient(bc.x, bc.y, bc.x + bc.w, bc.y);
        bGrad.addColorStop(0, 'rgba(255, 46, 99, 0.03)');
        bGrad.addColorStop(1, 'rgba(255, 46, 99, 0.11)');
        ctx.fillStyle = bGrad;
        ctx.fillRect(bc.x, bc.y, bc.w, bc.h);

        ctx.strokeStyle = 'rgba(255, 59, 92, 0.28)';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(bc.x, bc.y);
        ctx.lineTo(bc.x, bc.y + bc.h);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Boss 祭坛核心能量环
      if (maze.bossSpawn) {
        const bs = maze.bossSpawn;
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
        ctx.strokeStyle = 'rgba(255, 59, 92, ' + (0.24 + pulse * 0.16).toFixed(3) + ')';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(bs.x, bs.y, bs.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 184, 0, 0.22)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(bs.x, bs.y, bs.radius + 16, t * 0.35, t * 0.35 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.font = '700 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255, 120, 140, 0.52)';
        ctx.fillText('BOSS CORE PLATFORM', bs.x, bs.y + 4);
      }

      // 战术补给点地面微标
      if (maze.supplyPoints) {
        ctx.strokeStyle = 'rgba(255, 184, 0, 0.16)';
        ctx.lineWidth = 1;
        for (let i = 0; i < maze.supplyPoints.length; i++) {
          const sp = maze.supplyPoints[i];
          ctx.strokeRect(sp.x - 14, sp.y - 14, 28, 28);
        }
      }

      // 战区地面水印字样
      ctx.font = '700 12px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(0, 240, 255, 0.22)';
      if (z.staging) ctx.fillText(z.staging.label, z.staging.x + 18, z.staging.y + 26);
      ctx.fillStyle = 'rgba(255, 184, 0, 0.20)';
      if (z.midfield) ctx.fillText(z.midfield.label, z.midfield.x + 18, z.midfield.y + 26);
      ctx.fillStyle = 'rgba(255, 77, 109, 0.28)';
      if (z.bossChamber) ctx.fillText(z.bossChamber.label, z.bossChamber.x + 18, z.bossChamber.y + 26);

      ctx.restore();
    }

    _drawWalls(ctx, maze) {
      const walls = maze.walls;

      // 轻量外发光层（零 shadowBlur：半透明描边晕染）
      ctx.save();
      ctx.strokeStyle = maze.isBossArena ? 'rgba(0, 224, 255, 0.14)' : 'rgba(0, 224, 255, 0.2)';
      ctx.lineWidth = 6;
      ctx.fillStyle = '#1b3556';
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        ctx.strokeRect(w.x - 1, w.y - 1, w.w + 2, w.h + 2);
        ctx.fillRect(w.x, w.y, w.w, w.h);
      }
      ctx.restore();

      // 墙体核心金属质感 + 霓虹亮边（合作大地图区分实心装甲掩体 cover / 掩护墙 bastion / 围墙 border）
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];

        if (w.kind === 'cover') {
          // 实心装甲掩体块：深钢灰基底 + 暖琥珀警戒描边 + 内部斜向装甲纹
          ctx.fillStyle = '#182438';
          ctx.fillRect(w.x, w.y, w.w, w.h);

          ctx.fillStyle = '#22334d';
          ctx.fillRect(w.x + 5, w.y + 5, Math.max(0, w.w - 10), Math.max(0, w.h - 10));

          ctx.strokeStyle = 'rgba(255, 184, 0, 0.72)';
          ctx.lineWidth = 1.8;
          ctx.strokeRect(w.x + 0.9, w.y + 0.9, Math.max(0, w.w - 1.8), Math.max(0, w.h - 1.8));

          // 掩体内部对角强化筋与铆钉高光
          ctx.strokeStyle = 'rgba(255, 209, 102, 0.22)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(w.x + 8, w.y + 8);
          ctx.lineTo(w.x + w.w - 8, w.y + w.h - 8);
          ctx.moveTo(w.x + w.w - 8, w.y + 8);
          ctx.lineTo(w.x + 8, w.y + w.h - 8);
          ctx.stroke();

          ctx.fillStyle = 'rgba(255, 184, 0, 0.55)';
          const rOff = 5;
          ctx.fillRect(w.x + rOff, w.y + rOff, 3, 3);
          ctx.fillRect(w.x + w.w - rOff - 3, w.y + rOff, 3, 3);
          ctx.fillRect(w.x + rOff, w.y + w.h - rOff - 3, 3, 3);
          ctx.fillRect(w.x + w.w - rOff - 3, w.y + w.h - rOff - 3, 3, 3);
          continue;
        }

        if (w.kind === 'bastion') {
          // 战术掩护墙：深青装甲体 + 亮青能量护盾芯
          ctx.fillStyle = '#16314c';
          ctx.fillRect(w.x, w.y, w.w, w.h);

          ctx.strokeStyle = 'rgba(56, 232, 255, 0.82)';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(w.x + 0.7, w.y + 0.7, Math.max(0, w.w - 1.4), Math.max(0, w.h - 1.4));

          ctx.fillStyle = 'rgba(186, 250, 255, 0.36)';
          if (w.w >= w.h) {
            ctx.fillRect(w.x + 3, w.y + w.h * 0.5 - 1, Math.max(0, w.w - 6), 2);
          } else {
            ctx.fillRect(w.x + w.w * 0.5 - 1, w.y + 3, 2, Math.max(0, w.h - 6));
          }
          continue;
        }

        ctx.fillStyle = w.isBorder ? '#172c4a' : '#1b3152';
        ctx.fillRect(w.x, w.y, w.w, w.h);

        ctx.strokeStyle = w.isBorder ? 'rgba(0, 240, 255, 0.72)' : 'rgba(94, 208, 255, 0.52)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(w.x + 0.6, w.y + 0.6, Math.max(0, w.w - 1.2), Math.max(0, w.h - 1.2));

        // 中心细亮条
        ctx.fillStyle = 'rgba(180, 244, 255, 0.22)';
        if (w.w >= w.h) {
          ctx.fillRect(w.x + 2, w.y + w.h * 0.5 - 0.7, Math.max(0, w.w - 4), 1.4);
        } else {
          ctx.fillRect(w.x + w.w * 0.5 - 0.7, w.y + 2, 1.4, Math.max(0, w.h - 4));
        }
      }
    }

    _drawTracks(ctx, tracks) {
      for (let i = 0; i < tracks.length; i++) {
        const tr = tracks[i];
        const alpha = Math.max(0, (tr.life / tr.maxLife) * 0.32);
        ctx.save();
        ctx.translate(tr.x, tr.y);
        ctx.rotate(tr.angle);
        ctx.fillStyle = tr.color;
        ctx.globalAlpha = alpha;
        ctx.fillRect(-3, -2, 6, 4);
        ctx.restore();
      }
    }

    _drawPickups(ctx, pickups, t) {
      for (let i = 0; i < pickups.length; i++) {
        const pk = pickups[i];
        const spec = TT.Config.WEAPONS[pk.weaponId] || TT.Config.WEAPONS.laser;
        const pulse = 0.5 + 0.5 * Math.sin(t * 5.2 + pk.id);
        const blink = pk.lifetime - pk.age < 4 ? Math.sin(t * 20) > 0 : true;
        if (!blink) continue;

        ctx.save();
        ctx.translate(pk.x, pk.y);

        // 外脉冲光圈
        ctx.beginPath();
        ctx.arc(0, 0, pk.radius + 3 + pulse * 4, 0, Math.PI * 2);
        ctx.strokeStyle = spec.color;
        ctx.globalAlpha = 0.22 + pulse * 0.28;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // 旋转菱形箱体底座
        ctx.globalAlpha = 1;
        ctx.rotate(Math.sin(t * 1.8 + pk.id) * 0.14);
        const r = pk.radius;
        ctx.beginPath();
        roundRectPath(ctx, -r - 2, -r - 2, (r + 2) * 2, (r + 2) * 2, 7);
        ctx.strokeStyle = spec.color;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(12, 20, 38, 0.92)';
        ctx.strokeStyle = spec.color;
        ctx.lineWidth = 2;

        ctx.beginPath();
        roundRectPath(ctx, -r, -r, r * 2, r * 2, 6);
        ctx.fill();
        ctx.stroke();

        // 武器专属矢量图标
        ctx.strokeStyle = '#ffffff';
        ctx.fillStyle = spec.color;
        ctx.lineWidth = 2;

        if (pk.weaponId === 'laser') {
          // 折线激光反射符号
          ctx.beginPath();
          ctx.moveTo(-8, 6);
          ctx.lineTo(0, -6);
          ctx.lineTo(8, 3);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, -6, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (pk.weaponId === 'frag') {
          // 爆裂破片星形符号
          ctx.beginPath();
          ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
          ctx.fill();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * 5.5, Math.sin(a) * 5.5);
            ctx.lineTo(Math.cos(a) * 9.5, Math.sin(a) * 9.5);
            ctx.stroke();
          }
        } else if (pk.weaponId === 'missile') {
          // 追踪导弹箭头
          ctx.beginPath();
          ctx.moveTo(9, 0);
          ctx.lineTo(-4, -5.5);
          ctx.lineTo(-1, 0);
          ctx.lineTo(-4, 5.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (pk.weaponId === 'gatling') {
          // 三联高速机枪弹道线
          for (let row = -5; row <= 5; row += 5) {
            ctx.beginPath();
            ctx.moveTo(-7, row);
            ctx.lineTo(7, row);
            ctx.stroke();
          }
        }

        // 下方微型文字标签
        ctx.rotate(-Math.sin(t * 1.8 + pk.id) * 0.14);
        ctx.font = '700 8px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = spec.accent || '#ffffff';
        ctx.fillText(spec.shortName, 0, r + 10);

        ctx.restore();
      }
    }

    _drawLaserPreviews(ctx, world, t) {
      for (let i = 0; i < world.tanks.length; i++) {
        const tank = world.tanks[i];
        if (!tank.alive || tank.weapon !== 'laser') continue;
        const preview = TT.Weapons.getLaserPreview(tank, world);
        if (!preview || preview.points.length < 2) continue;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(preview.points[0].x, preview.points[0].y);
        for (let k = 1; k < preview.points.length; k++) {
          ctx.lineTo(preview.points[k].x, preview.points[k].y);
        }

        const isSelfHit = preview.hitTank && preview.hitTank.id === tank.id;
        const color = isSelfHit ? '#ffb800' : '#ff2e63';

        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.58 + 0.22 * Math.sin(t * 14);
        ctx.lineWidth = 1.8;
        ctx.setLineDash([7, 6]);
        ctx.lineDashOffset = -t * 50;
        ctx.stroke();
        ctx.setLineDash([]);

        // 在每次镜面反射点绘制小十字星
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.85;
        for (let b = 0; b < preview.bounces.length; b++) {
          const bp = preview.bounces[b];
          ctx.beginPath();
          ctx.arc(bp.x, bp.y, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // 若瞄准线锁定目标坦克，绘制末端锁定圆环
        if (preview.hitTank) {
          const endPt = preview.points[preview.points.length - 1];
          ctx.beginPath();
          ctx.arc(endPt.x, endPt.y, 6.5, 0, Math.PI * 2);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }

        ctx.restore();
      }
    }

    _drawTank(ctx, tank, t) {
      const cfg = TT.Config.TANK;
      const pal = tank.palette;
      const halfL = cfg.bodyLength / 2;
      const halfW = cfg.bodyWidth / 2;
      const recoil = tank.recoil || 0;
      const weaponSpec = TT.Config.WEAPONS[tank.weapon] || TT.Config.WEAPONS.normal;

      ctx.save();
      ctx.translate(tank.x, tank.y);

      // 合作模式受击无敌闪烁
      if (tank.invulnTimer > 0 && Math.floor(t * 22) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }

      // 特殊武器充能光环
      if (tank.weapon !== 'normal') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, cfg.radius + 5 + Math.sin(t * 8) * 1.6, 0, Math.PI * 2);
        ctx.strokeStyle = weaponSpec.color;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.restore();
      }

      ctx.rotate(tank.angle);

      // 底部阴影
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      roundRectPath(ctx, -halfL + 2, -halfW + 3, cfg.bodyLength, cfg.bodyWidth, 5);
      ctx.fill();

      // 左右双履带
      ctx.fillStyle = '#0d1525';
      ctx.strokeStyle = 'rgba(180, 210, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      roundRectPath(ctx, -halfL - 1, -halfW - 2, cfg.bodyLength + 2, 6, 2);
      roundRectPath(ctx, -halfL - 1, halfW - 4, cfg.bodyLength + 2, 6, 2);
      ctx.fill();
      ctx.stroke();

      // 履带齿纹
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      for (let tx = -halfL + 3; tx <= halfL - 4; tx += 6) {
        ctx.fillRect(tx, -halfW - 1, 2, 4);
        ctx.fillRect(tx, halfW - 3, 2, 4);
      }

      // 坦克装甲车体（零 shadowBlur：半透明霓虹外描边）
      ctx.save();
      const edgeStroke = pal.rim || pal.primary;
      const coreColor = pal.isBlackBoss ? '#ff3b5c' : pal.primary;
      const labelColor = pal.labelColor || pal.primary;

      ctx.strokeStyle = pal.glow || edgeStroke;
      ctx.globalAlpha = 0.26;
      ctx.lineWidth = pal.isBlackBoss ? 7 : 6;
      ctx.beginPath();
      roundRectPath(ctx, -halfL, -halfW + 2, cfg.bodyLength, cfg.bodyWidth - 4, 5);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.fillStyle = pal.secondary;
      ctx.strokeStyle = edgeStroke;
      ctx.lineWidth = pal.isBlackBoss ? 2.4 : 2;
      ctx.beginPath();
      roundRectPath(ctx, -halfL, -halfW + 2, cfg.bodyLength, cfg.bodyWidth - 4, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 车头朝向指示灯条
      ctx.fillStyle = pal.isBlackBoss ? '#ff3b5c' : pal.primary;
      ctx.fillRect(halfL - 4, -halfW + 6, 2.5, cfg.bodyWidth - 12);

      // 炮管（带后坐力回缩）
      const bLen = cfg.barrelLength - recoil;
      const bW = tank.weapon === 'gatling' ? cfg.barrelWidth + 2 : cfg.barrelWidth;
      ctx.fillStyle = tank.weapon === 'normal' ? pal.barrel : weaponSpec.color;
      ctx.strokeStyle = pal.isBlackBoss ? '#e2e8f0' : '#0a1220';
      ctx.lineWidth = 1.2;

      if (tank.weapon === 'gatling') {
        // 机枪双管造型
        ctx.fillRect(4 - recoil * 0.5, -4, bLen, 2.6);
        ctx.fillRect(4 - recoil * 0.5, 1.4, bLen, 2.6);
      } else {
        ctx.beginPath();
        roundRectPath(ctx, 4 - recoil * 0.5, -bW / 2, bLen, bW, 2);
        ctx.fill();
        ctx.stroke();
      }

      // 中心炮塔圆顶
      ctx.beginPath();
      ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
      ctx.fillStyle = pal.isBlackBoss ? '#05070c' : '#0f1c34';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = edgeStroke;
      ctx.stroke();

      // 炮塔中央能源核心点（颜色指示当前装备武器）
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = tank.weapon === 'normal' ? coreColor : weaponSpec.color;
      ctx.fill();

      ctx.restore();

      // 坦克头顶小型代号与剩余特殊弹药徽章
      ctx.save();
      ctx.font = '700 9px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = labelColor;
      ctx.globalAlpha = 0.92;
      const badge =
        tank.weapon === 'normal'
          ? tank.name
          : tank.name + ' [' + weaponSpec.shortName + ' ' + tank.ammo + ']';
      ctx.fillText(badge, tank.x, tank.y - cfg.radius - 8);

      // 合作模式联军多格血条显示（仅当 tank.maxHp > 1 时绘制，经典模式不显示）
      if (tank.maxHp && tank.maxHp > 1) {
        const pips = tank.maxHp;
        const pipW = 8;
        const pipGap = 2;
        const totalW = pips * pipW + (pips - 1) * pipGap;
        const startX = tank.x - totalW * 0.5;
        const barY = tank.y - cfg.radius - 20;
        for (let k = 0; k < pips; k++) {
          ctx.fillStyle = k < (tank.hp || 0) ? pal.primary : 'rgba(255, 255, 255, 0.16)';
          ctx.fillRect(startX + k * (pipW + pipGap), barY, pipW, 3.5);
        }
      }
      ctx.restore();
    }

    _drawBossSummonPortals(ctx, boss, t) {
      if (!boss.summonPortals || boss.summonPortals.length === 0) return;
      for (let i = 0; i < boss.summonPortals.length; i++) {
        const p = boss.summonPortals[i];
        const progress = 1 - Math.max(0, p.timer / Math.max(0.01, p.maxTimer));
        const r = 16 + progress * 22;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(t * 4.5);
        ctx.strokeStyle = 'rgba(251, 113, 133, ' + (0.45 + progress * 0.5).toFixed(2) + ')';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255, 46, 99, ' + (0.16 + progress * 0.25).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawBossSkillTelegraphs(ctx, boss, t) {
      if (!boss.alive || !boss.activeSkill) return;
      const sk = boss.activeSkill;

      if (sk.type === 'laser' && !sk.fired && sk.beamEnd) {
        if (
          !Number.isFinite(sk.muzzleX) ||
          !Number.isFinite(sk.muzzleY) ||
          !Number.isFinite(sk.beamEnd.x) ||
          !Number.isFinite(sk.beamEnd.y)
        ) {
          return;
        }
        const locked = sk.timer >= sk.lockTime;
        const pulse = 0.5 + 0.5 * Math.sin(t * (locked ? 36 : 16));
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(sk.muzzleX, sk.muzzleY);
        ctx.lineTo(sk.beamEnd.x, sk.beamEnd.y);
        ctx.strokeStyle = locked
          ? 'rgba(255, 46, 99, ' + (0.65 + pulse * 0.35).toFixed(2) + ')'
          : 'rgba(255, 77, 109, ' + (0.32 + pulse * 0.35).toFixed(2) + ')';
        if (!locked) ctx.setLineDash([12, 8]);
        ctx.lineWidth = locked ? 11 : 6;
        ctx.globalAlpha = 0.28;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.lineWidth = locked ? 5.5 : 2.5;
        ctx.stroke();

        // 激光蓄力端点闪烁圈
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(sk.muzzleX, sk.muzzleY, locked ? 12 + pulse * 5 : 7 + pulse * 3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 46, 99, 0.55)';
        ctx.fill();
        ctx.restore();
      } else if (sk.type === 'siege' && !sk.fired) {
        const ratio = Math.min(1, sk.timer / Math.max(0.01, sk.fireTime));
        const mx = boss.x + Math.cos(boss.turretAngle) * (boss.barrelLength + 6);
        const my = boss.y + Math.sin(boss.turretAngle) * (boss.barrelLength + 6);
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 184, 0, ' + (0.35 + ratio * 0.6).toFixed(2) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(mx, my, 8 + ratio * 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (sk.type === 'spread' && sk.timer < sk.chargeTime) {
        const ratio = Math.min(1, sk.timer / Math.max(0.01, sk.chargeTime));
        ctx.save();
        ctx.translate(boss.x, boss.y);
        ctx.rotate(boss.turretAngle);
        ctx.fillStyle = 'rgba(255, 159, 28, ' + (0.12 + ratio * 0.22).toFixed(2) + ')';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 175, -0.52, 0.52);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    _drawBossTank(ctx, boss, t) {
      const halfL = boss.bodyLength * 0.5;
      const halfW = boss.bodyWidth * 0.5;
      const isPhase2 = boss.phase === 2;
      const hitFlash = boss.hitFlash > 0;
      const primary = hitFlash ? '#ffffff' : (isPhase2 ? '#ff2e63' : '#ff4d6d');
      const secondary = hitFlash ? '#ff8fa3' : (isPhase2 ? '#450a1a' : '#2b0b18');
      const accent = isPhase2 ? '#ffb800' : '#ff9f1c';

      // 1. 重装车体
      ctx.save();
      ctx.translate(boss.x, boss.y);
      ctx.rotate(boss.bodyAngle);

      // 底部阴影
      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.beginPath();
      roundRectPath(ctx, -halfL + 4, -halfW + 5, boss.bodyLength, boss.bodyWidth, 10);
      ctx.fill();

      // 宽大重装双履带
      ctx.fillStyle = '#0c111e';
      ctx.strokeStyle = 'rgba(255, 110, 140, 0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      roundRectPath(ctx, -halfL - 3, -halfW - 5, boss.bodyLength + 6, 16, 4);
      roundRectPath(ctx, -halfL - 3, halfW - 11, boss.bodyLength + 6, 16, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 180, 195, 0.2)';
      for (let tx = -halfL + 4; tx <= halfL - 8; tx += 11) {
        ctx.fillRect(tx, -halfW - 3, 4, 12);
        ctx.fillRect(tx, halfW - 9, 4, 12);
      }

      // 装甲主车身（零 shadowBlur：双层光晕描边）
      ctx.save();
      ctx.strokeStyle = isPhase2 ? 'rgba(255, 46, 99, 0.36)' : 'rgba(255, 77, 109, 0.26)';
      ctx.lineWidth = isPhase2 ? 12 : 9;
      ctx.beginPath();
      roundRectPath(ctx, -halfL, -halfW + 4, boss.bodyLength, boss.bodyWidth - 8, 9);
      ctx.stroke();
      ctx.fillStyle = secondary;
      ctx.strokeStyle = primary;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      roundRectPath(ctx, -halfL, -halfW + 4, boss.bodyLength, boss.bodyWidth - 8, 9);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 装甲斜切装饰线与能量格栅
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(-halfL + 10, -halfW + 13, boss.bodyLength - 20, boss.bodyWidth - 26);

      ctx.restore();

      // 2. 独立旋转三管重装炮塔
      ctx.save();
      ctx.translate(boss.x, boss.y);
      ctx.rotate(boss.turretAngle);

      const mainRecoil = boss.recoil || 0;
      const sideRecoil = boss.sideRecoil || 0;

      // 左右副散射炮管
      ctx.fillStyle = '#fca5a5';
      ctx.strokeStyle = '#1f0710';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      roundRectPath(ctx, 10 - sideRecoil, -20, boss.barrelLength * 0.72, 8, 3);
      roundRectPath(ctx, 10 - sideRecoil, 12, boss.barrelLength * 0.72, 8, 3);
      ctx.fill();
      ctx.stroke();

      // 中央主毁灭重炮管
      ctx.fillStyle = hitFlash ? '#ffffff' : accent;
      ctx.beginPath();
      roundRectPath(ctx, 8 - mainRecoil, -7, boss.barrelLength, 14, 4);
      ctx.fill();
      ctx.stroke();

      // 中心重装甲炮塔圆盘
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fillStyle = '#1a0914';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = primary;
      ctx.stroke();

      // 能量核心（二阶段狂暴脉冲）
      const corePulse = 0.7 + 0.3 * Math.sin(t * (isPhase2 ? 16 : 7));
      ctx.beginPath();
      ctx.arc(0, 0, 10.5 * corePulse, 0, Math.PI * 2);
      ctx.fillStyle = isPhase2 ? '#ffb800' : '#ff2e63';
      ctx.fill();
      ctx.restore();

      // 3. 头顶技能预警横幅（若有）
      if (boss.skillBanner) {
        ctx.save();
        ctx.font = '800 13px Consolas, "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(5, 8, 16, 0.85)';
        ctx.strokeText(boss.skillBanner.text, boss.x, boss.y - boss.radius - 18);
        ctx.fillStyle = boss.skillBanner.color || '#ff2e63';
        ctx.fillText(boss.skillBanner.text, boss.x, boss.y - boss.radius - 18);
        ctx.restore();
      }
    }

    _drawProjectiles(ctx, projectiles, t) {
      for (let i = 0; i < projectiles.length; i++) {
        const p = projectiles[i];

        // 1. 霓虹尾迹
        if (p.trail && p.trail.length > 1) {
          ctx.save();
          ctx.lineCap = 'round';
          for (let k = 1; k < p.trail.length; k++) {
            const frac = k / p.trail.length;
            ctx.beginPath();
            ctx.moveTo(p.trail[k - 1].x, p.trail[k - 1].y);
            ctx.lineTo(p.trail[k].x, p.trail[k].y);
            ctx.strokeStyle = p.color;
            ctx.globalAlpha = frac * 0.5;
            ctx.lineWidth = Math.max(1.2, p.radius * 1.45 * frac);
            ctx.stroke();
          }
          ctx.restore();
        }

        ctx.save();
        ctx.translate(p.x, p.y);

        if (p.kind === 'missile') {
          // 追踪导弹：旋转流线型弹体 + 轻量外晕
          ctx.rotate(p.angle);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = 0.28;
          ctx.beginPath();
          ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.moveTo(8, 0);
          ctx.lineTo(-5, -4.5);
          ctx.lineTo(-3, 0);
          ctx.lineTo(-5, 4.5);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(1.5, 0, 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'frag') {
          // 破片母弹：引爆倒计时脉动外环
          const ratio = Math.max(0, 1 - p.age / p.lifetime);
          const pulse = 0.5 + 0.5 * Math.sin(t * 28);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = 0.28;
          ctx.beginPath();
          ctx.arc(0, 0, p.radius + 4 + 2 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(0, 0, p.radius + 2.5 * pulse, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = ratio < 0.3 && pulse > 0.5 ? '#ffffff' : p.color;
          ctx.fill();
        } else {
          // 标准弹 / 机枪弹 / 破片
          ctx.fillStyle = p.color;
          ctx.globalAlpha = 0.26;
          ctx.beginPath();
          ctx.arc(0, 0, p.radius * (p.kind === 'gatling' ? 1.65 : 1.9), 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(0, 0, p.radius * 0.48, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        }

        ctx.restore();
      }
    }

    _drawBeams(ctx, beams) {
      for (let i = 0; i < beams.length; i++) {
        const b = beams[i];
        if (!b || !b.points || b.points.length < 2 || !b.maxLife) continue;
        const alpha = Math.max(0, b.life / b.maxLife);
        const wScale = b.widthScale || 1;

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        const p0 = b.points[0];
        if (!p0 || !Number.isFinite(p0.x) || !Number.isFinite(p0.y)) {
          ctx.restore();
          continue;
        }
        ctx.moveTo(p0.x, p0.y);
        let validSegs = 0;
        for (let k = 1; k < b.points.length; k++) {
          const pk = b.points[k];
          if (!pk || !Number.isFinite(pk.x) || !Number.isFinite(pk.y)) continue;
          ctx.lineTo(pk.x, pk.y);
          validSegs++;
        }
        if (validSegs === 0) {
          ctx.restore();
          continue;
        }

        // 外层霓虹光晕（零 shadowBlur：多层叠加描边）
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = alpha * 0.28;
        ctx.lineWidth = (18 * alpha + 5) * wScale;
        ctx.stroke();

        ctx.strokeStyle = b.color;
        ctx.globalAlpha = alpha * 0.78;
        ctx.lineWidth = (8.5 * alpha + 2) * wScale;
        ctx.stroke();

        // 核心白炽激光束
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = alpha;
        ctx.lineWidth = (3.2 * alpha + 0.8) * wScale;
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawShockwaves(ctx, shockwaves) {
      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        const alpha = Math.max(0, sw.life / sw.maxLife);
        ctx.save();
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = alpha * 0.8;
        ctx.lineWidth = (sw.lineWidth || 3) * alpha + 0.5;
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawParticles(ctx, particles) {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const alpha = Math.max(0, p.life / p.maxLife);

        ctx.save();
        ctx.globalAlpha = p.kind === 'smoke' ? alpha * 0.45 : alpha;
        ctx.translate(p.x, p.y);

        if (p.kind === 'debris') {
          ctx.rotate(p.angle);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        } else if (p.kind === 'flash') {
          ctx.fillStyle = p.glow || '#ffd166';
          ctx.globalAlpha = alpha * 0.35;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 1.9 * alpha, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * alpha, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'smoke') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawFloatingTexts(ctx, texts) {
      for (let i = 0; i < texts.length; i++) {
        const ft = texts[i];
        const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '800 12px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(5, 8, 16, 0.85)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }

    _drawGraceVignette(ctx, maze, remainSec, cam) {
      const centerX = cam ? this.canvas.width / 2 : maze.width / 2;
      ctx.save();
      ctx.font = '700 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 184, 0, 0.86)';
      ctx.fillText(
        'ROUND RESOLVING IN ' + remainSec.toFixed(1) + 's — WATCH FOR STRAY RICOCHETS!',
        centerX,
        24
      );
      ctx.restore();
    }

    renderMinimap(world, t) {
      if (!this.mctx || !this.minimapCanvas || !world || !world.maze) return;
      const mctx = this.mctx;
      const mw = this.minimapCanvas.width;
      const mh = this.minimapCanvas.height;
      const maze = world.maze;
      const sx = mw / maze.width;
      const sy = mh / maze.height;

      mctx.clearRect(0, 0, mw, mh);
      mctx.fillStyle = '#070d18';
      mctx.fillRect(0, 0, mw, mh);

      // 雷达扫描线
      const scanY = ((t * 42) % mh);
      mctx.fillStyle = 'rgba(0, 240, 255, 0.08)';
      mctx.fillRect(0, scanY, mw, 2);

      // 迷宫墙体缩略图（合作大地图区分掩体块色）
      for (let i = 0; i < maze.walls.length; i++) {
        const w = maze.walls[i];
        mctx.fillStyle = w.kind === 'cover' ? 'rgba(255, 184, 0, 0.62)' : 'rgba(0, 210, 255, 0.45)';
        mctx.fillRect(w.x * sx, w.y * sy, Math.max(1.2, w.w * sx), Math.max(1.2, w.h * sy));
      }

      // Boss 核心祭坛 / 实时 Boss 位置雷达标点
      if (maze.isBossArena && (world.boss || maze.bossSpawn)) {
        const bPos = world.boss && world.boss.alive ? world.boss : maze.bossSpawn;
        const bx = bPos.x * sx;
        const by = bPos.y * sy;
        const pulse = 0.5 + 0.5 * Math.sin(t * 6);
        mctx.strokeStyle = 'rgba(255, 59, 92, ' + (0.45 + pulse * 0.45).toFixed(2) + ')';
        mctx.lineWidth = 1.4;
        mctx.beginPath();
        mctx.arc(bx, by, 6 + pulse * 2.5, 0, Math.PI * 2);
        mctx.stroke();
        mctx.fillStyle = '#ff3b5c';
        mctx.beginPath();
        mctx.arc(bx, by, 3.8, 0, Math.PI * 2);
        mctx.fill();
      }

      // 道具箱闪烁点
      for (let i = 0; i < world.pickups.length; i++) {
        const pk = world.pickups[i];
        const spec = TT.Config.WEAPONS[pk.weaponId] || TT.Config.WEAPONS.laser;
        mctx.fillStyle = spec.color;
        mctx.fillRect(pk.x * sx - 2, pk.y * sy - 2, 4, 4);
      }

      // 追踪导弹光点
      for (let i = 0; i < world.projectiles.length; i++) {
        const p = world.projectiles[i];
        if (p.kind !== 'missile') continue;
        mctx.fillStyle = '#e9d5ff';
        mctx.beginPath();
        mctx.arc(p.x * sx, p.y * sy, 2.2, 0, Math.PI * 2);
        mctx.fill();
      }

      // 存活坦克标点
      for (let i = 0; i < world.tanks.length; i++) {
        const tank = world.tanks[i];
        if (!tank.alive) continue;
        mctx.fillStyle = tank.palette.primary;
        mctx.beginPath();
        mctx.arc(tank.x * sx, tank.y * sy, 3.2, 0, Math.PI * 2);
        mctx.fill();
      }

      // 大地图摄像机当前视野框
      if (world.camera && world.camera.active) {
        const cam = world.camera;
        mctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
        mctx.lineWidth = 1.1;
        mctx.strokeRect(cam.x * sx, cam.y * sy, cam.width * sx, cam.height * sy);
      }
    }
  }

  TT.Renderer = Renderer;
})(window);
