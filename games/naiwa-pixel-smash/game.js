(function () {
  'use strict';

  const GAME_ID = 'naiwa-pixel-smash';
  const W = 540;
  const H = 820;

  // 超密微砖网格参数（34列 × 26行，经典解压碎砖观感）
  const COLS = 34;
  const ROWS = 26;
  const CELL = 15;
  const GAP = 2;
  const GRID_W = COLS * CELL; // 510
  const GRID_X = (W - GRID_W) * 0.5; // 15
  const GRID_Y = 76;

  const PADDLE_Y = 736;
  const PADDLE_H = 14;
  const BASE_PADDLE_W = 104;
  const WIDE_PADDLE_W = 152;
  const BALL_R = 6.2;
  const BASE_BALL_SPEED = 515;
  const MAX_BALLS = 36;
  const MAX_BALL_SPEED = BASE_BALL_SPEED * 1.45;
  const SUBSTEPS = 4;
  const MAX_PARTICLES = 260;
  const MAX_POPUPS = 36;
  const MAX_RINGS = 24;

  // 砖块类型编码：0空 1普通 2强化(2血) 3TNT爆破 9不可摧毁钢墙
  const B_EMPTY = 0;
  const B_NORM = 1;
  const B_HARD = 2;
  const B_TNT = 3;
  const B_STEEL = 9;

  const CAPSULE_TYPES = [
    { id: 'multi',  label: '×3', color: '#0ea5e9', border: '#e0f2fe', weight: 34 },
    { id: 'fire',   label: '🔥', color: '#f97316', border: '#fef08a', weight: 22 },
    { id: 'wide',   label: '↔',  color: '#22c55e', border: '#dcfce7', weight: 18 },
    { id: 'laser',  label: '⚡', color: '#a855f7', border: '#f3e8ff', weight: 16 },
    { id: 'magnet', label: '🧲', color: '#eab308', border: '#fef9c3', weight: 10 }
  ];

  // -------------------- Web Audio 合成音效 --------------------
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastBrickMs = 0;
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
        osc.type = type || 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
        g.gain.setValueAtTime(vol || 0.06, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.015);
      } catch (_) {}
    }
    brick(combo) {
      const now = performance.now();
      if (now - this.lastBrickMs < 20) return;
      this.lastBrickMs = now;
      // 柔和五声音阶上行，高连击越碎越爽不刺耳
      const scale = [330, 370, 440, 494, 554, 659, 740, 880, 988, 1109, 1318];
      const f = scale[combo % scale.length];
      this.tone(f, 0.055, 'triangle', 0.065, f * 1.12);
    }
    steel() {
      const now = performance.now();
      if (now - this.lastBrickMs < 28) return;
      this.lastBrickMs = now;
      this.tone(210, 0.045, 'square', 0.032, 160);
    }
    paddle() { this.tone(280, 0.075, 'sine', 0.09, 440); }
    boom() { this.tone(140, 0.24, 'sawtooth', 0.12, 40); }
    capsule() { this.tone(640, 0.14, 'triangle', 0.1, 1280); }
    laser() { this.tone(980, 0.07, 'sawtooth', 0.045, 360); }
    loseLife() { this.tone(240, 0.3, 'sawtooth', 0.12, 82); }
    clearStage() {
      this.tone(523, 0.12, 'triangle', 0.1, 659);
      setTimeout(() => this.tone(659, 0.12, 'triangle', 0.1, 784), 90);
      setTimeout(() => this.tone(784, 0.22, 'triangle', 0.12, 1046), 180);
    }
  }

  // -------------------- 关卡像素蓝图生成器 --------------------
  function makeEmptyGrid() {
    const arr = new Array(ROWS * COLS);
    for (let i = 0; i < arr.length; i++) arr[i] = null;
    return arr;
  }

  function setCell(grid, r, c, type, color, hp) {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
    grid[r * COLS + c] = {
      r, c,
      type,
      hp: hp || (type === B_HARD ? 2 : 1),
      maxHp: hp || (type === B_HARD ? 2 : 1),
      color,
      flash: 0
    };
  }

  const TOTAL_HANDCRAFTED_STAGES = 15;

  function buildStage(stageNum) {
    const grid = makeEmptyGrid();
    const idx = ((stageNum - 1) % TOTAL_HANDCRAFTED_STAGES) + 1;
    const prefix = stageNum <= TOTAL_HANDCRAFTED_STAGES
      ? ('第 ' + stageNum + ' / ' + TOTAL_HANDCRAFTED_STAGES + ' 关 · ')
      : ('超频第 ' + stageNum + ' 关 · ');
    let title = '';
    let sub = '';

    if (idx === 1) {
      // 第 1 关：绯红霓虹金库（经典窄缝穿顶疯弹）
      title = prefix + '绯红金库';
      sub = '沿两侧钢缝打入顶部，引爆中央洋红微砖海！';
      for (let c = 0; c < COLS; c++) setCell(grid, 1, c, B_STEEL, '#00f0ff', 99);
      for (let r = 3; r <= 22; r++) {
        for (let c = 0; c <= 4; c++) setCell(grid, r, c, B_NORM, '#00f0ff', 1);
        setCell(grid, r, 5, B_STEEL, '#00f0ff', 99);
      }
      for (let c = 0; c <= 5; c++) setCell(grid, 23, c, B_STEEL, '#00f0ff', 99);
      grid[23 * COLS + 1] = null; grid[23 * COLS + 2] = null;

      for (let r = 3; r <= 22; r++) {
        setCell(grid, r, 28, B_STEEL, '#00f0ff', 99);
        for (let c = 29; c <= 33; c++) setCell(grid, r, c, B_NORM, '#b469ff', 1);
      }
      for (let c = 28; c <= 33; c++) setCell(grid, 23, c, B_STEEL, '#00f0ff', 99);
      grid[23 * COLS + 31] = null; grid[23 * COLS + 32] = null;

      for (let r = 4; r <= 23; r++) {
        setCell(grid, r, 8, B_STEEL, '#00f0ff', 99);
        setCell(grid, r, 25, B_STEEL, '#00f0ff', 99);
      }
      for (let c = 8; c <= 25; c++) setCell(grid, 23, c, B_STEEL, '#00f0ff', 99);
      for (let r = 4; r <= 22; r++) {
        for (let c = 9; c <= 24; c++) {
          const isTnt = (r === 10 && c === 16) || (r === 16 && c === 12) || (r === 16 && c === 21);
          setCell(grid, r, c, isTnt ? B_TNT : B_NORM, isTnt ? '#ff7a2f' : ((r + c) % 2 === 0 ? '#ff2e93' : '#ff4fa8'), 1);
        }
      }
    } else if (idx === 2) {
      // 第 2 关：赛博沙漏
      title = prefix + '赛博沙漏';
      sub = '穿过中央沙漏细颈或两侧通道，倾泻顶部青金微砖！';
      for (let c = 4; c <= 29; c++) setCell(grid, 2, c, B_STEEL, '#00f0ff', 99);
      for (let r = 3; r <= 22; r++) {
        const dist = Math.abs(r - 12.5);
        const halfW = Math.max(2, Math.round(dist * 1.15 + 1.5));
        const cL = Math.max(4, Math.floor(16.5 - halfW));
        const cR = Math.min(29, Math.ceil(16.5 + halfW));
        if (r > 4 && r < 21) {
          setCell(grid, r, cL - 1, B_STEEL, '#00f0ff', 99);
          setCell(grid, r, cR + 1, B_STEEL, '#00f0ff', 99);
        }
        for (let c = cL; c <= cR; c++) {
          const isTnt = (r === 6 || r === 19) && Math.abs(c - 16.5) < 0.8;
          const col = r < 12 ? '#00f0ff' : (r > 13 ? '#ffd43b' : '#ff2e93');
          setCell(grid, r, c, isTnt ? B_TNT : B_NORM, isTnt ? '#ff7a2f' : col, 1);
        }
      }
    } else if (idx === 3) {
      // 第 3 关：霓虹反应堆（同心八角钢环 + 四向入口 + 橙金核爆）
      title = prefix + '霓虹反应堆';
      sub = '从四向能源闸门切入反应堆中心，引爆裂变核心！';
      const cr = 12.5, cc = 16.5;
      for (let r = 2; r <= 23; r++) {
        for (let c = 3; c <= 30; c++) {
          const d = Math.hypot((r - cr) * 1.1, c - cc);
          if (d <= 11.8) {
            const isGate = Math.abs(r - cr) < 1.6 || Math.abs(c - cc) < 1.8;
            if (Math.abs(d - 11.1) < 0.7 && !isGate) {
              setCell(grid, r, c, B_STEEL, '#00f0ff', 99);
            } else if (Math.abs(d - 6.2) < 0.65 && !isGate) {
              setCell(grid, r, c, B_STEEL, '#00f0ff', 99);
            } else {
              const isTnt = d < 1.6 || (Math.abs(d - 8.5) < 0.6 && (r === 4 || r === 21 || c === 8 || c === 25));
              const col = d < 3.5 ? '#ffd43b' : (d < 6 ? '#ff2e93' : (d < 8.8 ? '#b469ff' : '#00f0ff'));
              setCell(grid, r, c, isTnt ? B_TNT : B_NORM, isTnt ? '#ff7a2f' : col, 1);
            }
          }
        }
      }
    } else if (idx === 4) {
      // 第 4 关：双子霓虹金库
      title = prefix + '双子霓虹库';
      sub = '左右双钢仓 + 中央闪电通道，一球双杀！';
      for (let c = 2; c <= 31; c++) setCell(grid, 1, c, B_STEEL, '#00f0ff', 99);
      const boxes = [[3, 14, '#ff2e93', '#ff6ec7'], [19, 30, '#00f0ff', '#38bdf8']];
      boxes.forEach(([c1, c2, colA, colB]) => {
        for (let r = 4; r <= 21; r++) {
          setCell(grid, r, c1, B_STEEL, '#00f0ff', 99);
          setCell(grid, r, c2, B_STEEL, '#00f0ff', 99);
        }
        for (let c = c1; c <= c2; c++) setCell(grid, 21, c, B_STEEL, '#00f0ff', 99);
        for (let r = 5; r <= 20; r++) {
          for (let c = c1 + 1; c <= c2 - 1; c++) {
            const isTnt = (r === 12 && c === Math.floor((c1 + c2) / 2));
            const isHard = !isTnt && r === 20;
            setCell(grid, r, c, isTnt ? B_TNT : (isHard ? B_HARD : B_NORM),
              isTnt ? '#ff7a2f' : (isHard ? '#ffd43b' : ((r + c) % 2 === 0 ? colA : colB)),
              isHard ? 2 : 1);
          }
        }
      });
      for (let r = 5; r <= 19; r += 2) {
        setCell(grid, r, 16, B_NORM, '#ffd43b', 1);
        setCell(grid, r, 17, B_NORM, '#ffd43b', 1);
      }
    } else if (idx === 5) {
      // 第 5 关：菱形爆破核
      title = prefix + '菱形爆破核';
      sub = '引爆内圈 6 颗 TNT 链式轰炸，享受满屏清场！';
      const palette = ['#ff2e93', '#ff7a2f', '#ffd43b', '#39ff7a', '#00f0ff', '#b469ff'];
      const cr = 12.5, cc = 16.5;
      for (let r = 2; r <= 23; r++) {
        for (let c = 2; c <= 31; c++) {
          const md = Math.abs(r - cr) * 1.15 + Math.abs(c - cc) * 0.85;
          if (md <= 13.5) {
            const isRib = Math.abs(md - 9.2) < 0.55 && r > 4 && r < 21 && Math.abs(c - cc) > 2;
            if (isRib) setCell(grid, r, c, B_STEEL, '#00f0ff', 99);
            else {
              const isTnt = (Math.abs(r - 12) <= 1 && Math.abs(c - 16) <= 1 && (r + c) % 2 === 0)
                || (r === 8 && (c === 11 || c === 22)) || (r === 17 && (c === 11 || c === 22));
              setCell(grid, r, c, isTnt ? B_TNT : B_NORM, isTnt ? '#ff7a2f' : palette[Math.floor(md / 2.2) % palette.length], 1);
            }
          }
        }
      }
    } else if (idx === 6) {
      // 第 6 关：银河战舰（赛博太空巡洋舰像素阵）
      title = prefix + '银河战舰';
      sub = '切入双引擎尾喷口，击穿巡洋舰主反应舱！';
      for (let r = 3; r <= 22; r++) {
        for (let c = 3; c <= 30; c++) {
          const dx = Math.abs(c - 16.5);
          const inHull = (r <= 9 && dx <= (r - 2) * 0.9)
            || (r >= 10 && r <= 18 && dx <= 12.5 - Math.abs(r - 14) * 0.6)
            || (r >= 19 && r <= 22 && ((dx >= 2 && dx <= 5.5) || (dx >= 9 && dx <= 12)));
          if (!inHull) continue;
          if (r === 18 && dx >= 6 && dx <= 8.5) setCell(grid, r, c, B_STEEL, '#00f0ff', 99);
          else if (r === 13 && dx <= 2) setCell(grid, r, c, B_TNT, '#ff7a2f', 1);
          else if (r >= 6 && r <= 9 && dx <= 2.2) setCell(grid, r, c, B_HARD, '#00f0ff', 2);
          else if (dx > 7) setCell(grid, r, c, B_NORM, '#ff2e93', 1);
          else setCell(grid, r, c, B_NORM, r >= 19 ? '#ffd43b' : '#b469ff', 1);
        }
      }
      for (let c = 8; c <= 25; c++) if (c < 14 || c > 19) setCell(grid, 1, c, B_STEEL, '#00f0ff', 99);
    } else if (idx === 7) {
      // 第 7 关：量子蛇形迷宫（三层交错钢隔板）
      title = prefix + '量子迷宫';
      sub = '沿 Z 字形激光走廊打穿顶层，触发级联反弹！';
      for (let c = 0; c <= 26; c++) setCell(grid, 6, c, B_STEEL, '#00f0ff', 99);
      for (let c = 7; c <= 33; c++) setCell(grid, 13, c, B_STEEL, '#00f0ff', 99);
      for (let c = 0; c <= 26; c++) setCell(grid, 20, c, B_STEEL, '#00f0ff', 99);
      const bands = [
        [2, 5, '#00f0ff'], [7, 12, '#b469ff'], [14, 19, '#ff2e93'], [21, 23, '#39ff7a']
      ];
      bands.forEach(([r1, r2, col]) => {
        for (let r = r1; r <= r2; r++) {
          for (let c = 2; c <= 31; c++) {
            const isTnt = r === Math.floor((r1 + r2) / 2) && (c === 8 || c === 25);
            setCell(grid, r, c, isTnt ? B_TNT : B_NORM, isTnt ? '#ff7a2f' : col, 1);
          }
        }
      });
    } else if (idx === 8) {
      // 第 8 关：赛博骷髅城（经典像素霓虹 Boss 脸）
      title = prefix + '赛博骷髅城';
      sub = '打穿双眼 TNT 瞳孔，瞬间瓦解整座霓虹颅骨！';
      for (let r = 3; r <= 23; r++) {
        for (let c = 5; c <= 28; c++) {
          const dx = c - 16.5;
          const inCranium = r <= 16 && ((dx * dx) / 118 + ((r - 10) * (r - 10)) / 52 <= 1);
          const inJaw = r >= 17 && r <= 22 && Math.abs(dx) <= 6.8;
          if (!inCranium && !inJaw) continue;
          const inEye = r >= 9 && r <= 13 && (Math.abs(dx + 4.5) <= 2.3 || Math.abs(dx - 4.5) <= 2.3);
          const inNose = r >= 14 && r <= 16 && Math.abs(dx) <= 1.2;
          const inTeethGap = r >= 20 && (c % 2 === 0);
          if (inNose || inTeethGap) continue;
          if (inEye) {
            const isPupil = r === 11 && (Math.abs(dx + 4.5) < 0.8 || Math.abs(dx - 4.5) < 0.8);
            setCell(grid, r, c, isPupil ? B_TNT : B_HARD, isPupil ? '#ff7a2f' : '#ffd43b', isPupil ? 1 : 2);
          } else {
            setCell(grid, r, c, B_NORM, r >= 17 ? '#00f0ff' : ((r + c) % 2 === 0 ? '#b469ff' : '#ff2e93'), 1);
          }
        }
      }
      for (let r = 8; r <= 18; r++) {
        setCell(grid, r, 3, B_STEEL, '#00f0ff', 99);
        setCell(grid, r, 30, B_STEEL, '#00f0ff', 99);
      }
    } else if (idx === 9) {
      // 第 9 关：三重星门（三座并列霓虹钢舱 + 顶部连通画廊）
      title = prefix + '三重星门';
      sub = '三大并列能源舱，打入顶层画廊即可三仓齐爆！';
      for (let c = 1; c <= 32; c++) setCell(grid, 1, c, B_STEEL, '#00f0ff', 99);
      const pods = [[2, 10, '#00f0ff'], [12, 21, '#ffd43b'], [23, 31, '#ff2e93']];
      pods.forEach(([c1, c2, col]) => {
        for (let r = 5; r <= 22; r++) {
          setCell(grid, r, c1, B_STEEL, '#00f0ff', 99);
          setCell(grid, r, c2, B_STEEL, '#00f0ff', 99);
        }
        for (let c = c1; c <= c2; c++) {
          if (c !== Math.floor((c1 + c2) / 2)) setCell(grid, 22, c, B_STEEL, '#00f0ff', 99);
        }
        for (let r = 5; r <= 21; r++) {
          for (let c = c1 + 1; c <= c2 - 1; c++) {
            const isTnt = r === 13 && c === Math.floor((c1 + c2) / 2);
            setCell(grid, r, c, isTnt ? B_TNT : B_NORM, isTnt ? '#ff7a2f' : col, 1);
          }
        }
      });
    } else if (idx === 10) {
      // 第 10 关：赛博蝴蝶
      title = prefix + '赛博蝴蝶';
      sub = '穿梭中央脊柱走廊，引爆对称霓虹双翼！';
      for (let r = 4; r <= 21; r++) {
        if (r !== 12 && r !== 13) {
          setCell(grid, r, 15, B_STEEL, '#00f0ff', 99);
          setCell(grid, r, 18, B_STEEL, '#00f0ff', 99);
        }
        setCell(grid, r, 16, B_NORM, '#ffd43b', 1);
        setCell(grid, r, 17, B_NORM, '#ffd43b', 1);
      }
      for (let r = 3; r <= 22; r++) {
        for (let c = 1; c <= 14; c++) {
          const dTop = Math.hypot((r - 8) * 1.05, c - 8);
          const dBot = Math.hypot((r - 17) * 1.1, c - 9);
          if (dTop <= 6.2 || dBot <= 5.2) {
            const isTnt = (r === 8 && c === 8) || (r === 17 && c === 9);
            const col = dTop <= 6.2 ? '#ff2e93' : '#b469ff';
            setCell(grid, r, c, isTnt ? B_TNT : B_NORM, isTnt ? '#ff7a2f' : col, 1);
            setCell(grid, r, 33 - c, isTnt ? B_TNT : B_NORM, isTnt ? '#ff7a2f' : (dTop <= 6.2 ? '#00f0ff' : '#39ff7a'), 1);
          }
        }
      }
    } else if (idx === 11) {
      // 第 11 关：电磁齿轮
      title = prefix + '电磁齿轮';
      sub = '击碎外环 8 颗轮齿 TNT，直捣中央钢轴！';
      const cr = 12.5, cc = 16.5;
      for (let r = 2; r <= 23; r++) {
        for (let c = 3; c <= 30; c++) {
          const dy = r - cr, dx = c - cc;
          const dist = Math.hypot(dy * 1.08, dx);
          const ang = Math.atan2(dy, dx);
          const tooth = Math.cos(ang * 8) > 0.25 ? 1.8 : 0;
          if (dist >= 3.2 && dist <= 9.8 + tooth) {
            if (dist < 4.4 && Math.abs(dx) > 1.5) {
              setCell(grid, r, c, B_STEEL, '#00f0ff', 99);
            } else {
              const isTnt = dist > 9.5 && Math.cos(ang * 8) > 0.85;
              const col = dist < 6.5 ? '#ffd43b' : (dist < 9.2 ? '#00f0ff' : '#ff2e93');
              setCell(grid, r, c, isTnt ? B_TNT : B_NORM, isTnt ? '#ff7a2f' : col, 1);
            }
          }
        }
      }
    } else if (idx === 12) {
      // 第 12 关：落日金字塔（经典 Synthwave 霓虹分层金字塔）
      title = prefix + '落日金字塔';
      sub = '绕过悬浮护盾板，从金字塔顶层一路削平！';
      const sunPalette = ['#ffd43b', '#ff922b', '#ff5733', '#ff2e93', '#b469ff', '#00f0ff'];
      for (let r = 3; r <= 21; r++) {
        const half = Math.floor((r - 2) * 0.82);
        const col = sunPalette[Math.floor((r - 3) / 3.2) % sunPalette.length];
        for (let c = 16 - half; c <= 17 + half; c++) {
          const isTnt = (r === 10 && c === 16) || (r === 16 && (c === 11 || c === 22));
          const isHard = !isTnt && r === 21 && c % 2 === 0;
          setCell(grid, r, c, isTnt ? B_TNT : (isHard ? B_HARD : B_NORM), isTnt ? '#ff7a2f' : col, isHard ? 2 : 1);
        }
      }
      for (let c = 4; c <= 11; c++) setCell(grid, 23, c, B_STEEL, '#00f0ff', 99);
      for (let c = 22; c <= 29; c++) setCell(grid, 23, c, B_STEEL, '#00f0ff', 99);
    } else if (idx === 13) {
      // 第 13 关：棱镜双塔（高耸双子摩天楼 + 空中连廊）
      title = prefix + '棱镜双塔';
      sub = '从两侧高空走廊切入天台，横扫双子霓虹大楼！';
      for (let c = 13; c <= 20; c++) setCell(grid, 11, c, B_STEEL, '#00f0ff', 99);
      const towers = [[4, 12, '#00f0ff', '#38bdf8'], [21, 29, '#ff2e93', '#b469ff']];
      towers.forEach(([c1, c2, col1, col2]) => {
        for (let r = 3; r <= 23; r++) {
          setCell(grid, r, c1, B_STEEL, '#00f0ff', 99);
          setCell(grid, r, c2, B_STEEL, '#00f0ff', 99);
          for (let c = c1 + 1; c <= c2 - 1; c++) {
            const isTnt = (r === 8 || r === 18) && c === Math.floor((c1 + c2) / 2);
            const isWin = r % 3 === 0 && c % 2 === 0;
            setCell(grid, r, c, isTnt ? B_TNT : (isWin ? B_HARD : B_NORM),
              isTnt ? '#ff7a2f' : (isWin ? '#ffd43b' : ((r + c) % 2 === 0 ? col1 : col2)),
              isWin ? 2 : 1);
          }
        }
      });
      for (let r = 6; r <= 10; r++) {
        for (let c = 13; c <= 20; c++) setCell(grid, r, c, B_NORM, '#39ff7a', 1);
      }
    } else if (idx === 14) {
      // 第 14 关：赛博九宫格魔方
      title = prefix + '赛博魔方';
      sub = '9 座微型钢框方阵交错排列，连弹清扫全盘！';
      const podCols = ['#00f0ff', '#ff2e93', '#ffd43b', '#b469ff', '#39ff7a', '#ff7a2f', '#38bdf8', '#f472b6', '#a855f7'];
      let pIdx = 0;
      for (let br = 0; br < 3; br++) {
        for (let bc = 0; bc < 3; bc++) {
          const r0 = 2 + br * 7;
          const c0 = 3 + bc * 10;
          const col = podCols[pIdx++];
          for (let r = r0; r <= r0 + 5; r++) {
            for (let c = c0; c <= c0 + 7; c++) {
              const isSide = (c === c0 || c === c0 + 7) && r > r0 && r < r0 + 5;
              if (isSide) setCell(grid, r, c, B_STEEL, '#00f0ff', 99);
              else {
                const isTnt = r === r0 + 2 && c === c0 + 3 && (br + bc) % 2 === 0;
                const isHard = !isTnt && r === r0 + 5 && (c === c0 + 3 || c === c0 + 4);
                setCell(grid, r, c, isTnt ? B_TNT : (isHard ? B_HARD : B_NORM), isTnt ? '#ff7a2f' : col, isHard ? 2 : 1);
              }
            }
          }
        }
      }
    } else {
      // 第 15 关：终极霓虹核心（多层赛博要塞 + 8 颗链式 TNT）
      title = prefix + '终极霓虹核心';
      sub = '突破外层激光装甲，引爆 8 核终极霓虹要塞！';
      for (let c = 0; c < COLS; c++) setCell(grid, 1, c, B_STEEL, '#00f0ff', 99);
      for (let r = 4; r <= 22; r++) {
        if (r !== 12 && r !== 13) {
          setCell(grid, r, 4, B_STEEL, '#00f0ff', 99);
          setCell(grid, r, 29, B_STEEL, '#00f0ff', 99);
        }
        if (r >= 7 && r <= 19 && r !== 13) {
          setCell(grid, r, 10, B_STEEL, '#00f0ff', 99);
          setCell(grid, r, 23, B_STEEL, '#00f0ff', 99);
        }
      }
      for (let c = 10; c <= 23; c++) {
        if (c !== 16 && c !== 17) setCell(grid, 19, c, B_STEEL, '#00f0ff', 99);
      }
      for (let r = 3; r <= 22; r++) {
        for (let c = 5; c <= 28; c++) {
          if (grid[r * COLS + c]) continue;
          const inCore = r >= 7 && r <= 18 && c >= 11 && c <= 22;
          const isTnt = (inCore && ((r === 9 || r === 16) && (c === 13 || c === 20)))
            || (!inCore && ((r === 6 || r === 19) && (c === 7 || c === 26)));
          const isHard = !isTnt && inCore && (r === 12 || r === 13) && c >= 14 && c <= 19;
          const col = inCore ? ((r + c) % 2 === 0 ? '#ffd43b' : '#ff2e93') : ((r + c) % 2 === 0 ? '#00f0ff' : '#b469ff');
          setCell(grid, r, c, isTnt ? B_TNT : (isHard ? B_HARD : B_NORM), isTnt ? '#ff7a2f' : col, isHard ? 2 : 1);
        }
      }
    }

    // 第 16 关起进入无尽超频循环，逐步增加 2 血金砖密度提升挑战
    if (stageNum > TOTAL_HANDCRAFTED_STAGES) {
      const cycle = stageNum - TOTAL_HANDCRAFTED_STAGES;
      for (let i = 0; i < grid.length; i++) {
        const b = grid[i];
        if (b && b.type === B_NORM && Math.random() < Math.min(0.32, cycle * 0.05)) {
          b.type = B_HARD;
          b.hp = 2;
          b.maxHp = 2;
        }
      }
    }

    return { grid, title, sub };
  }

  // -------------------- 兼容圆角矩形与离屏光晕贴图 --------------------
  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    ctx.beginPath();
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

  function createBallGlowSprite(rgbStr) {
    const size = 32;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    const half = size * 0.5;
    const grad = octx.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0, 'rgba(' + rgbStr + ', 0.95)');
    grad.addColorStop(0.38, 'rgba(' + rgbStr + ', 0.55)');
    grad.addColorStop(0.72, 'rgba(' + rgbStr + ', 0.16)');
    grad.addColorStop(1, 'rgba(' + rgbStr + ', 0)');
    octx.fillStyle = grad;
    octx.fillRect(0, 0, size, size);
    return off;
  }

  // -------------------- 主游戏引擎 --------------------
  class PixelSmashGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.sfx = new SoundFX();
      this.dpr = 1;
      this.rafId = null;
      this.resumeGuardUntil = 0;
      this.activePointerId = null;

      this.ballGlowCyan = createBallGlowSprite('0, 240, 255');
      this.ballGlowFire = createBallGlowSprite('255, 122, 47');

      this.state = 'menu'; // menu | playing | paused | over
      this.stage = 1;
      this.score = 0;
      this.lives = 3;
      this.bricksBroken = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.shake = 0;
      this.elapsed = 0;
      this.bannerTimer = 0;

      this.paddleX = W * 0.5;
      this.paddleTargetX = W * 0.5;
      this.paddleTilt = 0;
      this.paddleW = BASE_PADDLE_W;

      this.buffs = { fire: 0, wide: 0, laser: 0, magnet: 0 };
      this.laserCd = 0;

      this.grid = makeEmptyGrid();
      this.destructibleLeft = 0;
      this.balls = [];
      this.capsules = [];
      this.lasers = [];
      this.particles = [];
      this.rings = [];
      this.popups = [];

      this.keys = { left: false, right: false };
      this._hudCache = {
        stage: '',
        score: '',
        left: '',
        lives: '',
        comboText: '',
        comboVisible: false,
        buffHtml: '',
        buffVisible: false
      };

      this.dom = {
        hudStage: document.getElementById('hudStage'),
        hudScore: document.getElementById('hudScore'),
        hudLeft: document.getElementById('hudLeft'),
        hudLives: document.getElementById('hudLives'),
        buffBar: document.getElementById('buffBar'),
        comboBadge: document.getElementById('comboBadge'),
        btnPause: document.getElementById('btnPause'),
        btnLeaderboard: document.getElementById('btnLeaderboard'),
        btnMute: document.getElementById('btnMute'),
        startModal: document.getElementById('startModal'),
        btnStart: document.getElementById('btnStart'),
        btnStartBoard: document.getElementById('btnStartBoard'),
        pauseModal: document.getElementById('pauseModal'),
        btnResume: document.getElementById('btnResume'),
        btnPauseRestart: document.getElementById('btnPauseRestart'),
        btnPauseBoard: document.getElementById('btnPauseBoard'),
        stageBanner: document.getElementById('stageBanner'),
        stageBannerTitle: document.getElementById('stageBannerTitle'),
        stageBannerSub: document.getElementById('stageBannerSub'),
        overModal: document.getElementById('overModal'),
        resScore: document.getElementById('resScore'),
        resStage: document.getElementById('resStage'),
        resBricks: document.getElementById('resBricks'),
        resCombo: document.getElementById('resCombo'),
        naigaiBanner: document.getElementById('naigaiBanner'),
        btnAgain: document.getElementById('btnAgain'),
        btnOverBoard: document.getElementById('btnOverBoard')
      };

      this.setupCanvasDpr();
      this.bindUI();
      this.loadStage(1, false);
      this.syncHud();
      this.lastTime = performance.now();
      this.loop = this.loop.bind(this);
      if (!document.hidden) this.startLoop();
    }

    setupCanvasDpr() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.dpr = dpr;
      const targetW = Math.round(W * dpr);
      const targetH = Math.round(H * dpr);
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
    }

    startLoop() {
      if (this.rafId !== null || document.hidden) return;
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }

    stopLoop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    clearInputState() {
      this.keys.left = false;
      this.keys.right = false;
      this.activePointerId = null;
    }

    pauseGame() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.clearInputState();
      if (this.dom.pauseModal) this.dom.pauseModal.classList.remove('hidden');
      if (this.dom.btnPause) {
        this.dom.btnPause.textContent = '▶';
        this.dom.btnPause.classList.add('is-active');
      }
    }

    resumeGame() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      this.clearInputState();
      this.resumeGuardUntil = performance.now() + 250;
      this.lastTime = performance.now();
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      if (this.dom.btnPause) {
        this.dom.btnPause.textContent = '⏸';
        this.dom.btnPause.classList.remove('is-active');
      }
      if (!document.hidden) this.startLoop();
    }

    togglePause() {
      if (this.state === 'playing') this.pauseGame();
      else if (this.state === 'paused') this.resumeGame();
    }

    bindUI() {
      const openLb = () => {
        if (window.PlayroomStore && typeof window.PlayroomStore.openModal === 'function') {
          window.PlayroomStore.openModal(GAME_ID);
        }
      };
      this.dom.btnLeaderboard.addEventListener('click', openLb);
      this.dom.btnStartBoard.addEventListener('click', openLb);
      this.dom.btnOverBoard.addEventListener('click', openLb);
      if (this.dom.btnPauseBoard) this.dom.btnPauseBoard.addEventListener('click', openLb);

      if (this.dom.btnPause) this.dom.btnPause.addEventListener('click', () => this.togglePause());
      if (this.dom.btnResume) this.dom.btnResume.addEventListener('click', () => this.resumeGame());
      if (this.dom.btnPauseRestart) this.dom.btnPauseRestart.addEventListener('click', () => this.startNewRun());

      this.dom.btnMute.addEventListener('click', () => {
        this.sfx.muted = !this.sfx.muted;
        this.dom.btnMute.textContent = this.sfx.muted ? '🔇' : '🔊';
      });

      this.dom.btnStart.addEventListener('click', () => this.startNewRun());
      this.dom.btnAgain.addEventListener('click', () => this.startNewRun());

      const moveToClientX = (clientX) => {
        const rect = this.canvas.getBoundingClientRect();
        const x = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
        this.paddleTargetX = Math.max(this.paddleW * 0.5 + 6, Math.min(W - this.paddleW * 0.5 - 6, x));
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        this.sfx.unlock();
        if (this.state !== 'playing') return;
        this.activePointerId = e.pointerId;
        try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        moveToClientX(e.clientX);
        if (performance.now() >= this.resumeGuardUntil) {
          this.releaseStuckBalls();
        }
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (this.state !== 'playing') return;
        if (e.pointerType !== 'mouse' && this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
        moveToClientX(e.clientX);
      });
      const clearPointer = (e) => {
        if (this.activePointerId === e.pointerId) this.activePointerId = null;
      };
      this.canvas.addEventListener('pointerup', clearPointer);
      this.canvas.addEventListener('pointercancel', clearPointer);

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          if (this.state === 'playing' || this.state === 'paused') {
            e.preventDefault();
            this.togglePause();
          }
          return;
        }
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.keys.left = true;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.keys.right = true;
        if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          if (this.state === 'playing' && performance.now() >= this.resumeGuardUntil) {
            e.preventDefault();
            this.sfx.unlock();
            this.releaseStuckBalls();
          }
        }
      });
      window.addEventListener('keyup', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.keys.left = false;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.keys.right = false;
      });

      window.addEventListener('resize', () => this.setupCanvasDpr());

      window.addEventListener('blur', () => {
        this.clearInputState();
        if (this.state === 'playing') this.pauseGame();
      });

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.clearInputState();
          if (this.state === 'playing') this.pauseGame();
          this.stopLoop();
        } else {
          this.lastTime = performance.now();
          this.startLoop();
        }
      });
    }

    startNewRun() {
      this.sfx.unlock();
      this.clearInputState();
      this.stage = 1;
      this.score = 0;
      this.lives = 3;
      this.bricksBroken = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.buffs = { fire: 0, wide: 0, laser: 0, magnet: 0 };
      this.paddleW = BASE_PADDLE_W;
      this.paddleX = W * 0.5;
      this.paddleTargetX = W * 0.5;
      this.capsules = [];
      this.lasers = [];
      this.particles = [];
      this.rings = [];
      this.popups = [];
      this.resumeGuardUntil = performance.now() + 180;

      this.dom.startModal.classList.add('hidden');
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      this.dom.overModal.classList.add('hidden');
      this.dom.naigaiBanner.classList.add('hidden');
      this.dom.naigaiBanner.classList.remove('is-muted');
      if (this.dom.btnPause) {
        this.dom.btnPause.textContent = '⏸';
        this.dom.btnPause.classList.remove('is-active');
      }
      this.state = 'playing';
      this.loadStage(1, true);
      this.syncHud();
      if (!document.hidden) this.startLoop();
    }

    loadStage(stageNum, showBanner) {
      const built = buildStage(stageNum);
      this.grid = built.grid;
      this.destructibleLeft = 0;
      for (let i = 0; i < this.grid.length; i++) {
        const b = this.grid[i];
        if (b && b.type !== B_STEEL) this.destructibleLeft++;
      }
      this.capsules = [];
      this.lasers = [];
      this.balls = [];
      this.spawnBallOnPaddle(0);

      if (showBanner) {
        this.dom.stageBannerTitle.textContent = built.title;
        this.dom.stageBannerSub.textContent = built.sub;
        this.dom.stageBanner.classList.remove('hidden');
        this.bannerTimer = 2.1;
      }
    }

    spawnBallOnPaddle(offsetX) {
      const spd = BASE_BALL_SPEED + Math.min(110, (this.stage - 1) * 18);
      this.balls.push({
        x: this.paddleX + (offsetX || 0),
        y: PADDLE_Y - PADDLE_H * 0.5 - BALL_R - 1,
        vx: 0,
        vy: 0,
        speed: spd,
        stuck: true,
        stuckOffset: offsetX || 0,
        noBrickHits: 0,
        trail: []
      });
    }

    releaseStuckBalls() {
      let released = false;
      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i];
        if (!b.stuck) continue;
        b.stuck = false;
        b.noBrickHits = 0;
        const ratio = Math.max(-0.85, Math.min(0.85, b.stuckOffset / (this.paddleW * 0.5)));
        const angle = -Math.PI * 0.5 + ratio * 0.62 + (Math.random() - 0.5) * 0.1;
        b.vx = Math.cos(angle) * b.speed;
        b.vy = Math.sin(angle) * b.speed;
        released = true;
      }
      if (released) this.sfx.paddle();
    }

    nudgeStuckBall(b) {
      b.noBrickHits = 0;
      b.speed = Math.min(MAX_BALL_SPEED, b.speed * 1.08);
      const ang = Math.atan2(b.vy, b.vx);
      const delta = (Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.1);
      const nextAng = ang + delta;
      b.vx = Math.cos(nextAng) * b.speed;
      b.vy = Math.sin(nextAng) * b.speed;
    }

    spawnParticles(x, y, color, count) {
      const room = MAX_PARTICLES - this.particles.length;
      if (room <= 0) return;
      const n = Math.min(count, room);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 55 + Math.random() * 190;
        this.particles.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: 2.5 + Math.random() * 3.2,
          color,
          life: 0.28 + Math.random() * 0.24,
          maxLife: 0.52
        });
      }
    }

    spawnRing(x, y, maxR, color) {
      while (this.rings.length >= MAX_RINGS) this.rings.shift();
      this.rings.push({ x, y, r: 8, maxR, color, life: 0.28, maxLife: 0.28 });
    }

    spawnPopup(x, y, text, color) {
      while (this.popups.length >= MAX_POPUPS) this.popups.shift();
      this.popups.push({ x, y, text, color: color || '#fde047', life: 0.85, maxLife: 0.85 });
    }

    maybeDropCapsule(x, y) {
      // 慷慨且可控的掉落率，场上最多同时存在 4 颗胶囊
      if (this.capsules.length >= 4) return;
      const dropRate = this.balls.length === 1 ? 0.055 : 0.025;
      if (Math.random() > dropRate) return;
      let total = 0;
      for (let i = 0; i < CAPSULE_TYPES.length; i++) total += CAPSULE_TYPES[i].weight;
      let roll = Math.random() * total;
      let chosen = CAPSULE_TYPES[0];
      for (let i = 0; i < CAPSULE_TYPES.length; i++) {
        roll -= CAPSULE_TYPES[i].weight;
        if (roll <= 0) { chosen = CAPSULE_TYPES[i]; break; }
      }
      this.capsules.push({ x, y, vy: 155, type: chosen });
    }

    applyCapsule(cap) {
      this.sfx.capsule();
      const id = cap.type.id;
      if (id === 'multi') {
        const snapshot = this.balls.slice();
        for (let i = 0; i < snapshot.length; i++) {
          if (this.balls.length >= MAX_BALLS) break;
          const src = snapshot[i];
          if (src.stuck) continue;
          const baseAng = Math.atan2(src.vy, src.vx);
          [-0.28, 0.28].forEach((da) => {
            if (this.balls.length >= MAX_BALLS) return;
            const ang = baseAng + da;
            this.balls.push({
              x: src.x, y: src.y,
              vx: Math.cos(ang) * src.speed,
              vy: Math.sin(ang) * src.speed,
              speed: src.speed,
              stuck: false,
              stuckOffset: 0,
              noBrickHits: 0,
              trail: []
            });
          });
        }
        this.spawnPopup(cap.x, PADDLE_Y - 26, '×3 弹球分裂！', '#38bdf8');
      } else if (id === 'fire') {
        this.buffs.fire = Math.min(12, this.buffs.fire + 6.5);
        this.spawnPopup(cap.x, PADDLE_Y - 26, '🔥 烈焰穿透！', '#fb923c');
      } else if (id === 'wide') {
        this.buffs.wide = Math.min(18, this.buffs.wide + 10);
        this.spawnPopup(cap.x, PADDLE_Y - 26, '↔ 挡板加宽！', '#4ade80');
      } else if (id === 'laser') {
        this.buffs.laser = Math.min(14, this.buffs.laser + 8);
        this.spawnPopup(cap.x, PADDLE_Y - 26, '⚡ 双联激光炮！', '#c084fc');
      } else if (id === 'magnet') {
        this.buffs.magnet = Math.min(16, this.buffs.magnet + 10);
        this.spawnPopup(cap.x, PADDLE_Y - 26, '🧲 磁力吸附！', '#fde047');
      }
    }

    hitBrick(r, c, fromExplosion) {
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
      const idx = r * COLS + c;
      const br = this.grid[idx];
      if (!br) return;

      const bx = GRID_X + c * CELL + CELL * 0.5;
      const by = GRID_Y + r * CELL + CELL * 0.5;

      if (br.type === B_STEEL) {
        br.flash = 1;
        if (!fromExplosion) {
          this.sfx.steel();
          this.spawnParticles(bx, by, '#cbd5e1', 3);
        }
        return;
      }

      br.hp -= 1;
      br.flash = 1;

      if (br.hp <= 0) {
        this.grid[idx] = null;
        this.destructibleLeft = Math.max(0, this.destructibleLeft - 1);
        this.bricksBroken += 1;
        this.combo += 1;
        this.comboTimer = 1.6;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;

        const mult = 1 + Math.min(4, Math.floor(this.combo / 15) * 0.5);
        this.score += Math.round((br.type === B_HARD ? 25 : 12) * mult);
        this.spawnParticles(bx, by, br.color, br.type === B_TNT ? 14 : 4);

        if (br.type === B_TNT) {
          this.sfx.boom();
          this.shake = Math.min(10, this.shake + 6);
          this.spawnRing(bx, by, CELL * 3.4, '#ff922b');
          this.spawnPopup(bx, by, '💥 爆破!', '#fde047');
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              if (dr === 0 && dc === 0) continue;
              this.hitBrick(r + dr, c + dc, true);
            }
          }
        } else {
          this.sfx.brick(this.combo);
          this.maybeDropCapsule(bx, by);
        }
      } else {
        this.sfx.brick(this.combo);
        this.spawnParticles(bx, by, '#fef08a', 3);
      }
    }

    advanceStage() {
      this.sfx.clearStage();
      const stageBonus = 600 * this.stage;
      this.score += stageBonus;
      // 过关时炸碎所有残留钢墙作视觉礼花
      for (let i = 0; i < this.grid.length; i++) {
        const b = this.grid[i];
        if (b && b.type === B_STEEL && Math.random() < 0.35) {
          this.spawnParticles(GRID_X + b.c * CELL + CELL * 0.5, GRID_Y + b.r * CELL + CELL * 0.5, '#fde047', 2);
        }
      }
      this.stage += 1;
      if (this.stage % 2 === 1 && this.lives < 5) {
        this.lives += 1;
        this.spawnPopup(W * 0.5, H * 0.52, '♥ 生命 +1 & 过关 +' + stageBonus, '#4ade80');
      } else {
        this.spawnPopup(W * 0.5, H * 0.52, '✨ 过关奖励 +' + stageBonus, '#fde047');
      }
      this.loadStage(this.stage, true);
    }

    endRun() {
      if (this.state === 'over') return;
      this.state = 'over';
      this.clearInputState();
      if (this.dom.pauseModal) this.dom.pauseModal.classList.add('hidden');
      if (this.dom.btnPause) {
        this.dom.btnPause.textContent = '⏸';
        this.dom.btnPause.classList.remove('is-active');
      }
      this.sfx.loseLife();

      this.dom.resScore.textContent = this.score.toLocaleString();
      this.dom.resStage.textContent = String(this.stage);
      this.dom.resBricks.textContent = this.bricksBroken.toLocaleString();
      this.dom.resCombo.textContent = String(this.maxCombo);
      this.dom.naigaiBanner.classList.add('hidden');
      this.dom.naigaiBanner.classList.remove('is-muted');

      const store = window.PlayroomStore;
      const submitFn = store && (typeof store.submitScore === 'function' ? store.submitScore : (typeof store.recordScore === 'function' ? store.recordScore : null));
      if (submitFn) {
        try {
          const res = submitFn.call(store, GAME_ID, this.score, {
            stage: this.stage,
            bricks: this.bricksBroken,
            maxCombo: this.maxCombo
          });
          const coinInfo = res && res.coins ? res.coins : null;
          const earned = coinInfo && coinInfo.earned ? coinInfo.earned : 0;
          if (earned > 0) {
            const pbNote = coinInfo.pbBonus > 0 ? '（含破纪录奖励）' : '';
            this.dom.naigaiBanner.textContent = '🪙 本局获得 +' + earned + ' 奶盖币' + pbNote;
            this.dom.naigaiBanner.classList.remove('hidden');
          } else if (coinInfo && coinInfo.reason) {
            const reasonMap = {
              cooldown: '🪙 奶盖币结算冷却中，稍后再试即可领取',
              daily_cap: '🪙 今日奶盖币已达上限，明天继续赚币',
              game_daily_cap: '🪙 本游戏今日奶盖币已达上限，换款游戏也能继续赚币',
              below_min_score: '🪙 本局得分未达奶盖币发放门槛，再接再厉'
            };
            const msg = reasonMap[coinInfo.reason];
            if (msg) {
              this.dom.naigaiBanner.textContent = msg;
              this.dom.naigaiBanner.classList.add('is-muted');
              this.dom.naigaiBanner.classList.remove('hidden');
            }
          }
        } catch (_) {}
      }
      this.dom.overModal.classList.remove('hidden');
    }

    update(dt) {
      this.elapsed += dt;
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 28);
      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) this.dom.stageBanner.classList.add('hidden');
      }

      // 粒子与光环始终更新
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const rg = this.rings[i];
        rg.life -= dt;
        rg.r = rg.maxR * (1 - Math.max(0, rg.life / rg.maxLife));
        if (rg.life <= 0) this.rings.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        this.popups[i].y -= 34 * dt;
        this.popups[i].life -= dt;
        if (this.popups[i].life <= 0) this.popups.splice(i, 1);
      }

      if (this.state !== 'playing') return;

      // 连击衰减
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      // Buff 倒计时
      Object.keys(this.buffs).forEach((k) => {
        if (this.buffs[k] > 0) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
      });
      const targetW = this.buffs.wide > 0 ? WIDE_PADDLE_W : BASE_PADDLE_W;
      this.paddleW += (targetW - this.paddleW) * Math.min(1, dt * 10);

      // 键盘控制挡板
      if (this.keys.left) this.paddleTargetX -= 560 * dt;
      if (this.keys.right) this.paddleTargetX += 560 * dt;
      this.paddleTargetX = Math.max(this.paddleW * 0.5 + 6, Math.min(W - this.paddleW * 0.5 - 6, this.paddleTargetX));
      const prevPX = this.paddleX;
      this.paddleX += (this.paddleTargetX - this.paddleX) * Math.min(1, dt * 24);
      const pVel = (this.paddleX - prevPX) / Math.max(0.001, dt);
      this.paddleTilt = Math.max(-0.22, Math.min(0.22, pVel * 0.00035));

      // 双联激光炮自动开火
      if (this.buffs.laser > 0) {
        this.laserCd -= dt;
        if (this.laserCd <= 0) {
          this.laserCd = 0.34;
          const half = this.paddleW * 0.44;
          this.lasers.push({ x: this.paddleX - half, y: PADDLE_Y - 12 });
          this.lasers.push({ x: this.paddleX + half, y: PADDLE_Y - 12 });
          this.sfx.laser();
        }
      }

      // 更新激光束
      for (let i = this.lasers.length - 1; i >= 0; i--) {
        const lz = this.lasers[i];
        lz.y -= 780 * dt;
        if (lz.y < 10) {
          this.lasers.splice(i, 1);
          continue;
        }
        const c = Math.floor((lz.x - GRID_X) / CELL);
        const r = Math.floor((lz.y - GRID_Y) / CELL);
        if (r >= 0 && r < ROWS && c >= 0 && c < COLS && this.grid[r * COLS + c]) {
          this.hitBrick(r, c, false);
          this.lasers.splice(i, 1);
        }
      }

      // 更新掉落胶囊
      for (let i = this.capsules.length - 1; i >= 0; i--) {
        const cap = this.capsules[i];
        cap.y += cap.vy * dt;
        if (cap.y > H + 20) {
          this.capsules.splice(i, 1);
          continue;
        }
        if (
          Math.abs(cap.y - PADDLE_Y) < PADDLE_H * 0.5 + 13 &&
          Math.abs(cap.x - this.paddleX) < this.paddleW * 0.5 + 16
        ) {
          this.applyCapsule(cap);
          this.capsules.splice(i, 1);
        }
      }

      // 砖块受击闪光衰减
      for (let i = 0; i < this.grid.length; i++) {
        const br = this.grid[i];
        if (br && br.flash > 0) br.flash = Math.max(0, br.flash - dt * 8);
      }

      // 子步进物理模拟（O(1) 网格查表，支持 36 球满屏狂轰不穿墙）
      const sdt = dt / SUBSTEPS;
      const isFire = this.buffs.fire > 0;

      for (let s = 0; s < SUBSTEPS; s++) {
        for (let i = this.balls.length - 1; i >= 0; i--) {
          const b = this.balls[i];
          if (b.stuck) {
            b.x = this.paddleX + b.stuckOffset;
            b.y = PADDLE_Y - PADDLE_H * 0.5 - BALL_R - 1;
            continue;
          }

          b.x += b.vx * sdt;
          b.y += b.vy * sdt;

          // 左右顶墙反弹
          let wallHit = false;
          if (b.x - BALL_R < 4) { b.x = 4 + BALL_R; b.vx = Math.abs(b.vx); wallHit = true; }
          if (b.x + BALL_R > W - 4) { b.x = W - 4 - BALL_R; b.vx = -Math.abs(b.vx); wallHit = true; }
          if (b.y - BALL_R < 4) { b.y = 4 + BALL_R; b.vy = Math.abs(b.vy); wallHit = true; }
          if (wallHit && this.destructibleLeft > 0 && this.destructibleLeft <= 5) {
            b.noBrickHits = (b.noBrickHits || 0) + 1;
            if (b.noBrickHits >= 6) this.nudgeStuckBall(b);
          }

          // 底部挡板碰撞
          if (
            b.vy > 0 &&
            b.y + BALL_R >= PADDLE_Y - PADDLE_H * 0.5 &&
            b.y - BALL_R <= PADDLE_Y + PADDLE_H * 0.5 &&
            b.x + BALL_R >= this.paddleX - this.paddleW * 0.5 &&
            b.x - BALL_R <= this.paddleX + this.paddleW * 0.5
          ) {
            const offset = b.x - this.paddleX;
            if (this.buffs.magnet > 0) {
              b.stuck = true;
              b.stuckOffset = Math.max(-this.paddleW * 0.42, Math.min(this.paddleW * 0.42, offset));
              b.vx = 0; b.vy = 0;
              this.sfx.paddle();
              continue;
            }
            const hitRatio = Math.max(-1, Math.min(1, offset / (this.paddleW * 0.5)));
            const bounceAngle = -Math.PI * 0.5 + hitRatio * 1.08;
            b.y = PADDLE_Y - PADDLE_H * 0.5 - BALL_R - 0.5;
            b.vx = Math.cos(bounceAngle) * b.speed;
            b.vy = Math.sin(bounceAngle) * b.speed;
            if (this.destructibleLeft > 0 && this.destructibleLeft <= 5) {
              b.noBrickHits = (b.noBrickHits || 0) + 1;
              if (b.noBrickHits >= 6) this.nudgeStuckBall(b);
            }
            this.sfx.paddle();
            this.spawnParticles(b.x, PADDLE_Y - PADDLE_H * 0.5, '#fde047', 4);
            continue;
          }

          // O(1) 周边网格微砖碰撞检测
          const cMin = Math.max(0, Math.floor((b.x - BALL_R - GRID_X) / CELL));
          const cMax = Math.min(COLS - 1, Math.floor((b.x + BALL_R - GRID_X) / CELL));
          const rMin = Math.max(0, Math.floor((b.y - BALL_R - GRID_Y) / CELL));
          const rMax = Math.min(ROWS - 1, Math.floor((b.y + BALL_R - GRID_Y) / CELL));

          let bounced = false;
          for (let r = rMin; r <= rMax && !bounced; r++) {
            for (let c = cMin; c <= cMax && !bounced; c++) {
              const br = this.grid[r * COLS + c];
              if (!br) continue;
              const rx = GRID_X + c * CELL + GAP * 0.5;
              const ry = GRID_Y + r * CELL + GAP * 0.5;
              const rw = CELL - GAP;
              const rh = CELL - GAP;

              const cx = Math.max(rx, Math.min(b.x, rx + rw));
              const cy = Math.max(ry, Math.min(b.y, ry + rh));
              const dx = b.x - cx;
              const dy = b.y - cy;
              const distSq = dx * dx + dy * dy;

              if (distSq <= BALL_R * BALL_R) {
                const isSteel = br.type === B_STEEL;
                const shouldBounce = !isFire || isSteel;
                if (shouldBounce) {
                  if (Math.abs(dx) > Math.abs(dy)) {
                    b.x = dx > 0 ? rx + rw + BALL_R + 0.4 : rx - BALL_R - 0.4;
                    b.vx = dx > 0 ? Math.abs(b.vx) : -Math.abs(b.vx);
                  } else {
                    b.y = dy > 0 ? ry + rh + BALL_R + 0.4 : ry - BALL_R - 0.4;
                    b.vy = dy > 0 ? Math.abs(b.vy) : -Math.abs(b.vy);
                  }
                  bounced = true;
                }
                this.hitBrick(r, c, false);
                if (!isSteel) {
                  b.noBrickHits = 0;
                } else if (this.destructibleLeft > 0 && this.destructibleLeft <= 5) {
                  b.noBrickHits = (b.noBrickHits || 0) + 1;
                  if (b.noBrickHits >= 6) this.nudgeStuckBall(b);
                }
              }
            }
          }

          // 保持恒定速度并防止纯水平卡死
          const spd = Math.hypot(b.vx, b.vy) || b.speed;
          b.vx = (b.vx / spd) * b.speed;
          b.vy = (b.vy / spd) * b.speed;
          const minVy = b.speed * 0.22;
          if (Math.abs(b.vy) < minVy) {
            b.vy = (b.vy >= 0 ? 1 : -1) * minVy;
            const rem = Math.sqrt(Math.max(1, b.speed * b.speed - b.vy * b.vy));
            b.vx = (b.vx >= 0 ? 1 : -1) * rem;
          }

          // 掉落底洞
          if (b.y - BALL_R > H + 12) {
            this.balls.splice(i, 1);
          }
        }
      }

      // 拖尾记录
      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i];
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 7) b.trail.shift();
      }

      // 检查所有球掉落
      if (this.balls.length === 0) {
        this.lives -= 1;
        this.combo = 0;
        this.buffs = { fire: 0, wide: 0, laser: 0, magnet: 0 };
        if (this.lives <= 0) {
          this.endRun();
          return;
        }
        this.sfx.loseLife();
        this.spawnBallOnPaddle(0);
      }

      // 检查清空所有可碎微砖 -> 下一关
      if (this.destructibleLeft <= 0) {
        this.advanceStage();
      }

      this.syncHud();
    }

    syncHud() {
      const cache = this._hudCache;
      const stageStr = String(this.stage);
      if (cache.stage !== stageStr) {
        cache.stage = stageStr;
        this.dom.hudStage.textContent = stageStr;
      }
      const scoreStr = this.score.toLocaleString();
      if (cache.score !== scoreStr) {
        cache.score = scoreStr;
        this.dom.hudScore.textContent = scoreStr;
      }
      const leftStr = String(this.destructibleLeft);
      if (cache.left !== leftStr) {
        cache.left = leftStr;
        this.dom.hudLeft.textContent = leftStr;
      }
      const livesStr = '♥'.repeat(Math.max(0, this.lives)) || '—';
      if (cache.lives !== livesStr) {
        cache.lives = livesStr;
        this.dom.hudLives.textContent = livesStr;
      }

      const showCombo = this.combo >= 8;
      if (showCombo) {
        const comboText = '🔥 x' + this.combo + ' 碎砖连击';
        if (cache.comboText !== comboText) {
          cache.comboText = comboText;
          this.dom.comboBadge.textContent = comboText;
        }
      }
      if (cache.comboVisible !== showCombo) {
        cache.comboVisible = showCombo;
        this.dom.comboBadge.classList.toggle('hidden', !showCombo);
      }

      const chips = [];
      if (this.buffs.fire > 0) chips.push('<span class="buff-chip">🔥 烈焰 ' + this.buffs.fire.toFixed(1) + 's</span>');
      if (this.buffs.wide > 0) chips.push('<span class="buff-chip">↔ 加宽 ' + this.buffs.wide.toFixed(1) + 's</span>');
      if (this.buffs.laser > 0) chips.push('<span class="buff-chip">⚡ 激光 ' + this.buffs.laser.toFixed(1) + 's</span>');
      if (this.buffs.magnet > 0) chips.push('<span class="buff-chip">🧲 磁力 ' + this.buffs.magnet.toFixed(1) + 's</span>');
      const buffHtml = chips.join('');
      const showBuff = chips.length > 0;
      if (showBuff && cache.buffHtml !== buffHtml) {
        cache.buffHtml = buffHtml;
        this.dom.buffBar.innerHTML = buffHtml;
      } else if (!showBuff && cache.buffHtml !== '') {
        cache.buffHtml = '';
        this.dom.buffBar.innerHTML = '';
      }
      if (cache.buffVisible !== showBuff) {
        cache.buffVisible = showBuff;
        this.dom.buffBar.classList.toggle('hidden', !showBuff);
      }
    }

    drawNaiwaOnPaddle(ctx) {
      ctx.save();
      ctx.translate(this.paddleX, PADDLE_Y + 24);
      ctx.rotate(this.paddleTilt);
      ctx.scale(0.52, 0.52);

      // 下垂小手与深棕指尖
      ctx.fillStyle = '#C88218';
      ctx.strokeStyle = '#7A490A';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-20, -4);
      ctx.bezierCurveTo(-31, 2, -33, 18, -28, 27);
      ctx.bezierCurveTo(-25, 31, -22, 29, -21, 25);
      ctx.bezierCurveTo(-20, 18, -19, 10, -17, 4);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(20, -4);
      ctx.bezierCurveTo(31, 2, 33, 18, 28, 27);
      ctx.bezierCurveTo(25, 31, 22, 29, 21, 25);
      ctx.bezierCurveTo(20, 18, 19, 10, 17, 4);
      ctx.closePath(); ctx.fill(); ctx.stroke();

      // 标志性原版梨形无脖暖黄躯干
      const bodyGrad = ctx.createLinearGradient(-15, -38, 15, 36);
      bodyGrad.addColorStop(0, '#FFE666');
      bodyGrad.addColorStop(0.55, '#FFC72C');
      bodyGrad.addColorStop(1, '#E59816');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#8A530B';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -38);
      ctx.bezierCurveTo(11, -38, 14, -26, 17, -15);
      ctx.bezierCurveTo(22, -4, 29, 6, 28, 20);
      ctx.bezierCurveTo(27, 32, 16, 38, 0, 38);
      ctx.bezierCurveTo(-16, 38 - 0, -27, 32, -28, 20);
      ctx.bezierCurveTo(-29, 6, -22, -4, -17, -15);
      ctx.bezierCurveTo(-14, -26, -11, -38, 0, -38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 奶白圆润大肚皮
      ctx.fillStyle = '#FFF7E0';
      ctx.beginPath();
      ctx.ellipse(0, 11, 20.5, 17.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 宽距绿圈圆眼 + 黑瞳 + 高光
      [-8.5, 8.5].forEach((ex) => {
        ctx.fillStyle = '#5CB85C';
        ctx.beginPath(); ctx.arc(ex, -26, 4.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#141814';
        ctx.beginPath(); ctx.arc(ex, -26, 2.7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath(); ctx.arc(ex - 1.2, -27.2, 1.1, 0, Math.PI * 2); ctx.fill();
      });

      ctx.strokeStyle = '#7A4A10';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-5.5, -19.5);
      ctx.quadraticCurveTo(0, -17, 5.5, -19.5);
      ctx.stroke();

      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.save();
      ctx.clearRect(0, 0, W, H);

      if (this.shake > 0.1) {
        ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      }

      // 1. 暗夜赛博底色 + 霓虹雷达网格（对齐坦克动荡 & 霓虹弹珠台）
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#09061f');
      bg.addColorStop(0.55, '#0c0829');
      bg.addColorStop(1, '#14082b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // 柔和青/粉霓虹环境光晕
      const gCyan = ctx.createRadialGradient(W * 0.25, H * 0.35, 10, W * 0.25, H * 0.35, 240);
      gCyan.addColorStop(0, 'rgba(0, 240, 255, 0.11)');
      gCyan.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = gCyan;
      ctx.fillRect(0, 0, W, H);

      const gPink = ctx.createRadialGradient(W * 0.75, H * 0.42, 10, W * 0.75, H * 0.42, 240);
      gPink.addColorStop(0, 'rgba(255, 46, 147, 0.11)');
      gPink.addColorStop(1, 'rgba(255, 46, 147, 0)');
      ctx.fillStyle = gPink;
      ctx.fillRect(0, 0, W, H);

      // 霓虹网格线
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.065)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = 30; gx < W; gx += 30) { ctx.moveTo(gx, 0); ctx.lineTo(gx, H); }
      for (let gy = 30; gy < H; gy += 30) { ctx.moveTo(0, gy); ctx.lineTo(W, gy); }
      ctx.stroke();

      // 2. 渲染霓虹玻璃微砖阵列（深核+发光边，60帧丝滑不卡顿）
      const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * 8);
      const highlightLast = this.destructibleLeft > 0 && this.destructibleLeft <= 8;

      for (let i = 0; i < this.grid.length; i++) {
        const br = this.grid[i];
        if (!br) continue;
        const x = GRID_X + br.c * CELL + GAP * 0.5;
        const y = GRID_Y + br.r * CELL + GAP * 0.5;
        const sz = CELL - GAP;

        if (br.type === B_STEEL) {
          // 霓虹激光钢墙：深紫黑芯 + 电光青发光边 + 白色内核高光
          ctx.fillStyle = br.flash > 0 ? '#9be8ff' : '#131b3d';
          ctx.fillRect(x, y, sz, sz);
          ctx.strokeStyle = br.flash > 0 ? '#ffffff' : '#00f0ff';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(x + 0.7, y + 0.7, sz - 1.4, sz - 1.4);
          ctx.fillStyle = 'rgba(224, 249, 255, 0.55)';
          ctx.fillRect(x + 3, y + 3, sz - 6, 2);
        } else {
          // 霓虹微砖：半透明暗核 + 锐利亮彩霓虹外框
          ctx.fillStyle = br.flash > 0 ? '#ffffff' : '#120d2e';
          ctx.fillRect(x, y, sz, sz);
          ctx.fillStyle = br.color;
          ctx.globalAlpha = br.flash > 0 ? 1 : 0.36;
          ctx.fillRect(x + 1, y + 1, sz - 2, sz - 2);
          ctx.globalAlpha = 1;

          ctx.strokeStyle = br.flash > 0 ? '#ffffff' : br.color;
          ctx.lineWidth = 1.35;
          ctx.strokeRect(x + 0.7, y + 0.7, sz - 1.4, sz - 1.4);

          if (br.type === B_HARD && br.hp >= 2) {
            ctx.strokeStyle = '#ffd43b';
            ctx.lineWidth = 1.6;
            ctx.strokeRect(x + 2, y + 2, sz - 4, sz - 4);
          } else if (br.type === B_TNT) {
            ctx.fillStyle = '#ff7a2f';
            ctx.fillRect(x + 2, y + 2, sz - 4, sz - 4);
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(x + 4, y + 4, sz - 8, sz - 8);
          }

          if (highlightLast) {
            ctx.strokeStyle = 'rgba(255, 212, 59,' + pulse.toFixed(2) + ')';
            ctx.lineWidth = 1.8;
            ctx.strokeRect(x - 1, y - 1, sz + 2, sz + 2);
          }
        }
      }

      // 3. 双联霓虹激光束（多层叠加光带替代阴影模糊）
      ctx.save();
      for (let i = 0; i < this.lasers.length; i++) {
        const lz = this.lasers[i];
        ctx.fillStyle = 'rgba(255, 46, 147, 0.28)';
        ctx.fillRect(lz.x - 5.5, lz.y - 15, 11, 24);
        ctx.fillStyle = '#ff2e93';
        ctx.fillRect(lz.x - 2.5, lz.y - 12, 5, 18);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(lz.x - 1, lz.y - 10, 2, 14);
      }
      ctx.restore();

      // 4. 霓虹发光掉落胶囊（外圈低透明光环 + 兼容圆角路径）
      for (let i = 0; i < this.capsules.length; i++) {
        const cap = this.capsules[i];
        ctx.save();
        drawRoundedRect(ctx, cap.x - 20, cap.y - 10, 40, 20, 10);
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = cap.type.color;
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#0e1030';
        ctx.fill();
        ctx.strokeStyle = cap.type.color;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 11px Consolas, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cap.type.label, cap.x, cap.y + 0.5);
        ctx.restore();
      }

      // 5. 霓虹光管能量挡板（三层叠加光带保留赛博霓虹质感）
      ctx.save();
      const pLeft = this.paddleX - this.paddleW * 0.5;
      const pRight = this.paddleX + this.paddleW * 0.5;
      const glowCol = this.buffs.magnet > 0 ? '#ffd43b' : (this.buffs.laser > 0 ? '#ff2e93' : '#00f0ff');
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.24;
      ctx.strokeStyle = glowCol;
      ctx.lineWidth = PADDLE_H + 10;
      ctx.beginPath();
      ctx.moveTo(pLeft + 8, PADDLE_Y);
      ctx.lineTo(pRight - 8, PADDLE_Y);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.strokeStyle = glowCol;
      ctx.lineWidth = PADDLE_H;
      ctx.beginPath();
      ctx.moveTo(pLeft + 8, PADDLE_Y);
      ctx.lineTo(pRight - 8, PADDLE_Y);
      ctx.stroke();

      // 白炽核心激光条
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pLeft + 10, PADDLE_Y);
      ctx.lineTo(pRight - 10, PADDLE_Y);
      ctx.stroke();

      // 两侧霓虹洋红推进端帽
      ctx.fillStyle = '#ff2e93';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      [pLeft + 6, pRight - 6].forEach((ex) => {
        ctx.beginPath();
        ctx.arc(ex, PADDLE_Y, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      if (this.buffs.laser > 0) {
        ctx.fillStyle = '#ff2e93';
        ctx.fillRect(pLeft + 4, PADDLE_Y - 12, 4, 7);
        ctx.fillRect(pRight - 8, PADDLE_Y - 12, 4, 7);
      }
      ctx.restore();

      // 6. 霓虹等离子弹球与彗星拖尾（预烘焙 32x32 离屏光晕贴图）
      const isFire = this.buffs.fire > 0;
      const ballGlow = isFire ? this.ballGlowFire : this.ballGlowCyan;
      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i];
        for (let t = 0; t < b.trail.length; t++) {
          const tr = b.trail[t];
          const a = ((t + 1) / b.trail.length) * 0.42;
          ctx.fillStyle = isFire ? ('rgba(255,122,47,' + a + ')') : ('rgba(0,240,255,' + a + ')');
          ctx.beginPath();
          ctx.arc(tr.x, tr.y, BALL_R * (0.4 + 0.58 * (t / b.trail.length)), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.drawImage(ballGlow, b.x - 16, b.y - 16, 32, 32);
        ctx.fillStyle = isFire ? '#ff7a2f' : '#00f0ff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, BALL_R * 0.55, 0, Math.PI * 2);
        ctx.fill();

        if (b.stuck && this.state === 'playing') {
          ctx.font = '800 12px "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(103, 232, 249, 0.92)';
          ctx.fillText('点击或按空格发射', this.paddleX, PADDLE_Y - 26);
        }
      }

      // 冲击波光环
      for (let i = 0; i < this.rings.length; i++) {
        const rg = this.rings[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, rg.life / rg.maxLife) * 0.85;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 像素碎屑粒子
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      }
      ctx.globalAlpha = 1;

      // 飘字
      for (let i = 0; i < this.popups.length; i++) {
        const pp = this.popups[i];
        ctx.globalAlpha = Math.max(0, pp.life / pp.maxLife);
        ctx.font = '900 15px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();
    }

    loop(now) {
      this.rafId = null;
      if (document.hidden) return;
      const dt = Math.min(0.033, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new PixelSmashGame();
  });
})();
