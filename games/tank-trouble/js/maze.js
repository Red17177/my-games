(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

  // 确定性伪随机数生成器（Mulberry32），便于联机模式下仅通过 seed 同步同一张迷宫
  function createRng(seed) {
    let a = (seed >>> 0) || 1;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class Maze {
    constructor(options) {
      const preset = options || TT.Config.MAZE_SIZES.standard;
      this.cols = preset.cols;
      this.rows = preset.rows;
      this.cellSize = preset.cellSize;
      this.wallThickness = preset.wallThickness;
      this.extraOpenRatio = preset.extraOpenRatio != null ? preset.extraOpenRatio : 0.26;
      this.seed = preset.seed != null ? preset.seed : Math.floor(Math.random() * 0x7fffffff);
      this.rng = createRng(this.seed);

      // 墙体居中在网格线上，整体偏移 pad 确保所有墙都在 [0, width] x [0, height] 内
      this.pad = Math.ceil(this.wallThickness / 2);
      this.width = this.cols * this.cellSize + this.pad * 2;
      this.height = this.rows * this.cellSize + this.pad * 2;

      this.cells = [];
      this.walls = [];
      this._generate();
      this._buildWallRects();
    }

    _generate() {
      this.cells = [];
      for (let r = 0; r < this.rows; r++) {
        const row = [];
        for (let c = 0; c < this.cols; c++) {
          row.push({ top: true, right: true, bottom: true, left: true, visited: false });
        }
        this.cells.push(row);
      }

      // 1. 迭代式随机深度优先（Recursive Backtracker）生成全连通迷宫
      const stack = [];
      const startC = Math.floor(this.rng() * this.cols);
      const startR = Math.floor(this.rng() * this.rows);
      this.cells[startR][startC].visited = true;
      stack.push({ c: startC, r: startR });

      const dirs = [
        { dc: 0, dr: -1, wall: 'top', opp: 'bottom' },
        { dc: 1, dr: 0, wall: 'right', opp: 'left' },
        { dc: 0, dr: 1, wall: 'bottom', opp: 'top' },
        { dc: -1, dr: 0, wall: 'left', opp: 'right' }
      ];

      while (stack.length > 0) {
        const cur = stack[stack.length - 1];
        const unvisited = [];
        for (let i = 0; i < dirs.length; i++) {
          const d = dirs[i];
          const nc = cur.c + d.dc;
          const nr = cur.r + d.dr;
          if (nc >= 0 && nc < this.cols && nr >= 0 && nr < this.rows && !this.cells[nr][nc].visited) {
            unvisited.push({ nc, nr, d });
          }
        }

        if (unvisited.length === 0) {
          stack.pop();
        } else {
          const pick = unvisited[Math.floor(this.rng() * unvisited.length)];
          this.cells[cur.r][cur.c][pick.d.wall] = false;
          this.cells[pick.nr][pick.nc][pick.d.opp] = false;
          this.cells[pick.nr][pick.nc].visited = true;
          stack.push({ c: pick.nc, r: pick.nr });
        }
      }

      // 2. 优先打通部分死胡同（三面封死的格子），减少死路、形成环路与战术走廊
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const cell = this.cells[r][c];
          const closedDirs = [];
          if (cell.top && r > 0) closedDirs.push(dirs[0]);
          if (cell.right && c < this.cols - 1) closedDirs.push(dirs[1]);
          if (cell.bottom && r < this.rows - 1) closedDirs.push(dirs[2]);
          if (cell.left && c > 0) closedDirs.push(dirs[3]);

          const totalWalls =
            (cell.top ? 1 : 0) + (cell.right ? 1 : 0) + (cell.bottom ? 1 : 0) + (cell.left ? 1 : 0);

          if (totalWalls >= 3 && closedDirs.length > 0 && this.rng() < 0.72) {
            const d = closedDirs[Math.floor(this.rng() * closedDirs.length)];
            cell[d.wall] = false;
            this.cells[r + d.dr][c + d.dc][d.opp] = false;
          }
        }
      }

      // 3. 额外随机拆除一定比例的内墙，增加开阔交火与镜面反弹空间
      const interiorWalls = [];
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          if (c < this.cols - 1 && this.cells[r][c].right) {
            interiorWalls.push({ r, c, dir: 'right' });
          }
          if (r < this.rows - 1 && this.cells[r][c].bottom) {
            interiorWalls.push({ r, c, dir: 'bottom' });
          }
        }
      }

      // Fisher-Yates 洗牌
      for (let i = interiorWalls.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        const tmp = interiorWalls[i];
        interiorWalls[i] = interiorWalls[j];
        interiorWalls[j] = tmp;
      }

      const openTarget = Math.floor(interiorWalls.length * this.extraOpenRatio);
      for (let i = 0; i < openTarget; i++) {
        const w = interiorWalls[i];
        if (w.dir === 'right') {
          this.cells[w.r][w.c].right = false;
          this.cells[w.r][w.c + 1].left = false;
        } else {
          this.cells[w.r][w.c].bottom = false;
          this.cells[w.r + 1][w.c].top = false;
        }
      }
    }

    // 将相邻共线的墙段合并为连续矩形 AABB，避免接缝处的异常反弹与性能浪费
    _buildWallRects() {
      const walls = [];
      const cs = this.cellSize;
      const t = this.wallThickness;
      const halfT = t / 2;
      const pad = this.pad;

      // 合并水平墙（r = 0..rows）
      for (let r = 0; r <= this.rows; r++) {
        let runStart = -1;
        for (let c = 0; c <= this.cols; c++) {
          let hasWall = false;
          if (c < this.cols) {
            if (r === 0) hasWall = this.cells[0][c].top;
            else if (r === this.rows) hasWall = this.cells[this.rows - 1][c].bottom;
            else hasWall = this.cells[r][c].top;
          }

          if (hasWall && runStart === -1) {
            runStart = c;
          } else if (!hasWall && runStart !== -1) {
            const runEnd = c - 1;
            const x = pad + runStart * cs - halfT;
            const y = pad + r * cs - halfT;
            const w = (runEnd - runStart + 1) * cs + t;
            walls.push({
              x: x,
              y: y,
              w: w,
              h: t,
              orientation: 'h',
              isBorder: r === 0 || r === this.rows
            });
            runStart = -1;
          }
        }
      }

      // 合并垂直墙（c = 0..cols）
      for (let c = 0; c <= this.cols; c++) {
        let runStart = -1;
        for (let r = 0; r <= this.rows; r++) {
          let hasWall = false;
          if (r < this.rows) {
            if (c === 0) hasWall = this.cells[r][0].left;
            else if (c === this.cols) hasWall = this.cells[r][this.cols - 1].right;
            else hasWall = this.cells[r][c].left;
          }

          if (hasWall && runStart === -1) {
            runStart = r;
          } else if (!hasWall && runStart !== -1) {
            const runEnd = r - 1;
            const x = pad + c * cs - halfT;
            const y = pad + runStart * cs - halfT;
            const h = (runEnd - runStart + 1) * cs + t;
            walls.push({
              x: x,
              y: y,
              w: t,
              h: h,
              orientation: 'v',
              isBorder: c === 0 || c === this.cols
            });
            runStart = -1;
          }
        }
      }

      this.walls = walls;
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
      const list = [];
      if (!cell.top && row > 0) list.push({ col: col, row: row - 1 });
      if (!cell.right && col < this.cols - 1) list.push({ col: col + 1, row: row });
      if (!cell.bottom && row < this.rows - 1) list.push({ col: col, row: row + 1 });
      if (!cell.left && col > 0) list.push({ col: col - 1, row: row });
      return list;
    }

    // 计算从起点到所有格子的 BFS 步数距离图
    computeDistanceMap(startCol, startRow) {
      const dist = [];
      for (let r = 0; r < this.rows; r++) {
        dist.push(new Array(this.cols).fill(Infinity));
      }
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

    // A* 寻路：返回从起点格子到目标格子的路径数组 [{col, row}, ...]
    findPath(startCol, startRow, goalCol, goalRow) {
      if (startCol === goalCol && startRow === goalRow) {
        return [{ col: startCol, row: startRow }];
      }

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

    // 使用最远网格距离挑选出生点，确保各坦克开局彼此远离且朝向安全方向
    getSpawnPoints(count) {
      const chosen = [];
      const firstC = Math.floor(this.rng() * this.cols);
      const firstR = Math.floor(this.rng() * this.rows);
      chosen.push({ col: firstC, row: firstR });

      while (chosen.length < count) {
        const distMaps = chosen.map((p) => this.computeDistanceMap(p.col, p.row));
        let bestCell = null;
        let bestMinDist = -1;

        for (let r = 0; r < this.rows; r++) {
          for (let c = 0; c < this.cols; c++) {
            let minD = Infinity;
            for (let k = 0; k < distMaps.length; k++) {
              const d = distMaps[k][r][c];
              if (d < minD) minD = d;
            }
            // 加一点微小随机扰动，避免总是固定落在同几个角落
            const score = minD + this.rng() * 0.45;
            if (score > bestMinDist) {
              bestMinDist = score;
              bestCell = { col: c, row: r };
            }
          }
        }
        chosen.push(bestCell);
      }

      return chosen.map((cell) => {
        const pos = this.cellToWorld(cell.col, cell.row);
        const nbs = this.getNeighbors(cell.col, cell.row);
        let angle = this.rng() * Math.PI * 2;
        if (nbs.length > 0) {
          const nb = nbs[Math.floor(this.rng() * nbs.length)];
          const nbPos = this.cellToWorld(nb.col, nb.row);
          angle = Math.atan2(nbPos.y - pos.y, nbPos.x - pos.x);
        }
        return { x: pos.x, y: pos.y, angle: angle, col: cell.col, row: cell.row };
      });
    }

    // 挑选远离现有坦克与道具的空格用于刷出道具箱
    getRandomOpenPoint(avoidPoints, minDist) {
      const candidates = [];
      const minDistSq = (minDist || 0) * (minDist || 0);

      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const pos = this.cellToWorld(c, r);
          let ok = true;
          if (avoidPoints && avoidPoints.length > 0) {
            for (let i = 0; i < avoidPoints.length; i++) {
              const dx = pos.x - avoidPoints[i].x;
              const dy = pos.y - avoidPoints[i].y;
              if (dx * dx + dy * dy < minDistSq) {
                ok = false;
                break;
              }
            }
          }
          if (ok) candidates.push(pos);
        }
      }

      if (candidates.length === 0) {
        const rc = Math.floor(Math.random() * this.cols);
        const rr = Math.floor(Math.random() * this.rows);
        return this.cellToWorld(rc, rr);
      }
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
  }

  TT.Maze = Maze;
  TT.createRng = createRng;
})(window);
