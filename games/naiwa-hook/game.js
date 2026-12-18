(function () {
  'use strict';

  const GAME_ID = 'naiwa-hook';
  const GRAVITY = 1080;
  const WORLD_FLOOR_Y = 740;

  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }
    unlock() {
      if (this.muted) return;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) this.ctx = new AC();
        }
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      } catch (_) {}
    }
    tone(freq, dur, type, vol, endFreq) {
      if (this.muted || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
        g.gain.setValueAtTime(vol || 0.13, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (_) {}
    }
    hook() { this.tone(480, 0.09, 'triangle', 0.13, 860); }
    release() { this.tone(360, 0.12, 'sine', 0.11, 580); }
    bounce() { this.tone(240, 0.16, 'triangle', 0.16, 740); }
    boost() { this.tone(520, 0.22, 'sawtooth', 0.12, 1280); }
    coin() { this.tone(920, 0.1, 'triangle', 0.11, 1360); }
    clear() { this.tone(523, 0.13, 'triangle', 0.15); setTimeout(() => this.tone(659, 0.13, 'triangle', 0.15), 95); setTimeout(() => this.tone(880, 0.24, 'triangle', 0.16), 190); }
    fall() { this.tone(280, 0.3, 'sawtooth', 0.15, 70); }
  }

  class HookGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundFX();

      this.state = 'menu'; // menu | playing | over
      this.stage = 1;
      this.score = 0;
      this.coins = 0;
      this.combo = 1;
      this.bestCombo = 1;

      this.viewW = 1280;
      this.viewH = 720;
      this.dpr = 1;
      this.camX = 0;
      this.camY = 0;

      this.holding = false;
      this.anchors = [];
      this.trampolines = [];
      this.rings = [];
      this.stars = [];
      this.islands = [];
      this.particles = [];
      this.popups = [];
      this.trail = [];
      this.finishX = 2400;

      this.player = {
        x: 160, y: 260, vx: 340, vy: -120, r: 24,
        angle: 0, angVel: 0,
        hookedAnchor: null, ropeLen: 0,
        lastAnchorId: -1,
        scarfWave: 0
      };

      this.bgStars = Array.from({ length: 48 }, () => ({
        x: Math.random(), y: Math.random() * 0.6, r: 1 + Math.random() * 2, tw: Math.random() * 6.28
      }));

      this.dom = {
        hudStage: document.getElementById('hudStage'),
        hudScore: document.getElementById('hudScore'),
        hudCombo: document.getElementById('hudCombo'),
        progressFill: document.getElementById('progressFill'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        btnMute: document.getElementById('btnMute'),
        btnRestart: document.getElementById('btnRestart'),
        startModal: document.getElementById('startModal'),
        btnStart: document.getElementById('btnStart'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        overModal: document.getElementById('overModal'),
        overBadge: document.getElementById('overBadge'),
        resScore: document.getElementById('resScore'),
        resStage: document.getElementById('resStage'),
        resCombo: document.getElementById('resCombo'),
        resCoins: document.getElementById('resCoins'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnAgain: document.getElementById('btnAgain'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      this.buildStage(1);
      this.bindUI();
      this.resize();

      this.lastTime = performance.now();
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }

    buildStage(stageNum) {
      this.stage = stageNum;
      this.anchors = [];
      this.trampolines = [];
      this.rings = [];
      this.stars = [];
      this.islands = [];
      this.trail = [];

      const count = 8 + Math.min(10, stageNum * 2);
      const baseGap = 250 + Math.min(75, (stageNum - 1) * 12);
      let x = 280;

      // 起点浮空岛
      this.islands.push({ x: 140, y: 420, w: 150, h: 42, isStart: true });

      for (let i = 0; i < count; i++) {
        const ay = 115 + Math.sin(i * 1.45 + stageNum) * 58 + (Math.random() - 0.5) * 32;
        this.anchors.push({ id: i, x, y: ay, used: false });

        // 沿摆荡弧线放星星金币
        const midX = x + baseGap * 0.48;
        for (let k = -1; k <= 1; k++) {
          this.stars.push({
            x: midX + k * 34,
            y: ay + 150 + Math.abs(k) * 14,
            taken: false
          });
        }

        // 每隔几个锚点放弹簧床或霓虹加速环
        if (i % 3 === 1) {
          const tx = x + baseGap * 0.42;
          const ty = 495 + (Math.random() - 0.5) * 45;
          this.trampolines.push({ x: tx, y: ty, w: 86, squash: 0 });
          this.islands.push({ x: tx, y: ty + 18, w: 120, h: 36 });
        } else if (i % 3 === 2) {
          this.rings.push({
            x: x + baseGap * 0.5,
            y: ay + 145,
            r: 42,
            used: false
          });
        }
        x += baseGap + (Math.random() - 0.5) * 36;
      }

      this.finishX = x + 120;
      this.islands.push({ x: this.finishX + 40, y: 400, w: 200, h: 48, isFinish: true });

      this.player.x = 150;
      this.player.y = 260;
      this.player.vx = 360;
      this.player.vy = -120;
      this.player.angle = 0;
      this.player.angVel = 0;
      this.player.hookedAnchor = null;
      this.player.lastAnchorId = -1;
      this.holding = false;

      this.camX = 0;
      this.camY = 0;
      this.updateHud();
    }

    updateHud() {
      this.dom.hudStage.textContent = '第 ' + this.stage + ' 关';
      this.dom.hudScore.textContent = String(this.score);
      this.dom.hudCombo.textContent = 'x' + this.combo;
      const pct = Math.max(0, Math.min(100, ((this.player.x - 150) / Math.max(1, this.finishX - 150)) * 100));
      this.dom.progressFill.style.width = pct.toFixed(1) + '%';
    }

    bindUI() {
      const startHold = () => {
        if (this.state !== 'playing') return;
        this.sfx.unlock();
        if (!this.holding) {
          this.holding = true;
          this.tryAttachHook();
        }
      };
      const endHold = () => {
        if (!this.holding) return;
        this.holding = false;
        this.releaseHook();
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { if (this.canvas.setPointerCapture) this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        startHold();
      });
      this.canvas.addEventListener('pointerup', endHold);
      this.canvas.addEventListener('pointercancel', endHold);
      this.canvas.addEventListener('lostpointercapture', endHold);

      window.addEventListener('keydown', (e) => {
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          startHold();
        } else if (e.code === 'KeyR' && this.state !== 'menu') {
          this.startNewRun();
        }
      });
      window.addEventListener('keyup', (e) => {
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          endHold();
        }
      });
      window.addEventListener('blur', endHold);
      document.addEventListener('visibilitychange', () => { if (document.hidden) endHold(); });

      const openLb = () => {
        if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
          window.PlayroomStore.openModal(GAME_ID);
        }
      };
      this.dom.btnLeaderboard.addEventListener('click', openLb);
      this.dom.btnStartBoard.addEventListener('click', openLb);
      this.dom.btnOverBoard.addEventListener('click', openLb);

      this.dom.btnMute.addEventListener('click', () => {
        this.sfx.muted = !this.sfx.muted;
        this.dom.btnMute.textContent = this.sfx.muted ? '🔇' : '🔊';
      });
      this.dom.btnRestart.addEventListener('click', () => this.startNewRun());
      this.dom.btnStart.addEventListener('click', () => this.startNewRun());
      this.dom.btnAgain.addEventListener('click', () => this.startNewRun());
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = Math.max(320, rect.width);
      this.viewH = Math.max(240, rect.height);
      this.canvas.width = Math.round(this.viewW * this.dpr);
      this.canvas.height = Math.round(this.viewH * this.dpr);
    }

    startNewRun() {
      this.sfx.unlock();
      this.score = 0;
      this.coins = 0;
      this.combo = 1;
      this.bestCombo = 1;
      this.particles = [];
      this.popups = [];
      this.buildStage(1);
      this.state = 'playing';
      this.dom.startModal.classList.add('hidden');
      this.dom.overModal.classList.add('hidden');
      this.dom.naigaiBanner.classList.add('hidden');
    }

    tryAttachHook() {
      const p = this.player;
      let best = null;
      let bestScore = Infinity;
      for (let i = 0; i < this.anchors.length; i++) {
        const a = this.anchors[i];
        const dx = a.x - p.x;
        const dy = a.y - p.y;
        const dist = Math.hypot(dx, dy);
        // 优先抓前方且距离在 420px 内的上方锚环
        if (dx > -70 && dx < 390 && dist < 440) {
          const metric = dist + (dx < 0 ? 120 : 0);
          if (metric < bestScore) {
            bestScore = metric;
            best = a;
          }
        }
      }
      if (best) {
        p.hookedAnchor = best;
        p.ropeLen = Math.max(85, Math.min(270, Math.hypot(p.x - best.x, p.y - best.y)));
        if (best.id !== p.lastAnchorId) {
          p.lastAnchorId = best.id;
          best.used = true;
          this.combo += 1;
          if (this.combo > this.bestCombo) this.bestCombo = this.combo;
          const pts = 60 * this.combo;
          this.score += pts;
          this.spawnPopup(best.x, best.y - 26, '连荡 x' + this.combo + ' +' + pts, '#67e8f9');
        }
        this.sfx.hook();
        this.spawnBurst(best.x, best.y, '#fde047', 10);
      }
    }

    releaseHook() {
      const p = this.player;
      if (!p.hookedAnchor) return;
      p.hookedAnchor = null;
      // 顺势切线微微助推，保证手感丝滑
      if (p.vx > 80) {
        p.vx *= 1.12;
        p.vy = Math.min(p.vy - 65, -90);
      }
      p.angVel = p.vx > 0 ? 8.5 : -6.5;
      this.sfx.release();
    }

    spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 220;
        this.particles.push({
          x, y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          r: 2.5 + Math.random() * 4.5,
          color,
          life: 0.4 + Math.random() * 0.35,
          maxLife: 0.75
        });
      }
    }

    spawnPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color: color || '#fde047', life: 0.95, maxLife: 0.95 });
    }

    endRun() {
      if (this.state !== 'playing') return;
      this.state = 'over';
      this.holding = false;
      this.player.hookedAnchor = null;
      this.sfx.fall();

      this.dom.resScore.textContent = this.score.toLocaleString();
      this.dom.resStage.textContent = '第 ' + this.stage + ' 关';
      this.dom.resCombo.textContent = 'x' + this.bestCombo;
      this.dom.resCoins.textContent = String(this.coins);
      this.dom.naigaiBanner.classList.add('hidden');

      if (window.PlayroomStore && typeof window.PlayroomStore.recordScore === 'function') {
        try {
          const res = window.PlayroomStore.recordScore(GAME_ID, this.score, {
            stage: this.stage,
            bestCombo: this.bestCombo,
            coins: this.coins
          });
          const earned = res && res.coins && res.coins.earned ? res.coins.earned : 0;
          if (earned > 0) {
            this.dom.naigaiBanner.textContent = '🪙 本局获得 +' + earned + ' 奶盖币';
            this.dom.naigaiBanner.classList.remove('hidden');
          }
        } catch (_) {}
      }
      this.dom.overModal.classList.remove('hidden');
    }

    update(dt) {
      const p = this.player;
      p.scarfWave += dt * 11;

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pp = this.popups[i];
        pp.y -= 44 * dt;
        pp.life -= dt;
        if (pp.life <= 0) this.popups.splice(i, 1);
      }

      if (this.state !== 'playing') return;

      // 若按住屏幕且尚未挂钩，进入范围自动抓钩
      if (this.holding && !p.hookedAnchor) {
        this.tryAttachHook();
      }

      // 重力与位移
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // 单摆绳索约束
      if (p.hookedAnchor) {
        const a = p.hookedAnchor;
        const dx = p.x - a.x;
        const dy = p.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist > p.ropeLen) {
          const nx = dx / dist;
          const ny = dy / dist;
          p.x = a.x + nx * p.ropeLen;
          p.y = a.y + ny * p.ropeLen;
          // 消除径向外向速度，保留切线摆荡动能并给轻微泵浦加速
          const radialVel = p.vx * nx + p.vy * ny;
          if (radialVel > 0) {
            p.vx -= radialVel * nx;
            p.vy -= radialVel * ny;
          }
          // 摆荡顺势小助推（顺应当前切线方向，避免反向摆荡卡顿）
          const tx = -ny;
          const ty = nx;
          const tangSpeed = p.vx * tx + p.vy * ty;
          const dir = Math.abs(tangSpeed) > 15 ? (tangSpeed >= 0 ? 1 : -1) : (tx >= 0 ? 1 : -1);
          p.vx += tx * dir * 210 * dt;
          p.vy += ty * dir * 210 * dt;
        }
        // 绳长微微收紧防止拖地
        if (p.ropeLen > 140) p.ropeLen -= 45 * dt;
        p.angle = Math.atan2(p.vy, Math.max(120, p.vx)) * 0.55;
        p.angVel = 0;
      } else {
        p.angle += p.angVel * dt;
      }

      // 速度上限保护
      const spd = Math.hypot(p.vx, p.vy);
      if (spd > 1050) {
        p.vx = (p.vx / spd) * 1050;
        p.vy = (p.vy / spd) * 1050;
      }

      // 拖尾轨迹
      this.trail.push({ x: p.x, y: p.y });
      if (this.trail.length > 22) this.trail.shift();

      // 起点浮空岛安全弹射垫（防止开局或切关时犹豫直接漏穿掉落）
      const startIsl = this.islands[0];
      if (startIsl && startIsl.isStart && p.vy > 0 && Math.abs(p.x - startIsl.x) < startIsl.w * 0.55 && Math.abs((p.y + p.r) - startIsl.y) < 22) {
        p.y = startIsl.y - p.r;
        p.vy = -520;
        p.vx = Math.max(p.vx, 340);
        p.angVel = 5;
        this.sfx.bounce();
        this.spawnBurst(p.x, startIsl.y, '#4ade80', 8);
      }

      // 弹簧床反弹
      for (let i = 0; i < this.trampolines.length; i++) {
        const tr = this.trampolines[i];
        if (tr.squash > 0) tr.squash = Math.max(0, tr.squash - dt * 5);
        if (p.vy > 0 && Math.abs(p.x - tr.x) < tr.w * 0.55 && Math.abs((p.y + p.r) - tr.y) < 22) {
          p.y = tr.y - p.r;
          p.vy = -780;
          p.vx = Math.max(p.vx, 420);
          p.hookedAnchor = null;
          p.angVel = 10;
          tr.squash = 1;
          this.score += 180;
          this.sfx.bounce();
          this.spawnBurst(tr.x, tr.y, '#ff6b6b', 14);
          this.spawnPopup(tr.x, tr.y - 36, '🍄 超级弹射 +180', '#ff8787');
        }
      }

      // 霓虹加速环
      for (let i = 0; i < this.rings.length; i++) {
        const rg = this.rings[i];
        if (rg.used) continue;
        if (Math.hypot(p.x - rg.x, p.y - rg.y) < rg.r + p.r) {
          rg.used = true;
          p.vx = Math.max(p.vx + 240, 680);
          p.vy = Math.min(p.vy, -240);
          this.score += 250;
          this.sfx.boost();
          this.spawnBurst(rg.x, rg.y, '#38bdf8', 18);
          this.spawnPopup(rg.x, rg.y - 30, '⚡ 穿环暴冲 +250', '#38bdf8');
        }
      }

      // 星星金币
      for (let i = 0; i < this.stars.length; i++) {
        const st = this.stars[i];
        if (st.taken) continue;
        if (Math.hypot(p.x - st.x, p.y - st.y) < p.r + 18) {
          st.taken = true;
          this.coins += 1;
          this.score += 50;
          this.sfx.coin();
          this.spawnBurst(st.x, st.y, '#fde047', 6);
        }
      }

      // 冲过终点！自动无缝切下一关
      if (p.x >= this.finishX) {
        const clearBonus = 600 + this.stage * 150;
        this.score += clearBonus;
        this.sfx.clear();
        this.spawnBurst(this.finishX, p.y, '#fde047', 30);
        this.spawnPopup(this.finishX, p.y - 40, '🏁 通关 +' + clearBonus + '！', '#4ade80');
        this.buildStage(this.stage + 1);
        return;
      }

      // 掉落深渊
      if (p.y > WORLD_FLOOR_Y) {
        this.endRun();
        return;
      }

      // 平滑镜头
      const targetCamX = p.x - this.viewW * 0.30;
      const targetCamY = Math.max(-140, Math.min(140, p.y - this.viewH * 0.48));
      this.camX += (targetCamX - this.camX) * Math.min(1, dt * 8);
      this.camY += (targetCamY - this.camY) * Math.min(1, dt * 5);

      this.updateHud();
    }

    drawNaiwa(ctx) {
      const p = this.player;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      const r = p.r;

      // 飘动青色围巾尾巴
      const wv = Math.sin(p.scarfWave) * 8;
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#0e7490';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, -4);
      ctx.quadraticCurveTo(-r * 1.8, -14 + wv, -r * 2.5, -4 - wv * 0.6);
      ctx.quadraticCurveTo(-r * 1.6, 8 + wv * 0.5, -r * 0.6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 经典暖黄梨形奶蛙
      const grad = ctx.createLinearGradient(-r, -r, r, r);
      grad.addColorStop(0, '#fff078');
      grad.addColorStop(0.55, '#ffd43b');
      grad.addColorStop(1, '#e89a14');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#995b06';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 2, r * 0.96, r * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 奶白肚皮
      ctx.fillStyle = '#fff9e6';
      ctx.beginPath();
      ctx.ellipse(3, 8, r * 0.58, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      // 围巾领口
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#0e7490';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-r * 0.85, -4, r * 1.7, 8, 4);
      ctx.fill();
      ctx.stroke();

      // 圆绿大眼
      [-7, 9].forEach((ex) => {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex, -11, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2e9d5b';
        ctx.beginPath();
        ctx.arc(ex + 1, -11, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(ex + 1.5, -11, 1.7, 0, Math.PI * 2);
        ctx.fill();
      });

      // 开心笑嘴
      ctx.strokeStyle = '#5c1a1b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(2, -5, 6, 0.2, Math.PI - 0.2);
      ctx.stroke();

      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // 梦幻黄昏紫粉天空
      const sky = ctx.createLinearGradient(0, 0, 0, this.viewH);
      sky.addColorStop(0, '#31266e');
      sky.addColorStop(0.5, '#9d4d88');
      sky.addColorStop(1, '#ffb585');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // 闪烁星点
      const now = performance.now() * 0.002;
      ctx.fillStyle = '#fff9db';
      for (let i = 0; i < this.bgStars.length; i++) {
        const s = this.bgStars[i];
        ctx.globalAlpha = 0.35 + 0.55 * Math.sin(now + s.tw);
        ctx.beginPath();
        ctx.arc(s.x * this.viewW, s.y * this.viewH, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 底部粉紫云海
      ctx.fillStyle = 'rgba(255, 220, 200, 0.22)';
      for (let i = 0; i < 9; i++) {
        const cx = ((i * 220 - this.camX * 0.18) % (this.viewW + 300) + (this.viewW + 300)) % (this.viewW + 300) - 150;
        ctx.beginPath();
        ctx.arc(cx, this.viewH - 12, 95, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(-this.camX, -this.camY);

      // 浮空岛
      for (let i = 0; i < this.islands.length; i++) {
        const isl = this.islands[i];
        ctx.fillStyle = '#7c5c50';
        ctx.beginPath();
        ctx.moveTo(isl.x - isl.w * 0.5, isl.y);
        ctx.lineTo(isl.x + isl.w * 0.5, isl.y);
        ctx.lineTo(isl.x + isl.w * 0.25, isl.y + isl.h * 1.4);
        ctx.lineTo(isl.x - isl.w * 0.25, isl.y + isl.h * 1.3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.ellipse(isl.x, isl.y, isl.w * 0.52, 13, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 终点黑白格子拱门
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(this.finishX - 6, 260, 10, 140);
      ctx.fillRect(this.finishX + 86, 260, 10, 140);
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 6; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#0f172a' : '#ffffff';
          ctx.fillRect(this.finishX + c * 16, 262 + r * 14, 16, 14);
        }
      }

      // 弹簧床
      for (let i = 0; i < this.trampolines.length; i++) {
        const tr = this.trampolines[i];
        const sq = tr.squash * 7;
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(tr.x - 16, tr.y + sq);
        ctx.lineTo(tr.x + 16, tr.y + 10);
        ctx.lineTo(tr.x - 16, tr.y + 18);
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(tr.x - tr.w * 0.5, tr.y - 7 + sq, tr.w, 14, 7);
        ctx.fill();
        ctx.stroke();
      }

      // 霓虹加速环
      for (let i = 0; i < this.rings.length; i++) {
        const rg = this.rings[i];
        ctx.save();
        ctx.translate(rg.x, rg.y);
        ctx.strokeStyle = rg.used ? 'rgba(148,163,184,0.45)' : '#38bdf8';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 16, rg.r, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (!rg.used) {
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(0, 0, 10, rg.r - 8, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 星星金币
      const bob = Math.sin(now * 3) * 4;
      for (let i = 0; i < this.stars.length; i++) {
        const st = this.stars[i];
        if (st.taken) continue;
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(st.x, st.y + bob, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 金色锚环
      for (let i = 0; i < this.anchors.length; i++) {
        const a = this.anchors[i];
        const isHooked = this.player.hookedAnchor === a;
        ctx.save();
        ctx.translate(a.x, a.y);
        if (isHooked) {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.25)';
          ctx.beginPath();
          ctx.arc(0, 0, 32, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = isHooked ? '#ffffff' : (a.used ? '#67e8f9' : '#fde047');
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 飞行星光拖尾
      if (this.trail.length > 2) {
        ctx.beginPath();
        for (let i = 0; i < this.trail.length; i++) {
          const pt = this.trail[i];
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = 'rgba(255, 248, 214, 0.55)';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // 飞索绳线
      if (this.player.hookedAnchor) {
        const a = this.player.hookedAnchor;
        ctx.strokeStyle = '#fff8d6';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(this.player.x, this.player.y);
        ctx.lineTo(a.x, a.y);
        ctx.stroke();
      }

      // 主角奶蛙
      this.drawNaiwa(ctx);

      // 粒子与飘字
      for (let i = 0; i < this.particles.length; i++) {
        const pt = this.particles[i];
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (let i = 0; i < this.popups.length; i++) {
        const pp = this.popups[i];
        ctx.globalAlpha = Math.max(0, pp.life / pp.maxLife);
        ctx.font = '900 17px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(15,23,42,0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(pp.text, pp.x, pp.y);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();
      ctx.restore();
    }

    loop(now) {
      const dt = Math.min(0.035, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      requestAnimationFrame(this.loop);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new HookGame();
  });
})();
