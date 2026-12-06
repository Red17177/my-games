(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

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
      if (this.canvas.width !== maze.width || this.canvas.height !== maze.height) {
        this.canvas.width = maze.width;
        this.canvas.height = maze.height;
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

      ctx.save();

      // 1. 背景地板与战术网格
      this._drawFloor(ctx, maze);

      // 应用屏幕微震动
      const shake = world.effects ? world.effects.getShakeOffset() : { x: 0, y: 0 };
      ctx.translate(shake.x, shake.y);

      // 2. 坦克履带痕迹
      if (world.effects) {
        this._drawTracks(ctx, world.effects.tracks);
      }

      // 3. 道具箱
      this._drawPickups(ctx, world.pickups, t);

      // 4. 反弹激光瞄准线（在坦克下方或炮口前方绘制，清晰可见）
      this._drawLaserPreviews(ctx, world, t);

      // 5. 坦克本体
      for (let i = 0; i < world.tanks.length; i++) {
        const tank = world.tanks[i];
        if (tank.alive) {
          this._drawTank(ctx, tank, t);
        }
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

      // 10. 残局缓冲倒计时微提示
      if (world.roundEnding && world.roundEndTimer > 0) {
        this._drawGraceVignette(ctx, maze, world.roundEndTimer);
      }

      ctx.restore();

      // 11. 同步渲染战术小地图
      this.renderMinimap(world, t);
    }

    _drawFloor(ctx, maze) {
      const w = maze.width;
      const h = maze.height;

      // 深蓝黑战术底板
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      grad.addColorStop(0, '#101a2e');
      grad.addColorStop(1, '#080d18');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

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
          const cx = pad + (c + 0.5) * cs;
          const cy = pad + (r + 0.5) * cs;
          ctx.fillRect(cx - 1, cy - 1, 2, 2);
        }
      }
    }

    _drawWalls(ctx, maze) {
      const walls = maze.walls;

      // 外发光层
      ctx.save();
      ctx.shadowColor = 'rgba(0, 224, 255, 0.42)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#1b3556';
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        ctx.fillRect(w.x, w.y, w.w, w.h);
      }
      ctx.restore();

      // 墙体核心金属质感 + 霓虹亮边
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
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
        ctx.shadowColor = spec.color;
        ctx.shadowBlur = 14;
        ctx.fillStyle = 'rgba(12, 20, 38, 0.92)';
        ctx.strokeStyle = spec.color;
        ctx.lineWidth = 2;

        const r = pk.radius;
        ctx.beginPath();
        ctx.roundRect(-r, -r, r * 2, r * 2, 6);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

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
      ctx.roundRect(-halfL + 2, -halfW + 3, cfg.bodyLength, cfg.bodyWidth, 5);
      ctx.fill();

      // 左右双履带
      ctx.fillStyle = '#0d1525';
      ctx.strokeStyle = 'rgba(180, 210, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-halfL - 1, -halfW - 2, cfg.bodyLength + 2, 6, 2);
      ctx.roundRect(-halfL - 1, halfW - 4, cfg.bodyLength + 2, 6, 2);
      ctx.fill();
      ctx.stroke();

      // 履带齿纹
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      for (let tx = -halfL + 3; tx <= halfL - 4; tx += 6) {
        ctx.fillRect(tx, -halfW - 1, 2, 4);
        ctx.fillRect(tx, halfW - 3, 2, 4);
      }

      // 坦克装甲车体
      ctx.save();
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = 12;
      ctx.fillStyle = pal.secondary;
      ctx.strokeStyle = pal.primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-halfL, -halfW + 2, cfg.bodyLength, cfg.bodyWidth - 4, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 车头朝向指示灯条
      ctx.fillStyle = pal.primary;
      ctx.fillRect(halfL - 4, -halfW + 6, 2.5, cfg.bodyWidth - 12);

      // 炮管（带后坐力回缩）
      const bLen = cfg.barrelLength - recoil;
      const bW = tank.weapon === 'gatling' ? cfg.barrelWidth + 2 : cfg.barrelWidth;
      ctx.fillStyle = tank.weapon === 'normal' ? pal.barrel : weaponSpec.color;
      ctx.strokeStyle = '#0a1220';
      ctx.lineWidth = 1.2;

      if (tank.weapon === 'gatling') {
        // 机枪双管造型
        ctx.fillRect(4 - recoil * 0.5, -4, bLen, 2.6);
        ctx.fillRect(4 - recoil * 0.5, 1.4, bLen, 2.6);
      } else {
        ctx.beginPath();
        ctx.roundRect(4 - recoil * 0.5, -bW / 2, bLen, bW, 2);
        ctx.fill();
        ctx.stroke();
      }

      // 中心炮塔圆顶
      ctx.beginPath();
      ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
      ctx.fillStyle = '#0f1c34';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = pal.primary;
      ctx.stroke();

      // 炮塔中央能源核心点（颜色指示当前装备武器）
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = tank.weapon === 'normal' ? pal.primary : weaponSpec.color;
      ctx.fill();

      ctx.restore();

      // 坦克头顶小型代号与剩余特殊弹药徽章
      ctx.save();
      ctx.font = '700 9px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.primary;
      ctx.globalAlpha = 0.88;
      const badge =
        tank.weapon === 'normal'
          ? tank.name
          : tank.name + ' [' + weaponSpec.shortName + ' ' + tank.ammo + ']';
      ctx.fillText(badge, tank.x, tank.y - cfg.radius - 8);
      ctx.restore();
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
          // 追踪导弹：旋转流线型弹体 + 发光推进尾焰
          ctx.rotate(p.angle);
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 12;
          ctx.fillStyle = p.color;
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
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 14;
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
          ctx.shadowColor = p.color;
          ctx.shadowBlur = p.kind === 'gatling' ? 7 : 10;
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
        if (b.points.length < 2) continue;
        const alpha = Math.max(0, b.life / b.maxLife);

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(b.points[0].x, b.points[0].y);
        for (let k = 1; k < b.points.length; k++) {
          ctx.lineTo(b.points[k].x, b.points[k].y);
        }

        // 外层霓虹光晕
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 22;
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = alpha * 0.85;
        ctx.lineWidth = 9 * alpha + 2;
        ctx.stroke();

        // 核心白炽激光束
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 3.2 * alpha + 0.8;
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
          ctx.shadowColor = p.glow || '#ffd166';
          ctx.shadowBlur = 16;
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
        ctx.shadowColor = ft.color;
        ctx.shadowBlur = 8;
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }

    _drawGraceVignette(ctx, maze, remainSec) {
      ctx.save();
      ctx.font = '700 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 184, 0, 0.86)';
      ctx.fillText(
        'ROUND RESOLVING IN ' + remainSec.toFixed(1) + 's — WATCH FOR STRAY RICOCHETS!',
        maze.width / 2,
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

      // 迷宫墙体缩略图
      mctx.fillStyle = 'rgba(0, 210, 255, 0.45)';
      for (let i = 0; i < maze.walls.length; i++) {
        const w = maze.walls[i];
        mctx.fillRect(w.x * sx, w.y * sy, Math.max(1.2, w.w * sx), Math.max(1.2, w.h * sy));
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
    }
  }

  TT.Renderer = Renderer;
})(window);
