(function () {
  'use strict';

  const GAME_ID = 'naiwa-tower-math';
  const LOGICAL_W = 1280;
  const LOGICAL_H = 720;

  // =========================================================
  // Web Audio 原生合成音效引擎（零外部依赖）
  // =========================================================
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }
    unlock() {
      if (this.muted) return;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }
    tone(freq, endFreq, dur, type, vol, delay) {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
      }
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(vol || 0.14, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }
    noise(dur, vol, highpass, delay) {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;
      const t0 = this.ctx.currentTime + (delay || 0);
      const bufferSize = Math.floor(this.ctx.sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = highpass ? 'highpass' : 'bandpass';
      filter.frequency.setValueAtTime(highpass || 1200, t0);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol || 0.16, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    }
    select() {
      this.tone(520, 740, 0.07, 'triangle', 0.1);
    }
    dash() {
      this.tone(260, 620, 0.16, 'sine', 0.11);
      this.noise(0.12, 0.08, 1800);
    }
    slashWin() {
      this.noise(0.16, 0.24, 1600);
      this.tone(880, 220, 0.14, 'sawtooth', 0.13);
      this.tone(180, 65, 0.22, 'triangle', 0.22);
      this.tone(523.25, 659.25, 0.12, 'triangle', 0.12, 0.08);
      this.tone(783.99, 1046.5, 0.18, 'triangle', 0.14, 0.15);
    }
    buffGold() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => this.tone(n, n * 1.02, 0.16, 'triangle', 0.13, idx * 0.055));
    }
    trapPurple() {
      this.tone(310, 110, 0.28, 'sawtooth', 0.14);
      this.tone(220, 90, 0.3, 'square', 0.08, 0.04);
    }
    defeat() {
      this.tone(170, 55, 0.28, 'sawtooth', 0.2);
      this.noise(0.2, 0.18, 500);
      this.tone(330, 220, 0.22, 'triangle', 0.12, 0.18);
      this.tone(220, 130, 0.36, 'triangle', 0.14, 0.36);
    }
    victory() {
      const melody = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      melody.forEach((n, idx) => this.tone(n, n, 0.22, 'triangle', 0.15, idx * 0.085));
    }
  }

  // =========================================================
  // 10 关严谨验算关卡配置（由浅入深，100%可解）
  // =========================================================
  // floors 从底到顶排序（index 0 是 1F 底层，最后一个是顶层）
  // 每个 floor.items 包含 1~2 个实体：
  //   kind: 'enemy' | 'buff' | 'trap' | 'princess'
  //   enemyType: 'jelly' | 'shark' | 'boar' | 'dragon'
  //   op: '+' | 'x' | '-' | '/'
  //   val: 数值
  //   blocksNext: true 表示必须先触发左侧实体，同层右侧实体才会解锁
  const LEVELS = [
    {
      name: '初试锋芒',
      startPower: 18,
      parPower: 165,
      hint: '击败比自己弱的敌人会吸收战力；留意 ×2 圣剑的拾取时机！',
      towers: [
        {
          floors: [
            { items: [{ kind: 'enemy', enemyType: 'jelly', val: 12 }] },
            { items: [{ kind: 'buff', op: 'x', val: 2, itemType: 'sword' }, { kind: 'enemy', enemyType: 'shark', val: 25 }] },
            { items: [{ kind: 'enemy', enemyType: 'dragon', val: 80 }, { kind: 'princess' }] }
          ]
        }
      ]
    },
    {
      name: '加倍的艺术',
      startPower: 10,
      parPower: 170,
      hint: '乘法增益越晚吃收益越高，同时小心别误触紫色陷阱！',
      towers: [
        {
          floors: [
            { items: [{ kind: 'buff', op: '+', val: 7, itemType: 'shield' }, { kind: 'enemy', enemyType: 'jelly', val: 8 }] },
            { items: [{ kind: 'enemy', enemyType: 'shark', val: 22 }] },
            { items: [{ kind: 'buff', op: 'x', val: 2, itemType: 'sword' }, { kind: 'trap', op: '-', val: 6 }] },
            { items: [{ kind: 'enemy', enemyType: 'boar', val: 85 }, { kind: 'princess' }] }
          ]
        }
      ]
    },
    {
      name: '以退为进',
      startPower: 20,
      parPower: 420,
      hint: '部分增益被陷阱封锁，权衡破除陷阱的代价与时机！',
      towers: [
        {
          floors: [
            { items: [{ kind: 'buff', op: '+', val: 10, itemType: 'sword' }, { kind: 'enemy', enemyType: 'jelly', val: 15 }] },
            { items: [{ kind: 'trap', op: '-', val: 8, blocksNext: true }, { kind: 'buff', op: 'x', val: 2, itemType: 'sword' }] },
            { items: [{ kind: 'enemy', enemyType: 'shark', val: 40 }, { kind: 'enemy', enemyType: 'boar', val: 95 }] },
            { items: [{ kind: 'enemy', enemyType: 'dragon', val: 200 }, { kind: 'princess' }] }
          ]
        }
      ]
    },
    {
      name: '虚弱迷阵',
      startPower: 15,
      parPower: 520,
      hint: '并非所有房间都必须进入，绕开致命减益才能滚出高战力！',
      towers: [
        {
          floors: [
            { items: [{ kind: 'buff', op: '+', val: 13, itemType: 'shield' }, { kind: 'enemy', enemyType: 'jelly', val: 12 }] },
            { items: [{ kind: 'enemy', enemyType: 'shark', val: 35 }, { kind: 'buff', op: 'x', val: 2, itemType: 'sword' }] },
            { items: [{ kind: 'trap', op: '/', val: 2 }, { kind: 'enemy', enemyType: 'boar', val: 130 }] },
            { items: [{ kind: 'enemy', enemyType: 'dragon', val: 260 }, { kind: 'princess' }] }
          ]
        }
      ]
    },
    {
      name: '五层恶龙堡',
      startPower: 25,
      parPower: 840,
      hint: '高层恶龙战力惊人，算好每一步加法与乘法的先后顺序！',
      towers: [
        {
          floors: [
            { items: [{ kind: 'buff', op: '+', val: 15, itemType: 'sword' }, { kind: 'enemy', enemyType: 'jelly', val: 20 }] },
            { items: [{ kind: 'enemy', enemyType: 'shark', val: 50 }, { kind: 'buff', op: '+', val: 25, itemType: 'shield' }] },
            { items: [{ kind: 'enemy', enemyType: 'boar', val: 110 }] },
            { items: [{ kind: 'trap', op: '-', val: 20, blocksNext: true }, { kind: 'buff', op: 'x', val: 2, itemType: 'sword' }] },
            { items: [{ kind: 'enemy', enemyType: 'dragon', val: 420 }, { kind: 'princess' }] }
          ]
        }
      ]
    },
    {
      name: '双塔奇谋',
      startPower: 30,
      parPower: 1450,
      hint: '双塔可自由穿梭！先计算 ÷2 接 ×3 的净倍率再决定何时入场！',
      towers: [
        {
          floors: [
            { items: [{ kind: 'enemy', enemyType: 'jelly', val: 25 }] },
            { items: [{ kind: 'buff', op: '+', val: 30, itemType: 'sword' }, { kind: 'enemy', enemyType: 'shark', val: 60 }] },
            { items: [{ kind: 'enemy', enemyType: 'boar', val: 130 }] }
          ]
        },
        {
          floors: [
            { items: [{ kind: 'trap', op: '/', val: 2, blocksNext: true }, { kind: 'buff', op: 'x', val: 3, itemType: 'sword' }] },
            { items: [{ kind: 'enemy', enemyType: 'boar', val: 350 }] },
            { items: [{ kind: 'enemy', enemyType: 'dragon', val: 720 }, { kind: 'princess' }] }
          ]
        }
      ]
    },
    {
      name: '铁甲双雄',
      startPower: 40,
      parPower: 3400,
      hint: '双塔互通！高楼层的无锁道具也能跨塔提前拾取，别只盯着一座塔打！',
      towers: [
        {
          floors: [
            { items: [{ kind: 'buff', op: '+', val: 20, itemType: 'shield' }, { kind: 'enemy', enemyType: 'jelly', val: 35 }] },
            { items: [{ kind: 'enemy', enemyType: 'shark', val: 85 }] },
            { items: [{ kind: 'trap', op: '-', val: 30, blocksNext: true }, { kind: 'buff', op: 'x', val: 2, itemType: 'sword' }] }
          ]
        },
        {
          floors: [
            { items: [{ kind: 'enemy', enemyType: 'shark', val: 160 }] },
            { items: [{ kind: 'enemy', enemyType: 'boar', val: 340 }, { kind: 'buff', op: '+', val: 60, itemType: 'sword' }] },
            { items: [{ kind: 'enemy', enemyType: 'boar', val: 680 }] },
            { items: [{ kind: 'enemy', enemyType: 'dragon', val: 1750 }, { kind: 'princess' }] }
          ]
        }
      ]
    },
    {
      name: '乘法狂潮',
      startPower: 50,
      parPower: 6400,
      hint: '两把 ×2 圣剑用早了会打不过恶龙，先攒够基础战力再翻倍！',
      towers: [
        {
          floors: [
            { items: [{ kind: 'enemy', enemyType: 'jelly', val: 45 }] },
            { items: [{ kind: 'buff', op: '+', val: 40, itemType: 'sword' }, { kind: 'enemy', enemyType: 'shark', val: 120 }] },
            { items: [{ kind: 'buff', op: 'x', val: 2, itemType: 'sword' }] },
            { items: [{ kind: 'enemy', enemyType: 'boar', val: 480 }] }
          ]
        },
        {
          floors: [
            { items: [{ kind: 'enemy', enemyType: 'shark', val: 230 }] },
            { items: [{ kind: 'trap', op: '-', val: 50, blocksNext: true }, { kind: 'buff', op: 'x', val: 2, itemType: 'sword' }] },
            { items: [{ kind: 'enemy', enemyType: 'boar', val: 950 }, { kind: 'trap', op: '/', val: 2 }] },
            { items: [{ kind: 'enemy', enemyType: 'dragon', val: 3100 }, { kind: 'princess' }] }
          ]
        }
      ]
    },
    {
      name: '诅咒双垒',
      startPower: 80,
      parPower: 11500,
      hint: '两道诅咒陷阱后都藏着巨额倍率，选错先后顺序就会功亏一篑！',
      towers: [
        {
          floors: [
            { items: [{ kind: 'buff', op: '+', val: 50, itemType: 'shield' }, { kind: 'enemy', enemyType: 'jelly', val: 70 }] },
            { items: [{ kind: 'enemy', enemyType: 'shark', val: 180 }] },
            { items: [{ kind: 'trap', op: '/', val: 2, blocksNext: true }, { kind: 'buff', op: 'x', val: 3, itemType: 'sword' }] },
            { items: [{ kind: 'enemy', enemyType: 'boar', val: 520 }] }
          ]
        },
        {
          floors: [
            { items: [{ kind: 'enemy', enemyType: 'shark', val: 360 }] },
            { items: [{ kind: 'enemy', enemyType: 'boar', val: 1050 }, { kind: 'buff', op: '+', val: 150, itemType: 'sword' }] },
            { items: [{ kind: 'trap', op: '-', val: 120, blocksNext: true }, { kind: 'buff', op: 'x', val: 2, itemType: 'sword' }] },
            { items: [{ kind: 'enemy', enemyType: 'dragon', val: 6200 }, { kind: 'princess' }] }
          ]
        }
      ]
    },
    {
      name: '终极恶龙巢',
      startPower: 120,
      parPower: 21000,
      hint: '终极恶龙巢！只有把加法收割与双倍率顺序算到极致才能屠龙！',
      towers: [
        {
          floors: [
            { items: [{ kind: 'buff', op: '+', val: 80, itemType: 'sword' }, { kind: 'enemy', enemyType: 'jelly', val: 100 }] },
            { items: [{ kind: 'enemy', enemyType: 'shark', val: 280 }] },
            { items: [{ kind: 'trap', op: '-', val: 60, blocksNext: true }, { kind: 'buff', op: 'x', val: 2, itemType: 'sword' }] },
            { items: [{ kind: 'enemy', enemyType: 'boar', val: 1100 }] }
          ]
        },
        {
          floors: [
            { items: [{ kind: 'enemy', enemyType: 'shark', val: 550 }] },
            { items: [{ kind: 'trap', op: '/', val: 2, blocksNext: true }, { kind: 'buff', op: 'x', val: 3, itemType: 'sword' }] },
            { items: [{ kind: 'enemy', enemyType: 'boar', val: 3200 }, { kind: 'buff', op: '+', val: 300, itemType: 'shield' }] },
            { items: [{ kind: 'enemy', enemyType: 'dragon', val: 10800 }, { kind: 'princess' }] }
          ]
        }
      ]
    }
  ];

  // =========================================================
  // 绘图辅助函数（正版奶蛙与 5 大融合变体）
  // =========================================================
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // 正版奶蛙基础身体（暖黄梨形无脖胖身 #FFD43B、奶白大圆肚 #FFF6DC、圆绿眼、棕褐手脚）
  function drawBaseNaiwa(ctx, x, y, s, opts) {
    const o = opts || {};
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);

    // 脚丫（棕褐 #8C5327）
    ctx.fillStyle = '#8C5327';
    ctx.strokeStyle = '#5C3409';
    ctx.lineWidth = 2.6;
    // 左脚
    ctx.beginPath();
    ctx.moveTo(-18, 28);
    ctx.lineTo(-27, 38);
    ctx.lineTo(-18, 37);
    ctx.lineTo(-14, 40);
    ctx.lineTo(-8, 36);
    ctx.lineTo(-9, 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 右脚
    ctx.beginPath();
    ctx.moveTo(18, 28);
    ctx.lineTo(27, 38);
    ctx.lineTo(18, 37);
    ctx.lineTo(14, 40);
    ctx.lineTo(8, 36);
    ctx.lineTo(9, 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 手臂（若未隐藏）
    if (!o.hideArms) {
      ctx.fillStyle = '#FFD43B';
      // 左手
      ctx.beginPath();
      ctx.ellipse(-30, 3, 10, 6, -0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 右手
      if (!o.hideRightArm) {
        ctx.beginPath();
        ctx.ellipse(30, 3, 10, 6, 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // 棕褐小爪尖
      ctx.fillStyle = '#8C5327';
      ctx.beginPath();
      ctx.arc(-36, 7, 3.6, 0, Math.PI * 2);
      ctx.fill();
      if (!o.hideRightArm) {
        ctx.beginPath();
        ctx.arc(36, 7, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 暖黄梨形无脖胖身
    const bodyGrad = ctx.createRadialGradient(-8, -14, 6, 0, 4, 44);
    bodyGrad.addColorStop(0, '#FFE46B');
    bodyGrad.addColorStop(0.68, '#FFD43B');
    bodyGrad.addColorStop(1, '#F2AE1C');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#5C3409';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -36);
    ctx.bezierCurveTo(22, -36, 33, -10, 34, 10);
    ctx.bezierCurveTo(35, 27, 20, 33, 0, 33);
    ctx.bezierCurveTo(-20, 33, -35, 27, -34, 10);
    ctx.bezierCurveTo(-33, -10, -22, -36, 0, -36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 奶白大圆肚 #FFF6DC
    ctx.fillStyle = '#FFF6DC';
    ctx.beginPath();
    ctx.ellipse(0, 12, 22, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // 脸颊微红
    ctx.fillStyle = 'rgba(255, 130, 110, 0.34)';
    ctx.beginPath();
    ctx.ellipse(-16, -6, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(16, -6, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 圆绿眼（除非眯眼笑）
    if (o.happyEyes) {
      ctx.strokeStyle = '#5C3409';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-10, -14, 5, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(10, -14, 5, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (o.dizzyEyes) {
      ctx.strokeStyle = '#5C3409';
      ctx.lineWidth = 2.5;
      [-10, 10].forEach(ex => {
        ctx.beginPath();
        ctx.moveTo(ex - 4, -18); ctx.lineTo(ex + 4, -10);
        ctx.moveTo(ex + 4, -18); ctx.lineTo(ex - 4, -10);
        ctx.stroke();
      });
    } else {
      [-10, 10].forEach(ex => {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#5C3409';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ex, -15, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 翠绿虹膜
        ctx.fillStyle = '#2E9D5B';
        ctx.beginPath();
        ctx.arc(ex + (o.lookX || 0), -15 + (o.lookY || 0), 4.1, 0, Math.PI * 2);
        ctx.fill();
        // 黑瞳孔
        ctx.fillStyle = '#142218';
        ctx.beginPath();
        ctx.arc(ex + (o.lookX || 0), -15 + (o.lookY || 0), 2.1, 0, Math.PI * 2);
        ctx.fill();
        // 高光
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 1.5, -17, 1.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 嘴巴
    if (o.openMouth) {
      ctx.fillStyle = '#991B1B';
      ctx.strokeStyle = '#5C3409';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, -6);
      ctx.quadraticCurveTo(0, -4, 7, -6);
      ctx.quadraticCurveTo(6, 5, 0, 5);
      ctx.quadraticCurveTo(-6, 5, -7, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 小舌头
      ctx.fillStyle = '#F87171';
      ctx.beginPath();
      ctx.ellipse(0, 2, 4, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#5C3409';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, -6);
      ctx.quadraticCurveTo(0, 1, 6, -6);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 主角：骑士奶蛙（戴铁桶头盔 + 蓝色羽饰 + 大宝剑）
  function drawKnightNaiwa(ctx, x, y, s, time, swingAngle, dizzy) {
    ctx.save();
    ctx.translate(x, y);
    const bob = Math.sin(time * 4.2) * 2.5;
    ctx.translate(0, bob);

    // 基础正版奶蛙
    drawBaseNaiwa(ctx, 0, 0, s, {
      hideRightArm: true,
      openMouth: !dizzy,
      dizzyEyes: dizzy,
      lookX: 1.2
    });

    ctx.scale(s, s);

    // 蓝色羽毛翎饰
    ctx.save();
    const plumeWave = Math.sin(time * 6) * 0.08;
    ctx.rotate(plumeWave);
    ctx.fillStyle = '#2563EB';
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-4, -39);
    ctx.bezierCurveTo(-24, -64, -44, -46, -34, -26);
    ctx.bezierCurveTo(-26, -35, -15, -36, -6, -32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 铁桶骑士头盔（露出呆萌圆绿眼与笑脸）
    const helmGrad = ctx.createLinearGradient(-26, -42, 26, -12);
    helmGrad.addColorStop(0, '#E2E8F0');
    helmGrad.addColorStop(0.5, '#CBD5E1');
    helmGrad.addColorStop(1, '#94A3B8');
    ctx.fillStyle = helmGrad;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-25, -18);
    ctx.bezierCurveTo(-27, -45, 27, -45, 25, -18);
    ctx.lineTo(22, -16);
    ctx.quadraticCurveTo(0, -25, -22, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 头盔铆钉与中脊
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -39);
    ctx.lineTo(0, -22);
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    [-16, 16].forEach(rx => {
      ctx.beginPath();
      ctx.arc(rx, -24, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // 右手与大宝剑
    ctx.save();
    ctx.translate(24, 0);
    ctx.rotate((swingAngle || 0) - 0.18 + Math.sin(time * 3.5) * 0.06);
    // 右手臂
    ctx.fillStyle = '#FFD43B';
    ctx.strokeStyle = '#5C3409';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(9, -6, 11, 6, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 剑柄与冰蓝光剑身
    ctx.translate(18, -14);
    ctx.rotate(0.28);
    // 剑柄
    ctx.fillStyle = '#8C5327';
    ctx.strokeStyle = '#5C3409';
    ctx.lineWidth = 2.2;
    roundRectPath(ctx, -3.5, 2, 7, 15, 2);
    ctx.fill(); ctx.stroke();
    // 剑格（金色）
    ctx.fillStyle = '#FFD43B';
    roundRectPath(ctx, -14, -4, 28, 7, 3);
    ctx.fill(); ctx.stroke();
    // 闪耀冰蓝大宝剑
    const swordGrad = ctx.createLinearGradient(-10, -56, 10, -4);
    swordGrad.addColorStop(0, '#FFFFFF');
    swordGrad.addColorStop(0.45, '#7DD3FC');
    swordGrad.addColorStop(1, '#0284C7');
    ctx.fillStyle = swordGrad;
    ctx.strokeStyle = '#0369A1';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.lineTo(10, -14);
    ctx.lineTo(6, -4);
    ctx.lineTo(-6, -4);
    ctx.lineTo(-10, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 剑身中央亮脊
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -50);
    ctx.lineTo(0, -7);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  // 敌怪1：果冻奶蛙（Q弹琥珀金黄果冻 + 焦糖顶 + 圆绿眼）
  function drawJellyNaiwa(ctx, x, y, s, time) {
    ctx.save();
    ctx.translate(x, y);
    const sx = 1 + Math.sin(time * 5.2) * 0.05;
    const sy = 1 - Math.sin(time * 5.2) * 0.05;
    ctx.scale(s * sx, s * sy);

    // 果冻本体（暖黄琥珀透明感）
    const jg = ctx.createRadialGradient(-8, -10, 4, 0, 6, 40);
    jg.addColorStop(0, '#FFF3B0');
    jg.addColorStop(0.55, '#FFD43B');
    jg.addColorStop(1, '#E67700');
    ctx.fillStyle = jg;
    ctx.strokeStyle = '#8C4A08';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.bezierCurveTo(22, -32, 28, -4, 34, 18);
    ctx.bezierCurveTo(40, 30, 26, 34, 12, 32);
    ctx.bezierCurveTo(4, 35, -4, 35, -12, 32);
    ctx.bezierCurveTo(-26, 34, -40, 30, -34, 18);
    ctx.bezierCurveTo(-28, -4, -22, -32, 0, -32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 奶白肚皮光晕
    ctx.fillStyle = 'rgba(255, 246, 220, 0.78)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 18, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // 焦糖布丁顶酱
    ctx.fillStyle = '#92400E';
    ctx.strokeStyle = '#5C2606';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-18, -24);
    ctx.quadraticCurveTo(0, -38, 18, -24);
    ctx.quadraticCurveTo(22, -14, 12, -16);
    ctx.quadraticCurveTo(6, -10, 0, -16);
    ctx.quadraticCurveTo(-8, -10, -14, -16);
    ctx.quadraticCurveTo(-22, -15, -18, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 晶莹高光
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(-14, -4, 4, 8, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // 圆绿眼
    [-9, 9].forEach(ex => {
      ctx.fillStyle = '#FFF';
      ctx.beginPath(); ctx.arc(ex, -6, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2E9D5B';
      ctx.beginPath(); ctx.arc(ex, -6, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(ex, -6, 1.5, 0, Math.PI * 2); ctx.fill();
    });
    ctx.strokeStyle = '#5C3409';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-5, 3);
    ctx.quadraticCurveTo(0, 8, 5, 3);
    ctx.stroke();

    ctx.restore();
  }

  // 敌怪2：鲨鱼奶蛙（穿蓝鲨鱼连体服的正版暖黄奶蛙）
  function drawSharkNaiwa(ctx, x, y, s, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.translate(0, Math.sin(time * 4.5) * 2);
    ctx.scale(s, s);

    // 摇摆鲨鱼尾
    ctx.save();
    ctx.translate(22, 16);
    ctx.rotate(Math.sin(time * 6) * 0.16);
    ctx.fillStyle = '#3B82F6';
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(20, -14);
    ctx.lineTo(14, 2);
    ctx.lineTo(22, 14);
    ctx.lineTo(0, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 背鳍
    ctx.fillStyle = '#2563EB';
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6, -34);
    ctx.quadraticCurveTo(4, -52, 16, -30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 鲨鱼连体服身体
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#0C4A6E';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -37);
    ctx.bezierCurveTo(24, -37, 32, -10, 32, 12);
    ctx.bezierCurveTo(32, 28, 18, 34, 0, 34);
    ctx.bezierCurveTo(-18, 34, -32, 28, -32, 12);
    ctx.bezierCurveTo(-32, -10, -24, -37, 0, -37);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 鲨鱼脚与侧鳍
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.ellipse(-32, 4, 11, 6, -0.5, 0, Math.PI * 2);
    ctx.ellipse(32, 4, 11, 6, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 浅白肚皮
    ctx.fillStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.ellipse(0, 15, 19, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // 鲨鱼大嘴齿圈 + 里面露出的暖黄奶蛙圆脸！
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, -10, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0C4A6E';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 暖黄奶蛙脸
    ctx.fillStyle = '#FFD43B';
    ctx.beginPath();
    ctx.arc(0, -10, 16.5, 0, Math.PI * 2);
    ctx.fill();

    // 锯齿状鲨鱼小牙
    ctx.fillStyle = '#FFFFFF';
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 5) {
      const tx = Math.cos(a) * 18;
      const ty = -10 + Math.sin(a) * 18;
      ctx.beginPath();
      ctx.arc(tx, ty, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 圆绿眼与笑嘴
    [-7, 7].forEach(ex => {
      ctx.fillStyle = '#FFF';
      ctx.beginPath(); ctx.arc(ex, -13, 4.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2E9D5B';
      ctx.beginPath(); ctx.arc(ex, -13, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(ex, -13, 1.4, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = '#991B1B';
    ctx.beginPath();
    ctx.arc(0, -5, 5, 0, Math.PI);
    ctx.fill();

    // 鲨鱼兜帽上的豆豆眼
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-15, -28, 2.5, 0, Math.PI * 2);
    ctx.arc(15, -28, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 敌怪3：铁甲猪奶蛙（身披铁甲、猪耳尖角头盔、手持重锤）
  function drawBoarNaiwa(ctx, x, y, s, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.translate(0, Math.sin(time * 3.8) * 1.8);

    // 先画正版暖黄奶蛙本体
    drawBaseNaiwa(ctx, 0, 0, s, { openMouth: false, lookX: -1 });

    ctx.scale(s, s);

    // 铁甲胸甲（露出中间一圈奶白圆肚边）
    ctx.fillStyle = '#64748B';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-29, 2);
    ctx.quadraticCurveTo(0, 12, 29, 2);
    ctx.lineTo(27, 22);
    ctx.quadraticCurveTo(0, 30, -27, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 胸甲金铆钉
    ctx.fillStyle = '#FACC15';
    [-16, 0, 16].forEach(rx => {
      ctx.beginPath(); ctx.arc(rx, 14, 2.8, 0, Math.PI * 2); ctx.fill();
    });

    // 铁甲猪头盔 + 尖獠牙 + 猪耳
    ctx.fillStyle = '#94A3B8';
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2.6;
    // 猪耳
    ctx.beginPath();
    ctx.moveTo(-22, -26); ctx.lineTo(-30, -42); ctx.lineTo(-12, -33); ctx.closePath();
    ctx.moveTo(22, -26); ctx.lineTo(30, -42); ctx.lineTo(12, -33); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // 头盔顶
    ctx.beginPath();
    ctx.arc(0, -22, 23, Math.PI, 0);
    ctx.lineTo(23, -18);
    ctx.quadraticCurveTo(0, -24, -23, -18);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 粉棕猪鼻子贴片 + 两侧白獠牙
    ctx.fillStyle = '#FDBA74';
    ctx.strokeStyle = '#7C2D12';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, -7, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7C2D12';
    ctx.beginPath();
    ctx.arc(-3, -7, 1.5, 0, Math.PI * 2);
    ctx.arc(3, -7, 1.5, 0, Math.PI * 2);
    ctx.fill();
    // 獠牙
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(-12, -3); ctx.lineTo(-16, -12); ctx.lineTo(-8, -5); ctx.closePath();
    ctx.moveTo(12, -3); ctx.lineTo(16, -12); ctx.lineTo(8, -5); ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 左侧重锤
    ctx.save();
    ctx.translate(-32, 0);
    ctx.rotate(-0.35 + Math.sin(time * 4) * 0.08);
    ctx.fillStyle = '#78350F';
    ctx.strokeStyle = '#451A03';
    ctx.lineWidth = 2;
    roundRectPath(ctx, -3, -24, 6, 36, 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0F172A';
    roundRectPath(ctx, -14, -34, 28, 16, 4);
    ctx.fill(); ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  // 敌怪4：喷火恶龙奶蛙（暖黄胖身 + 红龙角 + 煽动龙翼 + 喷火火焰）
  function drawDragonNaiwa(ctx, x, y, s, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.translate(0, Math.sin(time * 3.4) * 2.5);
    ctx.scale(s, s);

    // 恶龙双翼（动态扇动）
    const flap = Math.sin(time * 6.5) * 0.14;
    [-1, 1].forEach(dir => {
      ctx.save();
      ctx.scale(dir, 1);
      ctx.translate(20, -10);
      ctx.rotate(-0.2 + flap);
      ctx.fillStyle = '#EF4444';
      ctx.strokeStyle = '#7F1D1D';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(44, -30);
      ctx.quadraticCurveTo(38, -6, 34, 10);
      ctx.quadraticCurveTo(22, 4, 14, 14);
      ctx.quadraticCurveTo(8, 6, 0, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    // 恶龙红尾
    ctx.fillStyle = '#DC2626';
    ctx.strokeStyle = '#7F1D1D';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(22, 22);
    ctx.quadraticCurveTo(44, 24, 52, 4);
    ctx.lineTo(44, 2);
    ctx.quadraticCurveTo(36, 16, 22, 14);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 深红双龙角
    ctx.fillStyle = '#B91C1C';
    ctx.strokeStyle = '#5C1111';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-14, -30); ctx.lineTo(-24, -48); ctx.lineTo(-5, -34); ctx.closePath();
    ctx.moveTo(14, -30); ctx.lineTo(24, -48); ctx.lineTo(5, -34); ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 正版暖黄奶蛙本体（大号）
    ctx.save();
    drawBaseNaiwa(ctx, 0, 0, 1, { openMouth: true, lookX: -1.5 });
    ctx.restore();

    // 喷出的动态火焰（朝左喷射）
    const fPulse = 1 + Math.sin(time * 16) * 0.14;
    ctx.save();
    ctx.translate(-8, -2);
    ctx.scale(fPulse, fPulse);
    const fg = ctx.createLinearGradient(0, 0, -58, 16);
    fg.addColorStop(0, '#FEF08A');
    fg.addColorStop(0.5, '#FB923C');
    fg.addColorStop(1, '#EF4444');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-24, -10, -48, 4, -62, 16);
    ctx.bezierCurveTo(-44, 24, -22, 14, -2, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.moveTo(-2, 1);
    ctx.bezierCurveTo(-18, -3, -32, 6, -42, 13);
    ctx.bezierCurveTo(-28, 14, -14, 7, -2, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  // 塔顶：皇冠宝箱奶蛙
  function drawCrownChestNaiwa(ctx, x, y, s, time, rescued) {
    ctx.save();
    ctx.translate(x, y);
    const hop = rescued ? Math.abs(Math.sin(time * 10)) * -12 : Math.sin(time * 3.8) * 2;
    ctx.translate(0, hop);

    drawBaseNaiwa(ctx, 8, 2, s * 0.86, { happyEyes: true });

    ctx.scale(s, s);
    // 黄金皇冠
    ctx.save();
    ctx.translate(8, -30);
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#854D0E';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.lineTo(-17, -13);
    ctx.lineTo(-7, -4);
    ctx.lineTo(0, -16);
    ctx.lineTo(7, -4);
    ctx.lineTo(17, -13);
    ctx.lineTo(14, 4);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // 红宝石
    ctx.fillStyle = '#EF4444';
    ctx.beginPath(); ctx.arc(0, -3, 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 怀里的黄金宝箱
    ctx.save();
    ctx.translate(-16, 12);
    ctx.fillStyle = '#B45309';
    ctx.strokeStyle = '#451A03';
    ctx.lineWidth = 2.2;
    roundRectPath(ctx, -16, -6, 32, 22, 4);
    ctx.fill(); ctx.stroke();
    // 敞开的宝箱盖
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.ellipse(0, -8, 16, 6, 0, Math.PI, 0);
    ctx.fill(); ctx.stroke();
    // 闪耀金币堆
    ctx.fillStyle = '#FDE047';
    [-8, 0, 8, -4, 5].forEach((cx, i) => {
      ctx.beginPath();
      ctx.arc(cx, -5 - (i % 2) * 3, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });
    // 彩宝石
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath(); ctx.arc(-2, -9, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath(); ctx.arc(6, -8, 2.8, 0, Math.PI * 2); ctx.fill();
    // 金锁扣
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-4, -2, 8, 7);
    ctx.restore();

    ctx.restore();
  }

  // 金色武器/盾牌道具绘制
  function drawGoldBuff(ctx, x, y, s, item, time) {
    ctx.save();
    ctx.translate(x, y);
    const floatY = Math.sin(time * 4.5 + x) * 4;
    ctx.translate(0, floatY);
    ctx.scale(s, s);

    // 柔光背景
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 38);
    glow.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
    glow.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.fill();

    if (item.itemType === 'shield') {
      // 黄金圣盾
      const sg = ctx.createLinearGradient(-20, -24, 20, 24);
      sg.addColorStop(0, '#FEF9C3');
      sg.addColorStop(0.5, '#FACC15');
      sg.addColorStop(1, '#CA8A04');
      ctx.fillStyle = sg;
      ctx.strokeStyle = '#713F12';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(22, -16);
      ctx.lineTo(19, 6);
      ctx.quadraticCurveTo(14, 22, 0, 28);
      ctx.quadraticCurveTo(-14, 22, -19, 6);
      ctx.lineTo(-22, -16);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // 十字徽纹
      ctx.fillStyle = '#FFFBEB';
      ctx.fillRect(-3.5, -14, 7, 26);
      ctx.fillRect(-12, -5, 24, 7);
    } else {
      // 黄金圣剑
      ctx.save();
      ctx.rotate(-0.42);
      const swg = ctx.createLinearGradient(-8, -32, 8, 12);
      swg.addColorStop(0, '#FFFFFF');
      swg.addColorStop(0.4, '#FDE047');
      swg.addColorStop(1, '#D97706');
      ctx.fillStyle = swg;
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -34);
      ctx.lineTo(9, -6);
      ctx.lineTo(6, 8);
      ctx.lineTo(-6, 8);
      ctx.lineTo(-9, -6);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // 剑格与柄
      ctx.fillStyle = '#F59E0B';
      roundRectPath(ctx, -14, 5, 28, 7, 3);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#92400E';
      roundRectPath(ctx, -4, 12, 8, 13, 2);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // 紫色陷阱绘制（-N 紫毒尖刺 / ÷2 虚弱魔阵）
  function drawPurpleTrap(ctx, x, y, s, item, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);

    // 紫雾光晕
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 38);
    glow.addColorStop(0, 'rgba(192, 132, 252, 0.55)');
    glow.addColorStop(1, 'rgba(126, 34, 206, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.fill();

    if (item.op === '/') {
      // 旋转虚弱魔法阵
      ctx.save();
      ctx.rotate(time * 1.4);
      ctx.strokeStyle = '#C084FC';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 23, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#7E22CE';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const r = i % 2 === 0 ? 14 : 6;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      // 紫毒尖刺陷阱
      ctx.fillStyle = '#9333EA';
      ctx.strokeStyle = '#3B0764';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-24, 20);
      ctx.lineTo(-16, -12);
      ctx.lineTo(-8, 12);
      ctx.lineTo(0, -24);
      ctx.lineTo(8, 12);
      ctx.lineTo(16, -12);
      ctx.lineTo(24, 20);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // 毒液泡泡
      ctx.fillStyle = '#E9D5FF';
      const by = -18 - ((time * 18) % 14);
      ctx.beginPath(); ctx.arc(-8, by, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(9, by + 6, 2.5, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();
  }

  // 战力 / 算术徽章绘制
  function drawValueBadge(ctx, x, y, text, style, scale) {
    ctx.save();
    ctx.translate(x, y);
    const sc = scale || 1;
    ctx.scale(sc, sc);
    ctx.font = '900 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = Math.max(46, ctx.measureText(text).width + 22);
    const th = 32;

    if (style === 'blue') {
      ctx.fillStyle = '#2563EB';
      ctx.strokeStyle = '#EFF6FF';
    } else if (style === 'red') {
      ctx.fillStyle = '#DC2626';
      ctx.strokeStyle = '#FEF2F2';
    } else if (style === 'gold') {
      ctx.fillStyle = '#EAB308';
      ctx.strokeStyle = '#FEFCE8';
    } else {
      ctx.fillStyle = '#7E22CE';
      ctx.strokeStyle = '#F3E8FF';
    }
    ctx.lineWidth = 3;
    roundRectPath(ctx, -tw / 2, -th / 2, tw, th, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = style === 'gold' ? '#422006' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }

  // =========================================================
  // 游戏主控制器
  // =========================================================
  class TowerMathGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundFX();

      this.dom = {
        hudLevel: document.getElementById('hudLevel'),
        hudPower: document.getElementById('hudPower'),
        hudScore: document.getElementById('hudScore'),
        hudEnemies: document.getElementById('hudEnemies'),
        tipBar: document.getElementById('tipBar'),
        startModal: document.getElementById('startModal'),
        resultModal: document.getElementById('resultModal'),
        resBadge: document.getElementById('resBadge'),
        resTitle: document.getElementById('resTitle'),
        resSub: document.getElementById('resSub'),
        resScore: document.getElementById('resScore'),
        resCleared: document.getElementById('resCleared'),
        resMaxPower: document.getElementById('resMaxPower'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnStart: document.getElementById('btnStart'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        btnMute: document.getElementById('btnMute'),
        btnRetryLv: document.getElementById('btnRetryLv'),
        btnNext: document.getElementById('btnNext'),
        btnReplayAll: document.getElementById('btnReplayAll'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      // 视口变换参数
      this.view = { scale: 1, offX: 0, offY: 0, dpr: 1, w: 1280, h: 720 };

      // 进度与分数（支持重试本关回滚防刷分）
      this.levelIdx = 0;
      this.clearedLevels = 0;
      this.totalScore = 0;
      this.levelStartTotalScore = 0;
      this.levelScore = 0;
      this.maxPower = 18;
      this.levelStartMaxPower = 18;
      this.retriedInRun = false;
      this.retriedThisLevel = false;
      this.lastSubmittedScore = -1;

      // 当前关卡运行时状态
      this.state = 'title'; // title | playing | acting | won | lost
      this.heroPower = 18;
      this.heroBasePos = { x: 224, y: 534 };
      this.heroPos = { x: 224, y: 534 };
      this.heroPulse = 0;
      this.heroDizzy = false;
      this.heroSwing = 0;

      this.towers = [];
      this.slots = []; // 扁平化可交互槽位列表
      this.princessSlot = null;
      this.princessRescued = false;

      // 动画与特效
      this.time = 0;
      this.shakeTime = 0;
      this.shakeMag = 0;
      this.hitstop = 0;
      this.action = null; // 当前冲锋/战斗动画状态
      this.slashes = [];
      this.flyingUnits = [];
      this.particles = [];
      this.popups = [];

      // 指针与拖拽状态
      this.pointer = {
        down: false,
        dragging: false,
        startX: 0,
        startY: 0,
        curX: 0,
        curY: 0,
        hoverSlot: null
      };

      this.bindEvents();
      this.resize();
      this.loadLevel(0, true);
      this.state = 'title';

      this.lastTs = performance.now();
      requestAnimationFrame(ts => this.loop(ts));
    }

    bindEvents() {
      window.addEventListener('resize', () => this.resize());

      const openBoard = () => {
        if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
          window.PlayroomStore.openModal(GAME_ID);
        }
      };

      this.dom.btnStart.addEventListener('click', () => {
        this.sfx.unlock();
        this.sfx.select();
        this.dom.startModal.classList.add('hidden');
        this.restartAll();
      });
      this.dom.btnStartBoard.addEventListener('click', openBoard);
      this.dom.btnLeaderboard.addEventListener('click', openBoard);
      this.dom.btnOverBoard.addEventListener('click', openBoard);

      this.dom.btnMute.addEventListener('click', () => {
        const muted = this.sfx.toggleMute();
        this.dom.btnMute.textContent = muted ? '🔇' : '🔊';
      });

      this.dom.btnRetryLv.addEventListener('click', () => {
        if (this.state === 'title') return;
        this.sfx.unlock();
        this.sfx.select();
        this.retryCurrentLevel();
      });

      this.dom.btnNext.addEventListener('click', () => {
        this.sfx.unlock();
        this.sfx.select();
        this.dom.resultModal.classList.add('hidden');
        if (this.state === 'lost') {
          this.retryCurrentLevel();
        } else if (this.levelIdx + 1 >= LEVELS.length) {
          this.restartAll();
        } else {
          this.loadLevel(this.levelIdx + 1, false);
        }
      });

      this.dom.btnReplayAll.addEventListener('click', () => {
        this.sfx.unlock();
        this.sfx.select();
        this.dom.resultModal.classList.add('hidden');
        this.restartAll();
      });

      // 统一 Pointer Events（完美支持手机触摸点击/拖拽 + PC鼠标点击/拖拽）
      this.canvas.addEventListener('pointerdown', e => this.onPointerDown(e));
      window.addEventListener('pointermove', e => this.onPointerMove(e));
      window.addEventListener('pointerup', e => this.onPointerUp(e));
      window.addEventListener('pointercancel', () => this.cancelDrag());
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      const scale = Math.min(w / LOGICAL_W, h / LOGICAL_H);
      this.view = {
        scale,
        offX: (w - LOGICAL_W * scale) * 0.5,
        offY: (h - LOGICAL_H * scale) * 0.5,
        dpr,
        w,
        h
      };
    }

    screenToLogical(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: (clientX - rect.left - this.view.offX) / this.view.scale,
        y: (clientY - rect.top - this.view.offY) / this.view.scale
      };
    }

    restartAll() {
      this.clearedLevels = 0;
      this.totalScore = 0;
      this.levelStartTotalScore = 0;
      this.levelScore = 0;
      this.maxPower = LEVELS[0].startPower;
      this.levelStartMaxPower = LEVELS[0].startPower;
      this.retriedInRun = false;
      this.lastSubmittedScore = -1;
      this.loadLevel(0, false);
    }

    retryCurrentLevel() {
      // 关键防刷分机制：回滚本关分数与本关巅峰战力
      this.totalScore = this.levelStartTotalScore;
      this.maxPower = this.levelStartMaxPower;
      this.levelScore = 0;
      this.retriedInRun = true;
      this.retriedThisLevel = true;
      this.dom.resultModal.classList.add('hidden');
      this.loadLevel(this.levelIdx, true);
    }

    loadLevel(idx, isRetry) {
      this.levelIdx = idx;
      const cfg = LEVELS[idx];
      if (!isRetry) {
        this.levelStartTotalScore = this.totalScore;
        this.levelStartMaxPower = Math.max(this.maxPower, cfg.startPower);
        this.retriedThisLevel = false;
      }
      this.levelScore = 0;
      this.heroPower = cfg.startPower;
      this.maxPower = Math.max(this.maxPower, this.heroPower);
      this.heroBasePos = { x: 224, y: 534 };
      this.heroPos = { x: this.heroBasePos.x, y: this.heroBasePos.y };
      this.heroDizzy = false;
      this.heroSwing = 0;
      this.princessRescued = false;
      this.action = null;
      this.slashes = [];
      this.flyingUnits = [];
      this.particles = [];
      this.popups = [];
      this.pointer.down = false;
      this.pointer.dragging = false;
      this.pointer.hoverSlot = null;

      // 构建敌塔与房间布局
      this.buildTowers(cfg);
      this.state = 'playing';
      this.updateHUD();
      this.dom.tipBar.textContent = `第 ${idx + 1} 关 · ${cfg.name}：${cfg.hint}`;
    }

    buildTowers(cfg) {
      this.towers = [];
      this.slots = [];
      this.princessSlot = null;

      const towerCount = cfg.towers.length;
      const groundY = 626;
      const towerLayouts = towerCount === 1
        ? [{ cx: 880, w: 430 }]
        : [{ cx: 646, w: 318 }, { cx: 1020, w: 330 }];

      cfg.towers.forEach((tCfg, tIdx) => {
        const lay = towerLayouts[tIdx];
        const floorCount = tCfg.floors.length;
        const maxH = 510;
        const floorH = Math.min(138, Math.floor(maxH / floorCount));
        const towerH = floorH * floorCount + 16;
        const topY = groundY - towerH;

        const towerObj = {
          idx: tIdx,
          cx: lay.cx,
          x: lay.cx - lay.w / 2,
          y: topY,
          w: lay.w,
          h: towerH,
          floorH,
          floorCount,
          floors: []
        };

        tCfg.floors.forEach((fCfg, fIdx) => {
          // fIdx = 0 在最底层
          const fy = groundY - 8 - (fIdx + 1) * floorH;
          const roomX = towerObj.x + 18;
          const roomW = towerObj.w - 36;
          const floorObj = { idx: fIdx, x: roomX, y: fy, w: roomW, h: floorH, slots: [] };

          const count = fCfg.items.length;
          fCfg.items.forEach((itemCfg, sIdx) => {
            const slotW = count === 1 ? roomW : roomW / 2;
            const sx = roomX + sIdx * slotW;
            const cx = sx + slotW / 2;
            const cy = fy + floorH * 0.57;
            const slot = {
              id: `t${tIdx}_f${fIdx}_s${sIdx}`,
              towerIdx: tIdx,
              floorIdx: fIdx,
              slotIdx: sIdx,
              x: sx + 4,
              y: fy + 4,
              w: slotW - 8,
              h: floorH - 8,
              cx,
              cy,
              kind: itemCfg.kind,
              enemyType: itemCfg.enemyType || null,
              itemType: itemCfg.itemType || null,
              op: itemCfg.op || null,
              val: itemCfg.val || 0,
              blocksNext: !!itemCfg.blocksNext,
              cleared: false
            };
            floorObj.slots.push(slot);
            if (slot.kind === 'princess') {
              this.princessSlot = slot;
            } else {
              this.slots.push(slot);
            }
          });

          towerObj.floors.push(floorObj);
        });

        this.towers.push(towerObj);
      });
    }

    isSlotLocked(slot) {
      if (slot.cleared || slot.kind === 'princess') return true;
      const floor = this.towers[slot.towerIdx].floors[slot.floorIdx];
      if (slot.slotIdx > 0) {
        const prev = floor.slots[slot.slotIdx - 1];
        if (prev && prev.blocksNext && !prev.cleared) return true;
      }
      return false;
    }

    getRemainingEnemies() {
      let n = 0;
      for (const s of this.slots) {
        if (s.kind === 'enemy' && !s.cleared) n++;
      }
      return n;
    }

    updateHUD() {
      this.dom.hudLevel.textContent = `${this.levelIdx + 1} / ${LEVELS.length}`;
      this.dom.hudPower.textContent = this.heroPower.toLocaleString();
      this.dom.hudScore.textContent = (this.totalScore + this.levelScore).toLocaleString();
      this.dom.hudEnemies.textContent = String(this.getRemainingEnemies());
    }

    findSlotAt(lx, ly) {
      for (const s of this.slots) {
        if (s.cleared) continue;
        if (lx >= s.x && lx <= s.x + s.w && ly >= s.y && ly <= s.y + s.h) {
          return s;
        }
      }
      return null;
    }

    onPointerDown(e) {
      if (this.state !== 'playing') return;
      this.sfx.unlock();
      const pt = this.screenToLogical(e.clientX, e.clientY);
      this.pointer.down = true;
      this.pointer.dragging = false;
      this.pointer.startX = pt.x;
      this.pointer.startY = pt.y;
      this.pointer.curX = pt.x;
      this.pointer.curY = pt.y;

      // 判断是否从主角附近起拖
      const distHero = Math.hypot(pt.x - this.heroPos.x, pt.y - this.heroPos.y);
      if (distHero < 120) {
        this.pointer.dragging = true;
        this.sfx.select();
      }
      this.pointer.hoverSlot = this.findSlotAt(pt.x, pt.y);
    }

    onPointerMove(e) {
      const pt = this.screenToLogical(e.clientX, e.clientY);
      this.pointer.curX = pt.x;
      this.pointer.curY = pt.y;
      if (this.state !== 'playing') {
        this.pointer.hoverSlot = null;
        return;
      }
      if (this.pointer.down && !this.pointer.dragging) {
        if (Math.hypot(pt.x - this.pointer.startX, pt.y - this.pointer.startY) > 14) {
          this.pointer.dragging = true;
        }
      }
      this.pointer.hoverSlot = this.findSlotAt(pt.x, pt.y);
    }

    onPointerUp(e) {
      if (!this.pointer.down) return;
      const pt = this.screenToLogical(e.clientX, e.clientY);
      const target = this.findSlotAt(pt.x, pt.y);
      this.pointer.down = false;
      this.pointer.dragging = false;
      this.pointer.hoverSlot = null;

      if (this.state !== 'playing' || !target) return;
      if (this.isSlotLocked(target)) {
        this.sfx.trapPurple();
        this.spawnPopup(target.cx, target.cy - 24, '先破除左侧陷阱！', '#E9D5FF');
        this.shakeTime = 0.16;
        this.shakeMag = 6;
        return;
      }
      this.launchAttack(target);
    }

    cancelDrag() {
      this.pointer.down = false;
      this.pointer.dragging = false;
      this.pointer.hoverSlot = null;
    }

    launchAttack(slot) {
      this.state = 'acting';
      this.sfx.dash();
      this.action = {
        phase: 'dash',
        slot,
        t: 0,
        dur: 0.24,
        fromX: this.heroPos.x,
        fromY: this.heroPos.y,
        toX: slot.cx - 26,
        toY: slot.cy
      };
    }

    resolveSlot(slot) {
      if (slot.kind === 'enemy') {
        if (this.heroPower > slot.val) {
          // 爽快一刀劈飞并吸收战力！
          this.sfx.slashWin();
          this.hitstop = 0.055;
          this.shakeTime = 0.28;
          this.shakeMag = slot.enemyType === 'dragon' ? 16 : 10;
          this.heroSwing = 1.65;

          const gainPower = slot.val;
          this.heroPower += gainPower;
          this.maxPower = Math.max(this.maxPower, this.heroPower);
          this.heroPulse = 1;

          const killPts = 180 + this.levelIdx * 35 + (slot.enemyType === 'dragon' ? 120 : 0);
          this.levelScore += killPts;

          slot.cleared = true;
          this.slashes.push({ x: slot.cx, y: slot.cy, life: 0.26, maxLife: 0.26 });
          this.flyingUnits.push({
            enemyType: slot.enemyType,
            x: slot.cx,
            y: slot.cy,
            vx: 540 + Math.random() * 180,
            vy: -360 - Math.random() * 140,
            rot: 0,
            vrot: 11,
            life: 1.1
          });
          this.spawnBurst(slot.cx, slot.cy, ['#FFD43B', '#FFFFFF', '#FF6B6B', '#38BDF8'], 22);
          this.spawnPopup(slot.cx, slot.cy - 28, `+${gainPower} 战力!`, '#60A5FA');
          this.spawnPopup(slot.cx, slot.cy - 60, `+${killPts} 分`, '#FDE047');

          this.updateHUD();

          // 检查是否清完所有敌怪
          if (this.getRemainingEnemies() === 0) {
            this.triggerLevelVictory();
          } else {
            this.checkDeadlockHint();
            this.action = {
              phase: 'return',
              t: 0,
              dur: 0.22,
              fromX: this.heroPos.x,
              fromY: this.heroPos.y,
              toX: this.heroBasePos.x,
              toY: this.heroBasePos.y
            };
          }
        } else {
          // 战力不足，被反杀失败！
          this.sfx.defeat();
          this.shakeTime = 0.42;
          this.shakeMag = 16;
          this.heroDizzy = true;
          this.spawnBurst(this.heroPos.x, this.heroPos.y, ['#EF4444', '#FDE047', '#FFFFFF'], 24);
          this.spawnPopup(slot.cx, slot.cy - 34, `战力不足 (${this.heroPower} ≤ ${slot.val})!`, '#FCA5A5');
          this.action = {
            phase: 'defeatBounce',
            t: 0,
            dur: 0.72,
            fromX: this.heroPos.x,
            fromY: this.heroPos.y,
            toX: this.heroBasePos.x - 40,
            toY: this.heroBasePos.y + 18
          };
        }
      } else if (slot.kind === 'buff') {
        this.sfx.buffGold();
        const prev = this.heroPower;
        if (slot.op === '+') this.heroPower += slot.val;
        else if (slot.op === 'x') this.heroPower *= slot.val;
        this.maxPower = Math.max(this.maxPower, this.heroPower);
        this.heroPulse = 1.25;
        slot.cleared = true;
        this.spawnBurst(slot.cx, slot.cy, ['#FEF08A', '#FACC15', '#FFFFFF'], 20);
        const label = slot.op === 'x' ? `×${slot.val} 战力暴涨!` : `+${slot.val} 战力!`;
        this.spawnPopup(slot.cx, slot.cy - 28, label, '#FDE047');
        if (this.heroPower > prev) {
          this.spawnPopup(slot.cx, slot.cy - 58, `${prev} → ${this.heroPower}`, '#93C5FD');
        }
        this.updateHUD();
        this.checkDeadlockHint();
        this.action = {
          phase: 'return',
          t: 0,
          dur: 0.22,
          fromX: this.heroPos.x,
          fromY: this.heroPos.y,
          toX: this.heroBasePos.x,
          toY: this.heroBasePos.y
        };
      } else if (slot.kind === 'trap') {
        this.sfx.trapPurple();
        this.shakeTime = 0.24;
        this.shakeMag = 9;
        const prev = this.heroPower;
        if (slot.op === '-') this.heroPower = Math.max(1, this.heroPower - slot.val);
        else if (slot.op === '/') this.heroPower = Math.max(1, Math.floor(this.heroPower / slot.val));
        slot.cleared = true;
        this.spawnBurst(slot.cx, slot.cy, ['#C084FC', '#9333EA', '#F3E8FF'], 18);
        this.spawnPopup(slot.cx, slot.cy - 28, `${slot.op === '/' ? '÷' : '-'}${slot.val} (${prev}→${this.heroPower})`, '#E9D5FF');
        this.updateHUD();
        this.checkDeadlockHint();
        this.action = {
          phase: 'return',
          t: 0,
          dur: 0.24,
          fromX: this.heroPos.x,
          fromY: this.heroPos.y,
          toX: this.heroBasePos.x,
          toY: this.heroBasePos.y
        };
      }
    }

    checkDeadlockHint() {
      let minEnemy = Infinity;
      let hasUsefulBuff = false;
      for (const s of this.slots) {
        if (s.cleared) continue;
        if (s.kind === 'enemy') {
          if (s.val < minEnemy) minEnemy = s.val;
        } else if (s.kind === 'buff') {
          hasUsefulBuff = true;
        }
      }
      if (minEnemy < Infinity && !hasUsefulBuff && this.heroPower <= minEnemy) {
        this.spawnPopup(this.heroBasePos.x, this.heroBasePos.y - 86, '战力不足，建议点「重试本关」重算顺序！', '#FCA5A5');
        if (this.dom.tipBar) {
          this.dom.tipBar.textContent = '⚠️ 当前战力已无法击败剩余怪物，请点击右上角「↻ 重试本关」重新规划算术顺序！';
        }
      }
    }

    triggerLevelVictory() {
      this.sfx.victory();
      this.princessRescued = true;
      const cfg = LEVELS[this.levelIdx];

      // 结算本关奖励分（精准对齐 1500~3000 新手 / 8000~14000 正常 / 20000~32000 全通高手）
      const clearBonus = 600 + (this.levelIdx + 1) * 140;
      const ratio = Math.max(0.5, this.heroPower / Math.max(1, cfg.parPower));
      const strategyBonus = Math.min(480, Math.round(ratio * 240));
      const flawlessBonus = this.retriedThisLevel ? 0 : 160;
      const fullClearBonus = (this.levelIdx + 1 >= LEVELS.length && !this.retriedInRun) ? 1600 : (this.levelIdx + 1 >= LEVELS.length ? 800 : 0);

      this.levelScore += clearBonus + strategyBonus + flawlessBonus + fullClearBonus;
      this.totalScore += this.levelScore;
      this.levelScore = 0;
      this.clearedLevels = Math.max(this.clearedLevels, this.levelIdx + 1);
      this.updateHUD();

      const pSlot = this.princessSlot;
      if (pSlot) {
        this.spawnBurst(pSlot.cx, pSlot.cy, ['#FFD43B', '#F43F5E', '#38BDF8', '#4ADE80', '#FFFFFF'], 36);
        this.action = {
          phase: 'rescue',
          t: 0,
          dur: 0.95,
          fromX: this.heroPos.x,
          fromY: this.heroPos.y,
          toX: pSlot.cx - 38,
          toY: pSlot.cy + 4
        };
      } else {
        this.showResult(true);
      }
    }

    showResult(won) {
      this.state = won ? 'won' : 'lost';
      const isAllCleared = won && this.levelIdx + 1 >= LEVELS.length;
      const finalScore = this.totalScore + (won ? 0 : this.levelScore);

      if (isAllCleared) {
        this.dom.resBadge.textContent = '👑 全 10 关大满贯通关！';
        this.dom.resTitle.textContent = '传说骑士奶蛙 · 制霸恶龙塔';
        this.dom.resSub.textContent = '所有皇冠宝箱奶蛙均已获救，你的算术战力登峰造极！';
        this.dom.btnNext.textContent = '↻ 再刷一轮冲榜';
      } else if (won) {
        this.dom.resBadge.textContent = `第 ${this.levelIdx + 1} 关通过！`;
        this.dom.resTitle.textContent = `🎉 救出皇冠宝箱奶蛙`;
        this.dom.resSub.textContent = `本关最终战力 ${this.heroPower.toLocaleString()}，准备迎接下一座高塔！`;
        this.dom.btnNext.textContent = '▶ 下一关';
      } else {
        this.dom.resBadge.textContent = '战力不足被反杀！';
        this.dom.resTitle.textContent = `第 ${this.levelIdx + 1} 关惜败`;
        this.dom.resSub.textContent = '调整击杀与武器顺序再试一次（重试本关将回滚本关分数）';
        this.dom.btnNext.textContent = '↻ 重试本关';
      }

      this.dom.resScore.textContent = finalScore.toLocaleString();
      this.dom.resCleared.textContent = `${this.clearedLevels} / ${LEVELS.length}`;
      this.dom.resMaxPower.textContent = this.maxPower.toLocaleString();
      this.dom.naigaiBanner.classList.add('hidden');

      // 终局（全通或失败且有分）调用 PlayroomStore.recordScore 并展示奶盖币横幅
      const store = window.PlayroomStore;
      const submitFn = store && (typeof store.submitScore === 'function' ? store.submitScore : (typeof store.recordScore === 'function' ? store.recordScore : null));
      if (
        finalScore > 0 &&
        (!won || isAllCleared) &&
        finalScore !== this.lastSubmittedScore &&
        submitFn
      ) {
        try {
          this.lastSubmittedScore = finalScore;
          const res = submitFn.call(store, GAME_ID, finalScore, {
            cleared: this.clearedLevels,
            maxPower: this.maxPower
          });
          const earned = res && res.coins && res.coins.earned ? res.coins.earned : 0;
          if (earned > 0) {
            this.dom.naigaiBanner.textContent = `🪙 本局战绩获得 +${earned} 奶盖币`;
            this.dom.naigaiBanner.classList.remove('hidden');
          }
        } catch (_) {}
      }

      this.dom.resultModal.classList.remove('hidden');
    }

    spawnBurst(x, y, colors, count) {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const spd = 110 + Math.random() * 260;
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 90,
          r: 3.5 + Math.random() * 5,
          color: colors[i % colors.length],
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8
        });
      }
    }

    spawnPopup(x, y, text, color) {
      this.popups.push({ x, y, text, color: color || '#FFFFFF', life: 1.05, maxLife: 1.05 });
    }

    update(dt) {
      this.time += dt;
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.heroPulse > 0) this.heroPulse = Math.max(0, this.heroPulse - dt * 3.2);
      if (this.heroSwing > 0) this.heroSwing = Math.max(0, this.heroSwing - dt * 6.5);

      if (this.hitstop > 0) {
        this.hitstop = Math.max(0, this.hitstop - dt);
        return;
      }

      // 粒子
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 640 * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      // 斩击特效
      for (let i = this.slashes.length - 1; i >= 0; i--) {
        this.slashes[i].life -= dt;
        if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
      }

      // 被劈飞的怪物
      for (let i = this.flyingUnits.length - 1; i >= 0; i--) {
        const u = this.flyingUnits[i];
        u.x += u.vx * dt;
        u.y += u.vy * dt;
        u.vy += 920 * dt;
        u.rot += u.vrot * dt;
        u.life -= dt;
        if (u.life <= 0) this.flyingUnits.splice(i, 1);
      }

      // 飘字
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pp = this.popups[i];
        pp.y -= 48 * dt;
        pp.life -= dt;
        if (pp.life <= 0) this.popups.splice(i, 1);
      }

      // 主角动作状态机
      if (this.action) {
        const a = this.action;
        a.t += dt;
        const p = Math.min(1, a.t / a.dur);
        const ease = 1 - Math.pow(1 - p, 3);

        if (a.phase === 'dash') {
          this.heroPos.x = a.fromX + (a.toX - a.fromX) * ease;
          this.heroPos.y = a.fromY + (a.toY - a.fromY) * ease - Math.sin(p * Math.PI) * 85;
          if (p >= 1) {
            this.resolveSlot(a.slot);
          }
        } else if (a.phase === 'return') {
          this.heroPos.x = a.fromX + (a.toX - a.fromX) * ease;
          this.heroPos.y = a.fromY + (a.toY - a.fromY) * ease - Math.sin(p * Math.PI) * 55;
          if (p >= 1) {
            this.heroPos.x = this.heroBasePos.x;
            this.heroPos.y = this.heroBasePos.y;
            this.action = null;
            this.state = 'playing';
          }
        } else if (a.phase === 'defeatBounce') {
          this.heroPos.x = a.fromX + (a.toX - a.fromX) * ease;
          this.heroPos.y = a.fromY + (a.toY - a.fromY) * ease - Math.sin(p * Math.PI) * 110;
          if (p >= 1) {
            this.action = null;
            this.showResult(false);
          }
        } else if (a.phase === 'rescue') {
          const moveP = Math.min(1, p / 0.42);
          const me = 1 - Math.pow(1 - moveP, 3);
          this.heroPos.x = a.fromX + (a.toX - a.fromX) * me;
          this.heroPos.y = a.fromY + (a.toY - a.fromY) * me - Math.sin(moveP * Math.PI) * 70;
          if (p >= 1) {
            this.action = null;
            this.showResult(true);
          }
        }
      }
    }

    // =========================================================
    // 场景渲染（蓝天草地、小溪木桥、蓝石城堡、多层红砖敌塔）
    // =========================================================
    drawBackground(ctx) {
      // 全屏延伸天空
      const sky = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      sky.addColorStop(0, '#44A8F5');
      sky.addColorStop(0.62, '#A7E1FF');
      sky.addColorStop(1, '#DCF5FF');
      ctx.fillStyle = sky;
      ctx.fillRect(-400, -200, LOGICAL_W + 800, LOGICAL_H + 400);

      // 飘动白云
      const cOff = (this.time * 10) % 1500;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      [
        { x: (160 + cOff * 0.4) % 1480 - 120, y: 120, s: 1.15 },
        { x: (560 + cOff * 0.28) % 1480 - 120, y: 185, s: 0.78 },
        { x: (1020 + cOff * 0.35) % 1480 - 120, y: 110, s: 0.95 }
      ].forEach(c => {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.s, c.s);
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.arc(34, -14, 42, 0, Math.PI * 2);
        ctx.arc(76, -4, 32, 0, Math.PI * 2);
        ctx.arc(104, 8, 22, 0, Math.PI * 2);
        ctx.arc(-28, 10, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 远景丘陵
      ctx.fillStyle = '#9ED96C';
      ctx.beginPath();
      ctx.moveTo(-400, 560);
      ctx.quadraticCurveTo(220, 465, 580, 545);
      ctx.quadraticCurveTo(960, 480, 1680, 555);
      ctx.lineTo(1680, 920);
      ctx.lineTo(-400, 920);
      ctx.closePath();
      ctx.fill();

      // 前景草地
      const grass = ctx.createLinearGradient(0, 545, 0, LOGICAL_H);
      grass.addColorStop(0, '#85D14B');
      grass.addColorStop(1, '#4C9A2A');
      ctx.fillStyle = grass;
      ctx.beginPath();
      ctx.moveTo(-400, 580);
      ctx.quadraticCurveTo(320, 548, 660, 582);
      ctx.quadraticCurveTo(1000, 554, 1680, 580);
      ctx.lineTo(1680, 920);
      ctx.lineTo(-400, 920);
      ctx.closePath();
      ctx.fill();

      // 蜿蜒小溪
      ctx.fillStyle = '#67C7F5';
      ctx.strokeStyle = '#2F85B8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(410, 740);
      ctx.quadraticCurveTo(445, 650, 495, 566);
      ctx.lineTo(540, 566);
      ctx.quadraticCurveTo(510, 655, 488, 740);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 土路与木桥
      ctx.save();
      ctx.translate(476, 652);
      ctx.fillStyle = '#B77944';
      ctx.strokeStyle = '#5C3409';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-70, 6);
      ctx.quadraticCurveTo(0, -18, 70, 6);
      ctx.lineTo(64, 28);
      ctx.quadraticCurveTo(0, 4, -64, 28);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#6B3E16';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-58, -4); ctx.quadraticCurveTo(0, -26, 58, -4);
      ctx.stroke();
      ctx.restore();
    }

    drawBlueCastle(ctx) {
      const cx = 224;
      const baseY = 626;
      ctx.save();
      ctx.translate(cx, baseY);

      // 城堡主石墙
      const stone = ctx.createLinearGradient(0, -280, 0, 0);
      stone.addColorStop(0, '#BDD0E2');
      stone.addColorStop(1, '#7D96B2');
      ctx.fillStyle = stone;
      ctx.strokeStyle = '#3A4E64';
      ctx.lineWidth = 4;
      roundRectPath(ctx, -162, -260, 324, 260, 8);
      ctx.fill(); ctx.stroke();

      // 城墙砖缝装饰
      ctx.strokeStyle = 'rgba(58, 78, 100, 0.25)';
      ctx.lineWidth = 2;
      for (let y = -220; y < -20; y += 36) {
        ctx.beginPath(); ctx.moveTo(-158, y); ctx.lineTo(158, y); ctx.stroke();
      }

      // 顶部城垛
      const merlons = [-170, -106, -42, 42, 106];
      merlons.forEach(mx => {
        ctx.fillStyle = '#C4D6E7';
        ctx.strokeStyle = '#3A4E64';
        ctx.lineWidth = 3.5;
        roundRectPath(ctx, mx, -296, 48, 38, 4);
        ctx.fill(); ctx.stroke();
      });

      // 左右蓝燕尾旗
      [-122, 102].forEach(fx => {
        ctx.fillStyle = '#2563EB';
        ctx.strokeStyle = '#1E3A8A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(fx, -230);
        ctx.lineTo(fx + 22, -230);
        ctx.lineTo(fx + 22, -162);
        ctx.lineTo(fx + 11, -176);
        ctx.lineTo(fx, -162);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      });

      // 拱形大门洞
      ctx.fillStyle = '#334659';
      ctx.strokeStyle = '#243444';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-92, 0);
      ctx.lineTo(-92, -104);
      ctx.arc(0, -104, 92, Math.PI, 0);
      ctx.lineTo(92, 0);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // 内部浅灰拱廊与石阶
      ctx.fillStyle = '#5D748D';
      ctx.beginPath();
      ctx.moveTo(-76, 0);
      ctx.lineTo(-76, -100);
      ctx.arc(0, -100, 76, Math.PI, 0);
      ctx.lineTo(76, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#CBD5E1';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, -98, -14, 196, 18, 4);
      ctx.fill(); ctx.stroke();

      // 城门正上方蓝盾战力徽章（随主角战力跳动）
      const pulse = 1 + this.heroPulse * 0.2;
      ctx.save();
      ctx.translate(0, -252);
      ctx.scale(pulse, pulse);
      const sg = ctx.createLinearGradient(0, -44, 0, 44);
      sg.addColorStop(0, '#3B82F6');
      sg.addColorStop(1, '#1D4ED8');
      ctx.fillStyle = sg;
      ctx.strokeStyle = '#EFF6FF';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, -44);
      ctx.lineTo(42, -28);
      ctx.lineTo(38, 12);
      ctx.quadraticCurveTo(30, 34, 0, 48);
      ctx.quadraticCurveTo(-30, 34, -38, 12);
      ctx.lineTo(-42, -28);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      const pText = String(this.heroPower);
      ctx.font = `900 ${pText.length >= 5 ? 24 : pText.length >= 4 ? 28 : 34}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pText, 0, 2);
      ctx.restore();

      ctx.restore();
    }

    drawRedTowers(ctx) {
      this.towers.forEach(t => {
        // 塔底阴影
        ctx.fillStyle = 'rgba(20, 45, 20, 0.25)';
        ctx.beginPath();
        ctx.ellipse(t.cx, 632, t.w * 0.54, 14, 0, 0, Math.PI * 2);
        ctx.fill();

        // 塔顶红旗
        [t.x + 16, t.x + t.w - 16].forEach(fx => {
          ctx.strokeStyle = '#5C3409';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(fx, t.y - 20);
          ctx.lineTo(fx, t.y - 62);
          ctx.stroke();
          ctx.fillStyle = '#EF4444';
          ctx.strokeStyle = '#7F1D1D';
          ctx.lineWidth = 2;
          const wave = Math.sin(this.time * 5 + fx) * 3;
          ctx.beginPath();
          ctx.moveTo(fx, t.y - 60);
          ctx.lineTo(fx + 34, t.y - 52 + wave);
          ctx.lineTo(fx, t.y - 42);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        });

        // 红砖主塔身
        const brick = ctx.createLinearGradient(t.x, t.y, t.x + t.w, t.y + t.h);
        brick.addColorStop(0, '#E36B55');
        brick.addColorStop(1, '#B34332');
        ctx.fillStyle = brick;
        ctx.strokeStyle = '#6E2218';
        ctx.lineWidth = 4;
        roundRectPath(ctx, t.x, t.y, t.w, t.h, 6);
        ctx.fill(); ctx.stroke();

        // 塔顶垛口
        const mCount = 5;
        const mStep = (t.w + 12) / mCount;
        for (let i = 0; i < mCount; i++) {
          ctx.fillStyle = '#E67661';
          ctx.strokeStyle = '#6E2218';
          ctx.lineWidth = 3;
          roundRectPath(ctx, t.x - 6 + i * mStep, t.y - 22, mStep * 0.62, 24, 3);
          ctx.fill(); ctx.stroke();
        }

        // 各层房间
        t.floors.forEach(f => {
          // 房间内部暗红墙
          ctx.fillStyle = '#732920';
          ctx.strokeStyle = '#4E1A13';
          ctx.lineWidth = 3;
          ctx.fillRect(f.x, f.y + 4, f.w, f.h - 6);
          ctx.strokeRect(f.x, f.y + 4, f.w, f.h - 6);

          // 暖木地板
          ctx.fillStyle = '#D4955A';
          ctx.fillRect(f.x, f.y + f.h - 12, f.w, 10);
          ctx.fillStyle = '#8F5727';
          ctx.fillRect(f.x, f.y + f.h - 4, f.w, 4);

          // 若同层有 2 个槽位，画柔和分割虚线
          if (f.slots.length === 2) {
            ctx.strokeStyle = 'rgba(255, 224, 178, 0.22)';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.moveTo(f.x + f.w / 2, f.y + 10);
            ctx.lineTo(f.x + f.w / 2, f.y + f.h - 12);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // 绘制槽位内容
          f.slots.forEach(slot => this.drawSlot(ctx, slot));
        });
      });
    }

    drawSlot(ctx, slot) {
      const locked = this.isSlotLocked(slot);
      const isHover = this.pointer.hoverSlot === slot && !slot.cleared && slot.kind !== 'princess';

      // 悬停或拖拽瞄准高亮框
      if (isHover) {
        ctx.save();
        ctx.fillStyle = locked ? 'rgba(168, 85, 247, 0.22)' : 'rgba(254, 240, 138, 0.24)';
        ctx.strokeStyle = locked ? '#C084FC' : '#FDE047';
        ctx.lineWidth = 3.5;
        roundRectPath(ctx, slot.x + 2, slot.y + 6, slot.w - 4, slot.h - 10, 10);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (slot.cleared) {
        // 已攻略小蓝旗印记
        ctx.save();
        ctx.translate(slot.cx, slot.cy + 16);
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(0, -18); ctx.stroke();
        ctx.fillStyle = '#3B82F6';
        ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(20, -11); ctx.lineTo(0, -4); ctx.closePath();
        ctx.fill();
        ctx.restore();
        return;
      }

      const unitScale = Math.min(0.92, (slot.h / 128) * 0.92);

      if (slot.kind === 'princess') {
        drawCrownChestNaiwa(ctx, slot.cx, slot.cy + 4, unitScale * 0.96, this.time, this.princessRescued);
        return;
      }

      if (slot.kind === 'enemy') {
        if (slot.enemyType === 'jelly') drawJellyNaiwa(ctx, slot.cx, slot.cy + 6, unitScale * 0.92, this.time);
        else if (slot.enemyType === 'shark') drawSharkNaiwa(ctx, slot.cx, slot.cy + 4, unitScale * 0.95, this.time);
        else if (slot.enemyType === 'boar') drawBoarNaiwa(ctx, slot.cx, slot.cy + 4, unitScale * 0.96, this.time);
        else drawDragonNaiwa(ctx, slot.cx, slot.cy + 2, unitScale * 1.02, this.time);

        drawValueBadge(ctx, slot.cx, slot.y + 22, String(slot.val), 'red', 0.92);
      } else if (slot.kind === 'buff') {
        drawGoldBuff(ctx, slot.cx, slot.cy + 6, unitScale * 0.95, slot, this.time);
        const txt = slot.op === 'x' ? `×${slot.val}` : `+${slot.val}`;
        drawValueBadge(ctx, slot.cx, slot.y + 22, txt, 'gold', 0.92);
      } else if (slot.kind === 'trap') {
        drawPurpleTrap(ctx, slot.cx, slot.cy + 8, unitScale * 0.95, slot, this.time);
        const txt = slot.op === '/' ? `÷${slot.val}` : `-${slot.val}`;
        drawValueBadge(ctx, slot.cx, slot.y + 22, txt, 'purple', 0.92);
      }

      // 若被左侧紫色陷阱锁住，画半透明铁链与小锁
      if (locked && slot.kind !== 'princess') {
        ctx.save();
        ctx.fillStyle = 'rgba(20, 10, 32, 0.36)';
        roundRectPath(ctx, slot.x + 4, slot.y + 8, slot.w - 8, slot.h - 14, 8);
        ctx.fill();
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(slot.x + 12, slot.y + 18); ctx.lineTo(slot.x + slot.w - 12, slot.y + slot.h - 18);
        ctx.moveTo(slot.x + slot.w - 12, slot.y + 18); ctx.lineTo(slot.x + 12, slot.y + slot.h - 18);
        ctx.stroke();
        // 锁头
        ctx.fillStyle = '#E2E8F0';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2.5;
        roundRectPath(ctx, slot.cx - 12, slot.cy - 6, 24, 20, 4);
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.arc(slot.cx, slot.cy - 6, 7, Math.PI, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawDragArrow(ctx) {
      if (!this.pointer.dragging || this.state !== 'playing') return;
      const sx = this.heroPos.x + 28;
      const sy = this.heroPos.y - 18;
      const target = this.pointer.hoverSlot;
      const ex = target ? target.cx : this.pointer.curX;
      const ey = target ? target.cy : this.pointer.curY;
      const mx = (sx + ex) * 0.5;
      const my = Math.min(sy, ey) - 70;

      ctx.save();
      ctx.strokeStyle = target ? '#FDE047' : '#1E293B';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.setLineDash([12, 12]);
      ctx.lineDashOffset = -this.time * 48;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);

      // 箭头尖端
      const ang = Math.atan2(ey - my, ex - mx);
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = target ? '#FDE047' : '#1E293B';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-14, -11);
      ctx.lineTo(-9, 0);
      ctx.lineTo(-14, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawEffects(ctx) {
      // 被劈飞的怪兽
      for (const u of this.flyingUnits) {
        ctx.save();
        ctx.translate(u.x, u.y);
        ctx.rotate(u.rot);
        ctx.globalAlpha = Math.max(0, Math.min(1, u.life * 1.4));
        if (u.enemyType === 'jelly') drawJellyNaiwa(ctx, 0, 0, 0.85, this.time);
        else if (u.enemyType === 'shark') drawSharkNaiwa(ctx, 0, 0, 0.85, this.time);
        else if (u.enemyType === 'boar') drawBoarNaiwa(ctx, 0, 0, 0.85, this.time);
        else drawDragonNaiwa(ctx, 0, 0, 0.9, this.time);
        ctx.restore();
      }

      // 弯月刀光斩击
      for (const sl of this.slashes) {
        const k = sl.life / sl.maxLife;
        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.rotate(-0.65);
        ctx.globalAlpha = k;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 14 * k;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 56 + (1 - k) * 26, -0.9, 1.0);
        ctx.stroke();
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 6 * k;
        ctx.beginPath();
        ctx.arc(0, 0, 48 + (1 - k) * 22, -0.8, 0.9);
        ctx.stroke();
        ctx.restore();
      }

      // 粒子
      for (const p of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 飘字
      for (const pp of this.popups) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (pp.life / pp.maxLife) * 1.6);
        ctx.font = '900 26px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(28, 16, 6, 0.88)';
        ctx.strokeText(pp.text, pp.x, pp.y);
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
        ctx.restore();
      }
    }

    render() {
      const ctx = this.ctx;
      const v = this.view;
      ctx.save();
      ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
      ctx.clearRect(0, 0, v.w, v.h);

      let sx = 0;
      let sy = 0;
      if (this.shakeTime > 0) {
        sx = (Math.random() - 0.5) * 2 * this.shakeMag;
        sy = (Math.random() - 0.5) * 2 * this.shakeMag;
      }

      ctx.translate(v.offX + sx, v.offY + sy);
      ctx.scale(v.scale, v.scale);

      this.drawBackground(ctx);
      this.drawBlueCastle(ctx);
      this.drawRedTowers(ctx);

      // 主角骑士奶蛙与头顶蓝字战力牌
      drawKnightNaiwa(ctx, this.heroPos.x, this.heroPos.y, 1.32, this.time, this.heroSwing, this.heroDizzy);
      drawValueBadge(ctx, this.heroPos.x, this.heroPos.y - 78, String(this.heroPower), 'blue', 1.0 + this.heroPulse * 0.16);

      // 拖拽虚线箭头
      this.drawDragArrow(ctx);

      // 斩击、劈飞、粒子与飘字
      this.drawEffects(ctx);

      ctx.restore();
    }

    loop(ts) {
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      this.update(dt);
      this.render();
      requestAnimationFrame(t => this.loop(t));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new TowerMathGame();
  });
})();
