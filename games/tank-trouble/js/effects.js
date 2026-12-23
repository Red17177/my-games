(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

  class EffectsManager {
    constructor() {
      this.tracks = [];
      this.particles = [];
      this.shockwaves = [];
      this.beams = [];
      this.floatingTexts = [];
      this.shakeMag = 0;
      this.shakeTime = 0;
      this.maxTracks = 420;
      this.maxParticles = 450;
      this.maxShockwaves = 40;
      this.maxBeams = 24;
      this.maxFloatingTexts = 32;
    }

    reset() {
      this.tracks = [];
      this.particles = [];
      this.shockwaves = [];
      this.beams = [];
      this.floatingTexts = [];
      this.shakeMag = 0;
      this.shakeTime = 0;
    }

    addShake(amount) {
      this.shakeMag = Math.min(18, Math.max(this.shakeMag, amount));
      this.shakeTime = Math.max(this.shakeTime, 0.22);
    }

    getShakeOffset() {
      if (this.shakeMag <= 0.15) return { x: 0, y: 0 };
      const angle = Math.random() * Math.PI * 2;
      return {
        x: Math.cos(angle) * this.shakeMag,
        y: Math.sin(angle) * this.shakeMag
      };
    }

    addTrack(x, y, angle, color) {
      // 在左右两侧履带各留下一段短印记
      const halfW = TT.Config.TANK.bodyWidth * 0.44;
      const perpX = -Math.sin(angle) * halfW;
      const perpY = Math.cos(angle) * halfW;

      this.tracks.push({
        x: x + perpX,
        y: y + perpY,
        angle: angle,
        color: color || 'rgba(148, 180, 226, 0.22)',
        life: 9.5,
        maxLife: 9.5
      });
      this.tracks.push({
        x: x - perpX,
        y: y - perpY,
        angle: angle,
        color: color || 'rgba(148, 180, 226, 0.22)',
        life: 9.5,
        maxLife: 9.5
      });

      if (this.tracks.length > this.maxTracks) {
        this.tracks.splice(0, this.tracks.length - this.maxTracks);
      }
    }

    _pushParticle(p) {
      if (this.particles.length >= this.maxParticles) {
        this.particles.shift();
      }
      this.particles.push(p);
    }

    _pushShockwave(sw) {
      if (this.shockwaves.length >= this.maxShockwaves) {
        this.shockwaves.shift();
      }
      this.shockwaves.push(sw);
    }

    _pushBeam(b) {
      if (this.beams.length >= this.maxBeams) {
        this.beams.shift();
      }
      this.beams.push(b);
    }

    _pushFloatingText(ft) {
      if (this.floatingTexts.length >= this.maxFloatingTexts) {
        this.floatingTexts.shift();
      }
      this.floatingTexts.push(ft);
    }

    spawnMuzzleFlash(x, y, angle, color) {
      const c = color || '#ffd166';
      // 炮口核心闪光
      this._pushParticle({
        kind: 'flash',
        x: x,
        y: y,
        vx: Math.cos(angle) * 20,
        vy: Math.sin(angle) * 20,
        size: 10,
        color: '#ffffff',
        glow: c,
        life: 0.08,
        maxLife: 0.08,
        drag: 0.9
      });

      // 方向性火花
      for (let i = 0; i < 7; i++) {
        const spread = (Math.random() - 0.5) * 0.8;
        const spd = 70 + Math.random() * 140;
        const a = angle + spread;
        this._pushParticle({
          kind: 'spark',
          x: x,
          y: y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 2.2 + Math.random() * 1.8,
          color: i % 2 === 0 ? '#ffffff' : c,
          life: 0.14 + Math.random() * 0.14,
          maxLife: 0.28,
          drag: 0.92
        });
      }
    }

    spawnBounceSparks(x, y, nx, ny, color) {
      const baseAngle = Math.atan2(ny, nx);
      const c = color || '#00f0ff';
      for (let i = 0; i < 6; i++) {
        const a = baseAngle + (Math.random() - 0.5) * 1.45;
        const spd = 55 + Math.random() * 125;
        this._pushParticle({
          kind: 'spark',
          x: x,
          y: y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 2 + Math.random() * 1.6,
          color: i === 0 ? '#ffffff' : c,
          life: 0.14 + Math.random() * 0.16,
          maxLife: 0.3,
          drag: 0.91
        });
      }
    }

    spawnMissileTrail(x, y, angle, color) {
      const back = angle + Math.PI + (Math.random() - 0.5) * 0.45;
      const spd = 24 + Math.random() * 40;
      this._pushParticle({
        kind: 'smoke',
        x: x,
        y: y,
        vx: Math.cos(back) * spd,
        vy: Math.sin(back) * spd,
        size: 3.5 + Math.random() * 3,
        color: color || '#c084fc',
        life: 0.28 + Math.random() * 0.2,
        maxLife: 0.48,
        drag: 0.94
      });
    }

    spawnFragBurst(x, y, color) {
      const c = color || '#ff9f1c';
      this._pushShockwave({
        x: x,
        y: y,
        radius: 6,
        maxRadius: 56,
        color: c,
        life: 0.28,
        maxLife: 0.28,
        lineWidth: 3.5
      });

      for (let i = 0; i < 20; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 180;
        this._pushParticle({
          kind: 'spark',
          x: x,
          y: y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 2.4 + Math.random() * 2.2,
          color: i % 3 === 0 ? '#ffffff' : c,
          life: 0.22 + Math.random() * 0.26,
          maxLife: 0.48,
          drag: 0.92
        });
      }
      this.addShake(5.5);
    }

    spawnTankExplosion(x, y, palette) {
      const primary = (palette && palette.primary) || '#00f0ff';
      const secondary = (palette && palette.secondary) || '#1e293b';

      // 双层冲击波
      this._pushShockwave({
        x: x,
        y: y,
        radius: 8,
        maxRadius: 82,
        color: primary,
        life: 0.45,
        maxLife: 0.45,
        lineWidth: 4.5
      });
      this._pushShockwave({
        x: x,
        y: y,
        radius: 4,
        maxRadius: 52,
        color: '#ffffff',
        life: 0.26,
        maxLife: 0.26,
        lineWidth: 3
      });

      // 坦克装甲碎片（带旋转）
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 65 + Math.random() * 210;
        this._pushParticle({
          kind: 'debris',
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          w: 4 + Math.random() * 6,
          h: 3 + Math.random() * 4,
          angle: Math.random() * Math.PI * 2,
          vAngle: (Math.random() - 0.5) * 14,
          color: i % 3 === 0 ? secondary : primary,
          life: 0.55 + Math.random() * 0.55,
          maxLife: 1.1,
          drag: 0.93
        });
      }

      // 高温火球火花
      const fireColors = ['#ffffff', '#ffe066', '#ff9f1c', '#ff3b5c', primary];
      for (let i = 0; i < 34; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 260;
        this._pushParticle({
          kind: 'spark',
          x: x,
          y: y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 2.5 + Math.random() * 3.5,
          color: fireColors[i % fireColors.length],
          life: 0.3 + Math.random() * 0.45,
          maxLife: 0.75,
          drag: 0.92
        });
      }

      // 烟尘团
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 18 + Math.random() * 65;
        this._pushParticle({
          kind: 'smoke',
          x: x + (Math.random() - 0.5) * 12,
          y: y + (Math.random() - 0.5) * 12,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 8 + Math.random() * 9,
          color: '#334155',
          life: 0.65 + Math.random() * 0.55,
          maxLife: 1.2,
          drag: 0.95
        });
      }

      this.addShake(11);
    }

    spawnLaserBeam(points, color) {
      const duration = TT.Config.WEAPONS.laser.beamDuration;
      this._pushBeam({
        points: points.slice(),
        color: color || '#ff2e63',
        life: duration,
        maxLife: duration
      });
      this.addShake(6.5);
    }

    spawnPickupEffect(x, y, color, text) {
      this._pushShockwave({
        x: x,
        y: y,
        radius: 6,
        maxRadius: 42,
        color: color || '#00f0ff',
        life: 0.34,
        maxLife: 0.34,
        lineWidth: 2.5
      });

      if (text) {
        this._pushFloatingText({
          x: x,
          y: y - 10,
          vy: -36,
          text: text,
          color: color || '#ffffff',
          life: 1.15,
          maxLife: 1.15
        });
      }
    }

    update(dt) {
      // 屏幕震动衰减
      if (this.shakeMag > 0) {
        this.shakeMag *= Math.pow(0.04, dt);
        if (this.shakeMag < 0.15) this.shakeMag = 0;
      }

      // 履带痕迹淡出
      for (let i = this.tracks.length - 1; i >= 0; i--) {
        const tr = this.tracks[i];
        tr.life -= dt;
        if (tr.life <= 0) this.tracks.splice(i, 1);
      }

      // 粒子更新
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        const damp = Math.pow(p.drag || 0.94, dt * 60);
        p.vx *= damp;
        p.vy *= damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'debris') {
          p.angle += p.vAngle * dt;
        } else if (p.kind === 'smoke') {
          p.size += dt * 14;
        }
      }

      // 冲击波扩散
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.life -= dt;
        if (sw.life <= 0) {
          this.shockwaves.splice(i, 1);
          continue;
        }
        const progress = 1 - sw.life / sw.maxLife;
        sw.radius = 6 + (sw.maxRadius - 6) * (1 - Math.pow(1 - progress, 2));
      }

      // 激光残影衰减
      for (let i = this.beams.length - 1; i >= 0; i--) {
        this.beams[i].life -= dt;
        if (this.beams[i].life <= 0) {
          this.beams.splice(i, 1);
        }
      }

      // 浮动文字
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.life -= dt;
        ft.y += ft.vy * dt;
        if (ft.life <= 0) {
          this.floatingTexts.splice(i, 1);
        }
      }
    }
  }

  TT.EffectsManager = EffectsManager;
})(window);
