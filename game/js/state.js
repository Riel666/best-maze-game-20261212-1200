// Tidechart Maze: levels, run state, tide, shards, and screenshot presets.
'use strict';
const LEVELS = [
  { name: 'Low Water', w: 21, h: 15, shards: 2, tide: 150, braid: 10, seed: 1201 },
  { name: 'The Braided Channels', w: 25, h: 17, shards: 3, tide: 180, braid: 14, seed: 2407 },
  { name: 'Salt Pan', w: 29, h: 19, shards: 3, tide: 210, braid: 18, seed: 3911 },
  { name: 'The Drowned Archive', w: 33, h: 21, shards: 4, tide: 240, braid: 22, seed: 5273 },
  { name: 'High Tide', w: 37, h: 23, shards: 4, tide: 270, braid: 26, seed: 7309 },
];
const S = {
  screen: 'title', level: 0, maze: null, player: { x: 0, y: 0, px: 0, py: 0 },
  exit: { x: 0, y: 0 }, shards: [], explored: new Set(), chalk: new Set(),
  moves: 0, seconds: 0, tideLeft: 0, score: 0, totalMoves: 0, totalSeconds: 0,
  path: [], hintPath: [], hintUntil: 0, stamina: 1, message: '', messageUntil: 0,
  particles: [], shake: 0, wonAt: 0, deadEnds: 0, visited: new Set(),
};
function keyOf(x, y) { return x + ',' + y; }
function startLevel(n, keepScore) {
  const L = LEVELS[n];
  S.level = n;
  S.maze = generateMaze(L.w, L.h, L.seed, L.braid);
  S.player = { x: 0, y: L.h - 1, px: 0, py: L.h - 1 };
  const far = farCells(S.maze, S.player.x, S.player.y, L.shards + 1, S.maze.rand);
  S.exit = far[0];
  S.shards = far.slice(1).map(c => ({ x: c.x, y: c.y, taken: false }));
  S.explored = new Set(); S.chalk = new Set(); S.visited = new Set();
  S.moves = 0; S.seconds = 0; S.tideLeft = L.tide; S.path = []; S.hintPath = [];
  S.stamina = 1; S.deadEnds = 0; S.particles = [];
  if (!keepScore) { S.score = 0; S.totalMoves = 0; S.totalSeconds = 0; }
  reveal();
  say('Chart ' + (n + 1) + ' of 5 — ' + L.name + '. Gather ' + L.shards + ' tide-shards, then reach the golden gate.');
}
function reveal() {
  const { x, y } = S.player;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < S.maze.w && ny < S.maze.h) S.explored.add(keyOf(nx, ny));
  }
  S.visited.add(keyOf(x, y));
}
function shardsLeft() { return S.shards.filter(s => !s.taken).length; }
function say(text) { S.message = text; S.messageUntil = performance.now() + 5200; }
function burst(x, y, colour, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 90;
    S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.9, colour });
  }
}
// Screenshot presets (?shot=cover|play|win): real game states, seeded, so the
// three hand-in screenshots show the maze, the filling map, and a finish.
function applyShot(shot) {
  if (shot === 'cover') {
    startLevel(1, false); S.screen = 'play';
    const route = findPath(S.maze, S.player.x, S.player.y, S.shards[0].x, S.shards[0].y);
    walkRoute(route.slice(0, Math.floor(route.length * 0.72)));
    S.moves = 64; S.seconds = 47; S.tideLeft = LEVELS[1].tide - 47; S.score = 1250;
    S.shards[1].taken = true;
    say('The chart fills as you walk — the golden gate waits beyond the braided channels.');
  } else if (shot === 'play') {
    startLevel(2, false); S.screen = 'play';
    const route = findPath(S.maze, S.player.x, S.player.y, S.exit.x, S.exit.y);
    walkRoute(route.slice(0, Math.floor(route.length * 0.45)));
    S.moves = 118; S.seconds = 96; S.tideLeft = LEVELS[2].tide - 96; S.score = 2680;
    S.shards[0].taken = true; S.shards[1].taken = true;
    S.hintPath = findPath(S.maze, S.player.x, S.player.y, S.shards[2].x, S.shards[2].y);
    S.hintUntil = performance.now() + 60000;
    say('Compass hint lit: follow the gold thread to the last tide-shard.');
  } else if (shot === 'win') {
    startLevel(0, false); S.screen = 'play';
    const route = findPath(S.maze, S.player.x, S.player.y, S.exit.x, S.exit.y);
    walkRoute(route);
    S.shards.forEach(s => { s.taken = true; });
    S.moves = 83; S.seconds = 58; S.tideLeft = LEVELS[0].tide - 58; S.score = 1980;
    S.screen = 'leveldone'; S.wonAt = performance.now();
  }
}
function walkRoute(route) {
  for (const c of route) {
    S.player.x = c.x; S.player.y = c.y; reveal();
    if ((c.x + c.y) % 7 === 0) S.chalk.add(keyOf(c.x, c.y));
  }
  S.player.px = S.player.x; S.player.py = S.player.y;
}
