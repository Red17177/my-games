(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

  /**
   * 合作打 Boss 模式专属巨型战场（BossArenaMap）
   * - 22 x 14 战术网格（约标准迷宫 4 倍面积），自带摄像机视口参数
   * - 左侧：联军集结与出生掩体区
   * - 中部：三条宽阔攻防走廊 + 实心装甲掩体块（cover）+ 战术掩护墙（bastion）
   * - 右侧：大型 Boss 核心祭坛与侧翼兜圈掩护墙
   * - 完全兼容 TT.Maze 接口（walls / cells / findPath / findPathWorld / getSpawnPoints / getRandomOpenPoint），
   *   确保现有物理、反弹子弹、追踪导弹与小地图无需修改即可直接运行。
   */
  class BossArenaMap {
    constructor(options) {
      const defaults = (TT.Config && TT.Config.COOP_BOSS && TT.Config.COOP_BOSS.MAP) || {
        cols: 22,
        rows: 14,
        cellSize: 84,
        wallThickness: 10,
        viewportWidth: 1040,
        viewportHeight: 660
      };
      const cfg = Object.assign({}, defaults, options || {});

      this.isBossArena = true;
      this.name = cfg.name || 'NEO-CITADEL // 巨型要塞';
      this.difficulty = cfg.difficulty || 'normal';

      this.cols = cfg.cols;
      this.rows = cfg.rows;
      this.cellSize = cfg.cellSize;
      this.wallThickness = cfg.wallThickness;
      this.pad = Math.ceil(this.wallThickness / 2);
      this.width = this.cols * this.cellSize + this.pad * 2;
      this.height = this.rows * this.cellSize + this.pad * 2;

      // 摄像机视口尺寸（宽广战术视野，同时小于整张大地图以启用平滑跟随）
      this.viewportWidth = Math.min(this.width, cfg.viewportWidth || 1040);
      this.viewportHeight = Math.min(this.height, cfg.viewportHeight || 660);

      this.seed = cfg.seed != null ? cfg.seed : Math.floor(Math.random() * 0x7fffffff);
      this.rng = TT.createRng ? TT.createRng(this.seed) : Math.random;

      this.cells = [];
      this.walls = [];
      this.coverBlocks = [];
      this.shieldWalls = [];
      this.zones = null;
      this.bossSpawn = null;
      this.playerSpawns = [];
      this.supplyPoints = [];

      this._buildLayout();
      this._buildWallRects();
      this._buildTacticalMetadata();
    }

    _buildLayout() {
      // 1. 初始化全开放网格（仅外圈封闭），后续按战术设计精准放置掩体与掩护墙
      this.cells = [];
      for (let r = 0; r < this.rows; r++) {
        const row = [];
        for (let c = 0; c < this.cols; c++) {
          row.push({
            top: r === 0,
            right: c === this.cols - 1,
            bottom: r === this.rows - 1,
            left: c === 0,
            blocked: false
          });
        }
        this.cells.push(row);
      }

      // 2. 放置实心战术掩体块（占用整个网格单元，用于重型防弹掩体与绕柱走位）
      //    对称分布在左中前线、中场三路走廊以及 Boss 祭坛前门两侧
      const coverCells = [
        // 联军前沿半掩体柱
        { c: 4, r: 3 },
        { c: 4, r: 10 },
        // 中场上下翼重型装甲掩体（2格横向掩体，适合卡视角与反弹射击）
        { c: 8, r: 2 },
        { c: 9, r: 2 },
        { c: 8, r: 11 },
        { c: 9, r: 11 },
        // 中央推进走廊交错掩体堡垒
        { c: 7, r: 6 },
        { c: 7, r: 7 },
        { c: 12, r: 4 },
        { c: 12, r: 9 },
        // Boss 祭坛外围双门柱掩体
        { c: 15, r: 3 },
        { c: 15, r: 10 },
        // Boss 祭坛后方侧翼避弹柱
        { c: 19, r: 2 },
        { c: 19, r: 11 }
      ];

      for (let i = 0; i < coverCells.length; i++) {
        const b = coverCells[i];
        this._markBlockedCell(b.c, b.r);
      }

      // 3. 放置薄型战术掩护墙（沿网格边线布置，提供 L 型掩护、斜向反弹面与防弹胸墙）
      //    hSeg(r, cStart, cEnd): 在第 r 行上边线，从列 cStart 到 cEnd（含）加水平掩护墙
      //    vSeg(c, rStart, rEnd): 在第 c 列左边线，从行 rStart 到 rEnd（含）加垂直掩护墙
      const hShields = [
        // 联军出生区前方防护胸墙
        { r: 5, c1: 2, c2: 3 },
        { r: 9, c1: 2, c2: 3 },
        // 中场中央高地上下掩护墙
        { r: 5, c1: 9, c2: 10 },
        { r: 9, c1: 9, c2: 10 },
        // 上下侧翼包抄通道折返墙
        { r: 2, c1: 12, c2: 13 },
        { r: 12, c1: 12, c2: 13 },
        // Boss 祭坛南北护盾墙
        { r: 4, c1: 17, c2: 18 },
        { r: 10, c1: 17, c2: 18 }
      ];

      const vShields = [
        // 出生区前哨挡弹墙（留出中路与上下宽敞出口）
        { c: 3, r1: 5, r2: 8 },
        // 中场推进挡板
        { c: 6, r1: 1, r2: 2 },
        { c: 6, r1: 11, r2: 12 },
        { c: 10, r1: 6, r2: 7 },
        { c: 14, r1: 5, r2: 8 },
        // Boss 祭坛侧后方反击掩体墙
        { c: 17, r1: 2, r2: 3 },
        { c: 17, r1: 10, r2: 11 }
      ];

      for (let i = 0; i < hShields.length; i++) {
        const s = hShields[i];
        for (let c = s.c1; c <= s.c2; c++) {
          this._addHorizontalEdgeWall(s.r, c);
        }
      }

      for (let i = 0; i < vShields.length; i++) {
        const s = vShields[i];
        for (let r = s.r1; r <= s.r2; r++) {
          this._addVerticalEdgeWall(s.c, r);
        }
      }
    }

    _markBlockedCell(c, r) {
      if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return;
      const cell = this.cells[r][c];
      cell.blocked = true;
      cell.top = true;
      cell.right = true;
      cell.bottom = true;
      cell.left = true;

      if (r > 0) this.cells[r - 1][c].bottom = true;
      if (r < this.rows - 1) this.cells[r + 1][c].top = true;
      if (c > 0) this.cells[r][c - 1].right = true;
      if (c < this.cols - 1) this.cells[r][c + 1].left = true;
    }

    _addHorizontalEdgeWall(r, c) {
      if (r <= 0 || r >= this.rows || c < 0 || c >= this.cols) return;
      this.cells[r][c].top = true;
      this.cells[r - 1][c].bottom = true;
    }

    _addVerticalEdgeWall(c, r) {
      if (c <= 0 || c >= this.cols || r < 0 || r >= this.rows) return;
      this.cells[r][c].left = true;
      this.cells[r][c - 1].right = true;
    }

    _buildWallRects() {
      const walls = [];
      const coverBlocks = [];
      const shieldWalls = [];
      const cs = this.cellSize;
      const t = this.wallThickness;
      const halfT = t / 2;
      const pad = this.pad;

      // 1. 外圈封闭围墙（4 条连续矩形边框）
      const borderTop = { x: 0, y: 0, w: this.width, h: t, orientation: 'h', isBorder: true, kind: 'border' };
      const borderBottom = {
        x: 0,
        y: this.height - t,
        w: this.width,
        h: t,
        orientation: 'h',
        isBorder: true,
        kind: 'border'
      };
      const borderLeft = { x: 0, y: 0, w: t, h: this.height, orientation: 'v', isBorder: true, kind: 'border' };
      const borderRight = {
        x: this.width - t,
        y: 0,
        w: t,
        h: this.height,
        orientation: 'v',
        isBorder: true,
        kind: 'border'
      };
      walls.push(borderTop, borderBottom, borderLeft, borderRight);

      // 2. 合并相邻实心掩体块为整块装甲掩体 AABB（无内部接缝，镜面反弹平滑精准）
      const visitedBlock = [];
      for (let r = 0; r < this.rows; r++) {
        visitedBlock.push(new Uint8Array(this.cols));
      }

      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          if (!this.cells[r][c].blocked || visitedBlock[r][c]) continue;

          // 向右尽量扩展同宽矩形
          let maxC = c;
          while (maxC + 1 < this.cols && this.cells[r][maxC + 1].blocked && !visitedBlock[r][maxC + 1]) {
            maxC++;
          }

          // 向下尽量扩展同宽度矩形
          let maxR = r;
          let canExtendDown = true;
          while (canExtendDown && maxR + 1 < this.rows) {
            for (let cc = c; cc <= maxC; cc++) {
              if (!this.cells[maxR + 1][cc].blocked || visitedBlock[maxR + 1][cc]) {
                canExtendDown = false;
                break;
              }
            }
            if (canExtendDown) maxR++;
          }

          for (let rr = r; rr <= maxR; rr++) {
            for (let cc = c; cc <= maxC; cc++) {
              visitedBlock[rr][cc] = 1;
            }
          }

          // 略微内缩 6px，让走廊两侧通行空间更舒展，视觉上更有独立装甲掩体块质感
          const inset = 6;
          const rect = {
            x: pad + c * cs + inset,
            y: pad + r * cs + inset,
            w: (maxC - c + 1) * cs - inset * 2,
            h: (maxR - r + 1) * cs - inset * 2,
            orientation: maxC - c >= maxR - r ? 'h' : 'v',
            isBorder: false,
            kind: 'cover',
            colStart: c,
            rowStart: r,
            colSpan: maxC - c + 1,
            rowSpan: maxR - r + 1
          };
          coverBlocks.push(rect);
          walls.push(rect);
        }
      }

      // 3. 合并非掩体块产生的内部战术掩护墙（水平边）
      for (let r = 1; r < this.rows; r++) {
        let runStart = -1;
        for (let c = 0; c <= this.cols; c++) {
          let hasEdge = false;
          if (c < this.cols) {
            const topBlocked = this.cells[r - 1][c].blocked;
            const botBlocked = this.cells[r][c].blocked;
            hasEdge = this.cells[r][c].top && !topBlocked && !botBlocked;
          }
          if (hasEdge && runStart === -1) {
            runStart = c;
          } else if (!hasEdge && runStart !== -1) {
            const runEnd = c - 1;
            const rect = {
              x: pad + runStart * cs - halfT,
              y: pad + r * cs - halfT,
              w: (runEnd - runStart + 1) * cs + t,
              h: t,
              orientation: 'h',
              isBorder: false,
              kind: 'bastion'
            };
            shieldWalls.push(rect);
            walls.push(rect);
            runStart = -1;
          }
        }
      }

      // 4. 合并非掩体块产生的内部战术掩护墙（垂直边）
      for (let c = 1; c < this.cols; c++) {
        let runStart = -1;
        for (let r = 0; r <= this.rows; r++) {
          let hasEdge = false;
          if (r < this.rows) {
            const leftBlocked = this.cells[r][c - 1].blocked;
            const rightBlocked = this.cells[r][c].blocked;
            hasEdge = this.cells[r][c].left && !leftBlocked && !rightBlocked;
          }
          if (hasEdge && runStart === -1) {
            runStart = r;
          } else if (!hasEdge && runStart !== -1) {
            const runEnd = r - 1;
            const rect = {
              x: pad + c * cs - halfT,
              y: pad + runStart * cs - halfT,
              w: t,
              h: (runEnd - runStart + 1) * cs + t,
              orientation: 'v',
              isBorder: false,
              kind: 'bastion'
            };
            shieldWalls.push(rect);
            walls.push(rect);
            runStart = -1;
          }
        }
      }

      this.coverBlocks = coverBlocks;
      this.shieldWalls = shieldWalls;
      this.walls = walls;
    }

    _buildTacticalMetadata() {
      const cs = this.cellSize;
      const pad = this.pad;

      this.zones = {
        staging: {
          x: pad,
          y: pad,
          w: 5 * cs,
          h: this.rows * cs,
          label: 'ALLIED STAGING // 联军阵地'
        },
        midfield: {
          x: pad + 5 * cs,
          y: pad,
          w: 11 * cs,
          h: this.rows * cs,
          label: 'CONTESTED COVER LINE // 战术掩体带'
        },
        bossChamber: {
          x: pad + 16 * cs,
          y: pad,
          w: (this.cols - 16) * cs,
          h: this.rows * cs,
          label: 'BOSS CORE // 终极巢穴'
        }
      };

      // Boss 核心出生祭坛（右侧开阔区中心，面朝左侧联军方向）
      const bossCol = 18;
      const bossRow = 6;
      this.bossSpawn = {
        x: pad + (bossCol + 0.5) * cs,
        y: pad + (bossRow + 1.0) * cs,
        angle: Math.PI,
        col: bossCol,
        row: bossRow,
        radius: 78
      };

      // 联军玩家出生点（左侧集结区，朝东面对战线）
      const spawnCoords = [
        { col: 1, row: 5, angle: 0 },
        { col: 1, row: 8, angle: 0 },
        { col: 2, row: 3, angle: 0 },
        { col: 2, row: 10, angle: 0 }
      ];
      this.playerSpawns = spawnCoords.map((s) => {
        const pt = this.cellToWorld(s.col, s.row);
        return { x: pt.x, y: pt.y, angle: s.angle, col: s.col, row: s.row };
      });

      // 战术武器补给点（分布在掩体后方和侧翼通道）
      const supplyCoords = [
        { col: 5, row: 6 },
        { col: 5, row: 7 },
        { col: 9, row: 4 },
        { col: 9, row: 9 },
        { col: 11, row: 1 },
        { col: 11, row: 12 },
        { col: 13, row: 6 },
        { col: 13, row: 7 },
        { col: 16, row: 1 },
        { col: 16, row: 12 },
        { col: 18, row: 4 },
        { col: 18, row: 9 }
      ];
      this.supplyPoints = supplyCoords
        .filter((pt) => !this.cells[pt.row][pt.col].blocked)
        .map((pt) => this.cellToWorld(pt.col, pt.row));
    }

    worldToCell(x, y) {
      const col = Math.floor((x - this.pad) / this.cellSize);
      const row = Math.floor((y - this.pad) / this.cellSize);
      return {
        col: Math.max(0, Math.min(this.cols - 1, col)),
        row: Math.max(0, Math.min(this.rows - 1, row))
      };
    }

    cellToWorld(col, row) {
      return {
        x: this.pad + (col + 0.5) * this.cellSize,
        y: this.pad + (row + 0.5) * this.cellSize
      };
    }

    getNeighbors(col, row) {
      const cell = this.cells[row][col];
      if (!cell || cell.blocked) return [];
      const list = [];
      if (!cell.top && row > 0 && !this.cells[row - 1][col].blocked) {
        list.push({ col: col, row: row - 1 });
      }
      if (!cell.right && col < this.cols - 1 && !this.cells[row][col + 1].blocked) {
        list.push({ col: col + 1, row: row });
      }
      if (!cell.bottom && row < this.rows - 1 && !this.cells[row + 1][col].blocked) {
        list.push({ col: col, row: row + 1 });
      }
      if (!cell.left && col > 0 && !this.cells[row][col - 1].blocked) {
        list.push({ col: col - 1, row: row });
      }
      return list;
    }

    computeDistanceMap(startCol, startRow) {
      const dist = [];
      for (let r = 0; r < this.rows; r++) {
        dist.push(new Array(this.cols).fill(Infinity));
      }
      if (this.cells[startRow][startCol].blocked) return dist;

      const queue = [{ col: startCol, row: startRow }];
      dist[startRow][startCol] = 0;
      let head = 0;

      while (head < queue.length) {
        const cur = queue[head++];
        const d = dist[cur.row][cur.col];
        const neighbors = this.getNeighbors(cur.col, cur.row);
        for (let i = 0; i < neighbors.length; i++) {
          const nb = neighbors[i];
          if (dist[nb.row][nb.col] === Infinity) {
            dist[nb.row][nb.col] = d + 1;
            queue.push(nb);
          }
        }
      }
      return dist;
    }

    findPath(startCol, startRow, goalCol, goalRow) {
      if (startCol === goalCol && startRow === goalRow) {
        return [{ col: startCol, row: startRow }];
      }
      if (this.cells[goalRow][goalCol].blocked) return null;

      const key = (c, r) => r * this.cols + c;
      const total = this.cols * this.rows;
      const gScore = new Float32Array(total);
      const fScore = new Float32Array(total);
      const cameFrom = new Int32Array(total);
      const closed = new Uint8Array(total);
      const inOpen = new Uint8Array(total);

      gScore.fill(Infinity);
      fScore.fill(Infinity);
      cameFrom.fill(-1);

      const startIdx = key(startCol, startRow);
      const goalIdx = key(goalCol, goalRow);

      gScore[startIdx] = 0;
      fScore[startIdx] = Math.abs(goalCol - startCol) + Math.abs(goalRow - startRow);

      const open = [startIdx];
      inOpen[startIdx] = 1;

      while (open.length > 0) {
        let bestPos = 0;
        let bestIdx = open[0];
        let bestF = fScore[bestIdx];
        for (let i = 1; i < open.length; i++) {
          const idx = open[i];
          if (fScore[idx] < bestF) {
            bestF = fScore[idx];
            bestIdx = idx;
            bestPos = i;
          }
        }

        if (bestIdx === goalIdx) {
          const path = [];
          let cur = goalIdx;
          while (cur !== -1) {
            path.push({ col: cur % this.cols, row: Math.floor(cur / this.cols) });
            cur = cameFrom[cur];
          }
          path.reverse();
          return path;
        }

        open.splice(bestPos, 1);
        inOpen[bestIdx] = 0;
        closed[bestIdx] = 1;

        const curC = bestIdx % this.cols;
        const curR = Math.floor(bestIdx / this.cols);
        const neighbors = this.getNeighbors(curC, curR);

        for (let i = 0; i < neighbors.length; i++) {
          const nb = neighbors[i];
          const nbIdx = key(nb.col, nb.row);
          if (closed[nbIdx]) continue;

          const tentativeG = gScore[bestIdx] + 1;
          if (tentativeG < gScore[nbIdx]) {
            cameFrom[nbIdx] = bestIdx;
            gScore[nbIdx] = tentativeG;
            fScore[nbIdx] = tentativeG + Math.abs(goalCol - nb.col) + Math.abs(goalRow - nb.row);
            if (!inOpen[nbIdx]) {
              open.push(nbIdx);
              inOpen[nbIdx] = 1;
            }
          }
        }
      }

      return null;
    }

    findPathWorld(x1, y1, x2, y2) {
      const start = this.worldToCell(x1, y1);
      const goal = this.worldToCell(x2, y2);
      const cellPath = this.findPath(start.col, start.row, goal.col, goal.row);
      if (!cellPath) return null;
      return cellPath.map((node) => this.cellToWorld(node.col, node.row));
    }

    // 返回合作模式玩家出生点（左侧集结区，朝东面对主战场与 Boss 祭坛）
    getSpawnPoints(count) {
      const out = [];
      for (let i = 0; i < count; i++) {
        const base = this.playerSpawns[i % this.playerSpawns.length];
        out.push({
          x: base.x,
          y: base.y,
          angle: base.angle,
          col: base.col,
          row: base.row
        });
      }
      return out;
    }

    // 优先在策划好的掩体战术补给点刷新武器箱，同时避开坦克与掩体
    getRandomOpenPoint(avoidPoints, minDist) {
      const minDistSq = (minDist || 0) * (minDist || 0);
      const isSafe = (pos) => {
        if (!avoidPoints || avoidPoints.length === 0) return true;
        for (let i = 0; i < avoidPoints.length; i++) {
          const dx = pos.x - avoidPoints[i].x;
          const dy = pos.y - avoidPoints[i].y;
          if (dx * dx + dy * dy < minDistSq) return false;
        }
        return true;
      };

      const preferred = this.supplyPoints.filter(isSafe);
      if (preferred.length > 0) {
        return preferred[Math.floor(Math.random() * preferred.length)];
      }

      const candidates = [];
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          if (this.cells[r][c].blocked) continue;
          const pos = this.cellToWorld(c, r);
          if (isSafe(pos)) candidates.push(pos);
        }
      }

      if (candidates.length === 0) {
        return this.cellToWorld(10, 6);
      }
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
  }

  TT.BossArenaMap = BossArenaMap;
  TT.createBossArenaMap = function (options) {
    return new BossArenaMap(options);
  };
})(window);
