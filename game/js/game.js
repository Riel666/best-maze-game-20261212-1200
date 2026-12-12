// Tidechart Maze: input (keyboard + mouse), movement, tide, sound, main loop.
'use strict';
const keys = {};
let audio = null;
function beep(freq, dur, type, gain) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.06, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g); g.connect(audio.destination);
    o.start(); o.stop(audio.currentTime + dur);
  } catch (e) { /* sound is decoration; never break the game */ }
}
function tryStep(dx, dy) {
  const mask = S.maze.walls[S.player.y * S.maze.w + S.player.x];
  const dir = DIRS.find(d => d.dx === dx && d.dy === dy);
  if (!dir || (mask & dir.bit)) {
    S.shake = 5; beep(90, 0.08, 'square', 0.03);
    return false;
  }
  S.player.x += dx; S.player.y += dy; S.moves++; S.totalMoves++;
  reveal();
  const deg = neighbours(S.maze, S.player.x, S.player.y).length;
  if (deg === 1 && !(S.player.x === S.exit.x && S.player.y === S.exit.y)) {
    S.deadEnds++; S.tideLeft -= 2; say('Dead end — the tide takes 2 seconds for the detour.');
    beep(160, 0.16, 'triangle', 0.05);
  } else beep(320 + (S.moves % 5) * 30, 0.05, 'sine', 0.02);
  for (const s of S.shards) {
    if (!s.taken && s.x === S.player.x && s.y === S.player.y) {
      s.taken = true; S.score += 300; S.tideLeft += 12;
      const p = cellXY(s.x, s.y);
      burst(p.x + p.cs / 2, p.y + p.cs / 2, '#39c2b8', 26);
      beep(880, 0.22, 'sine', 0.07); setTimeout(() => beep(1320, 0.25, 'sine', 0.06), 90);
      say(shardsLeft() === 0 ? 'Last shard! The golden gate is OPEN — run!' :
        'Tide-shard gathered (+12 tide). ' + shardsLeft() + ' to go.');
    }
  }
  if (S.player.x === S.exit.x && S.player.y === S.exit.y) {
    if (shardsLeft() === 0) {
      S.score += 500 + Math.round(S.tideLeft) * 5 + S.level * 250;
      S.screen = 'leveldone'; S.wonAt = performance.now(); S.path = [];
      const p = cellXY(S.exit.x, S.exit.y);
      burst(p.x + p.cs / 2, p.y + p.cs / 2, '#ffd76a', 60);
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'triangle', 0.07), i * 120));
    } else {
      say('The gate is sealed. ' + shardsLeft() + ' tide-shard(s) still hide in the maze.');
      beep(220, 0.2, 'square', 0.04);
    }
  }
  return true;
}
let stepCooldown = 0;
function update(dt, now) {
  if (S.screen !== 'play') return;
  S.seconds += dt; S.totalSeconds += dt; S.tideLeft -= dt;
  if (S.tideLeft <= 0) { S.tideLeft = 0; S.screen = 'drowned'; beep(110, 0.8, 'sawtooth', 0.05); }
  const sprint = (keys.ShiftLeft || keys.ShiftRight) && S.stamina > 0.05;
  if (sprint && (keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD || S.path.length)) {
    S.stamina = Math.max(0, S.stamina - dt * 0.45);
  } else S.stamina = Math.min(1, S.stamina + dt * 0.3);
  stepCooldown -= dt;
  const interval = sprint ? 0.085 : 0.155;
  if (stepCooldown <= 0) {
    let moved = false;
    if (keys.KeyW || keys.ArrowUp) moved = tryStep(0, -1);
    else if (keys.KeyS || keys.ArrowDown) moved = tryStep(0, 1);
    else if (keys.KeyA || keys.ArrowLeft) moved = tryStep(-1, 0);
    else if (keys.KeyD || keys.ArrowRight) moved = tryStep(1, 0);
    else if (S.path.length) {
      const next = S.path[0];
      if (tryStep(next.x - S.player.x, next.y - S.player.y)) S.path.shift();
      else S.path = [];
      moved = true;
    }
    if (moved) stepCooldown = interval;
  }
  // Smooth glide toward the logical cell.
  const k = Math.min(1, dt * 14);
  S.player.px += (S.player.x - S.player.px) * k;
  S.player.py += (S.player.y - S.player.py) * k;
  S.shake = Math.max(0, S.shake - dt * 26);
  for (const pt of S.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 160 * dt; pt.life -= dt;
  }
  S.particles = S.particles.filter(pt => pt.life > 0);
}
document.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'Enter') {
    if (S.screen === 'title') { startLevel(0, false); S.screen = 'play'; }
    else if (S.screen === 'leveldone') {
      if (S.level < 4) { startLevel(S.level + 1, true); S.screen = 'play'; }
      else S.screen = 'finished';
    } else if (S.screen === 'finished') { startLevel(0, false); S.screen = 'play'; }
  }
  if (e.code === 'KeyR' && (S.screen === 'play' || S.screen === 'drowned')) {
    const score = S.score; startLevel(S.level, true); S.score = score; S.screen = 'play';
  }
  if (S.screen !== 'play') return;
  if (e.code === 'KeyC') {
    const k = keyOf(S.player.x, S.player.y);
    if (S.chalk.has(k)) S.chalk.delete(k); else { S.chalk.add(k); beep(600, 0.07, 'triangle', 0.04); }
  }
  if (e.code === 'KeyH') {
    const target = S.shards.find(s => !s.taken) || S.exit;
    S.hintPath = findPath(S.maze, S.player.x, S.player.y, target.x, target.y);
    S.hintUntil = performance.now() + 6000; S.tideLeft -= 15;
    say('The compass thread glows for 6 seconds (−15 tide).');
    beep(990, 0.18, 'sine', 0.05);
  }
});
document.addEventListener('keyup', e => { keys[e.code] = false; });
cv.addEventListener('click', e => {
  if (S.screen === 'title') { startLevel(0, false); S.screen = 'play'; return; }
  if (S.screen !== 'play') return;
  const rect = cv.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (1280 / rect.width);
  const my = (e.clientY - rect.top) * (800 / rect.height);
  const cs = cellSize(), origin = cellXY(0, 0);
  const tx = Math.floor((mx - origin.x) / cs), ty = Math.floor((my - origin.y) / cs);
  if (tx < 0 || ty < 0 || tx >= S.maze.w || ty >= S.maze.h) return;
  const route = findPath(S.maze, S.player.x, S.player.y, tx, ty);
  if (route.length > 1) { S.path = route.slice(1); beep(520, 0.08, 'sine', 0.04); }
});
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) applyShot(shot);
else { startLevel(0, false); S.screen = 'title'; }
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!shot) update(dt, now);
  draw(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
