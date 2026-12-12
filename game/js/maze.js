// Tidechart Maze: seeded maze generation, braiding, and route finding.
// A maze is a grid of cells; walls[c] is a bitmask N=1 E=2 S=4 W=8.
'use strict';
const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4, name: 'north' },
  { dx: 1, dy: 0, bit: 2, opp: 8, name: 'east' },
  { dx: 0, dy: 1, bit: 4, opp: 1, name: 'south' },
  { dx: -1, dy: 0, bit: 8, opp: 2, name: 'west' },
];
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function generateMaze(w, h, seed, braid) {
  const rand = mulberry(seed);
  const walls = new Array(w * h).fill(15);
  const seen = new Array(w * h).fill(false);
  const stack = [0]; seen[0] = true;
  const idx = (x, y) => y * w + x;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const cx = cur % w, cy = (cur / w) | 0;
    const options = DIRS.filter(d => {
      const nx = cx + d.dx, ny = cy + d.dy;
      return nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[idx(nx, ny)];
    });
    if (!options.length) { stack.pop(); continue; }
    const d = options[(rand() * options.length) | 0];
    const nxt = idx(cx + d.dx, cy + d.dy);
    walls[cur] &= ~d.bit; walls[nxt] &= ~d.opp;
    seen[nxt] = true; stack.push(nxt);
  }
  // Braid: knock extra holes so loops exist and a wrong turn can be escaped
  // at the cost of tide time instead of a dead backtrack.
  for (let i = 0; i < braid; i++) {
    const x = 1 + ((rand() * (w - 2)) | 0), y = 1 + ((rand() * (h - 2)) | 0);
    const d = DIRS[(rand() * 4) | 0];
    const nx = x + d.dx, ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    walls[idx(x, y)] &= ~d.bit; walls[idx(nx, ny)] &= ~d.opp;
  }
  return { w, h, walls, rand };
}
function neighbours(maze, x, y) {
  const out = [];
  const mask = maze.walls[y * maze.w + x];
  for (const d of DIRS) {
    if (mask & d.bit) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (nx >= 0 && ny >= 0 && nx < maze.w && ny < maze.h) out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}
function findPath(maze, sx, sy, tx, ty) {
  const key = (x, y) => y * maze.w + x;
  const prev = new Map([[key(sx, sy), null]]);
  const queue = [{ x: sx, y: sy }];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === tx && cur.y === ty) break;
    for (const n of neighbours(maze, cur.x, cur.y)) {
      if (!prev.has(key(n.x, n.y))) { prev.set(key(n.x, n.y), cur); queue.push(n); }
    }
  }
  if (!prev.has(key(tx, ty))) return [];
  const path = [];
  let cur = { x: tx, y: ty };
  while (cur) { path.push(cur); cur = prev.get(key(cur.x, cur.y)); }
  return path.reverse();
}
function distances(maze, sx, sy) {
  const dist = new Array(maze.w * maze.h).fill(-1);
  const queue = [{ x: sx, y: sy }]; dist[sy * maze.w + sx] = 0;
  while (queue.length) {
    const cur = queue.shift();
    for (const n of neighbours(maze, cur.x, cur.y)) {
      const k = n.y * maze.w + n.x;
      if (dist[k] < 0) { dist[k] = dist[cur.y * maze.w + cur.x] + 1; queue.push(n); }
    }
  }
  return dist;
}
function farCells(maze, sx, sy, count, rand) {
  const dist = distances(maze, sx, sy);
  const cells = [];
  for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
    if (dist[y * maze.w + x] > 6) cells.push({ x, y, d: dist[y * maze.w + x] });
  }
  cells.sort((a, b) => b.d - a.d);
  const picked = [];
  for (const c of cells) {
    if (picked.length >= count) break;
    if (picked.every(p => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) > 5)) picked.push(c);
  }
  while (picked.length < count && cells.length) picked.push(cells[(rand() * cells.length) | 0]);
  return picked;
}
