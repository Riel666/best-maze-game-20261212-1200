// Tidechart Maze: canvas rendering — parchment chart, teal channels, gold gate,
// a minimap that fills as you explore, HUD with timer and move counter.
'use strict';
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const VIEW = { x: 36, y: 118, w: 884, h: 646 };
function cellSize() {
  return Math.min(VIEW.w / S.maze.w, VIEW.h / S.maze.h);
}
function cellXY(x, y) {
  const cs = cellSize();
  const ox = VIEW.x + (VIEW.w - cs * S.maze.w) / 2;
  const oy = VIEW.y + (VIEW.h - cs * S.maze.h) / 2;
  return { x: ox + x * cs, y: oy + y * cs, cs };
}
function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function draw(now) {
  ctx.save();
  if (S.shake > 0) ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake);
  const grad = ctx.createLinearGradient(0, 0, 0, 800);
  grad.addColorStop(0, '#0e3038'); grad.addColorStop(1, '#07181d');
  ctx.fillStyle = grad; ctx.fillRect(-10, -10, 1300, 820);
  drawHeader(now);
  if (S.maze) { drawMaze(now); drawSidePanel(now); }
  if (S.screen === 'title') drawTitle();
  if (S.screen === 'leveldone') drawLevelDone();
  if (S.screen === 'drowned') drawDrowned();
  if (S.screen === 'finished') drawFinished();
  ctx.restore();
}
function drawHeader(now) {
  ctx.fillStyle = '#e8dcc0'; ctx.textAlign = 'left';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText('TIDECHART MAZE', 36, 52);
  ctx.font = 'italic 19px Georgia, serif'; ctx.fillStyle = '#b8d4d0';
  ctx.fillText('the map fills as the tide rises', 38, 80);
  const L = LEVELS[S.level];
  ctx.textAlign = 'right'; ctx.fillStyle = '#e8dcc0'; ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('Chart ' + (S.level + 1) + '/5 · ' + L.name, 1244, 48);
  ctx.font = '20px Georgia, serif'; ctx.fillStyle = '#b8d4d0';
  ctx.fillText('time ' + fmtTime(S.seconds) + '   moves ' + S.moves + '   score ' + S.score, 1244, 78);
  // Tide bar: a wrong turn costs tide.
  const frac = Math.max(0, S.tideLeft / L.tide);
  ctx.fillStyle = '#123f49'; ctx.fillRect(36, 92, 1208, 12);
  ctx.fillStyle = frac < 0.22 ? '#e0654f' : '#3fa7a0';
  ctx.fillRect(36, 92, 1208 * frac, 12);
  ctx.fillStyle = '#e8dcc0'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('TIDE ' + fmtTime(S.tideLeft), 40, 103);
}
function drawMaze(now) {
  const cs = cellSize();
  const origin = cellXY(0, 0);
  ctx.fillStyle = '#e9dcbc';
  ctx.fillRect(origin.x - 8, origin.y - 8, cs * S.maze.w + 16, cs * S.maze.h + 16);
  for (let y = 0; y < S.maze.h; y++) for (let x = 0; x < S.maze.w; x++) {
    const p = cellXY(x, y);
    const seen = S.explored.has(keyOf(x, y));
    ctx.fillStyle = seen ? ((x + y) % 2 ? '#f2e7cb' : '#ecdfc0') : '#d9c9a2';
    ctx.fillRect(p.x, p.y, cs, cs);
    if (S.chalk.has(keyOf(x, y))) {
      ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x + cs * 0.3, p.y + cs * 0.3); ctx.lineTo(p.x + cs * 0.7, p.y + cs * 0.7);
      ctx.moveTo(p.x + cs * 0.7, p.y + cs * 0.3); ctx.lineTo(p.x + cs * 0.3, p.y + cs * 0.7);
      ctx.stroke();
    }
  }
  // Compass hint thread.
  if (now < S.hintUntil && S.hintPath.length > 1) {
    ctx.strokeStyle = 'rgba(201,138,26,0.85)'; ctx.lineWidth = Math.max(3, cs * 0.16);
    ctx.setLineDash([8, 6]); ctx.beginPath();
    S.hintPath.forEach((c, i) => {
      const p = cellXY(c.x, c.y);
      const cx = p.x + cs / 2, cy = p.y + cs / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  // Walls: deep teal ink, thick enough to read at a glance.
  ctx.strokeStyle = '#14424d'; ctx.lineWidth = Math.max(3, cs * 0.17); ctx.lineCap = 'round';
  for (let y = 0; y < S.maze.h; y++) for (let x = 0; x < S.maze.w; x++) {
    const mask = S.maze.walls[y * S.maze.w + x];
    const p = cellXY(x, y);
    ctx.beginPath();
    if (mask & 1) { ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + cs, p.y); }
    if (mask & 2) { ctx.moveTo(p.x + cs, p.y); ctx.lineTo(p.x + cs, p.y + cs); }
    if (mask & 4) { ctx.moveTo(p.x, p.y + cs); ctx.lineTo(p.x + cs, p.y + cs); }
    if (mask & 8) { ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y + cs); }
    ctx.stroke();
  }
  drawGate(now);
  for (const s of S.shards) if (!s.taken) drawShard(s, now);
  drawPlayer(now);
  for (const pt of S.particles) {
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.colour; ctx.beginPath(); ctx.arc(pt.x, pt.y, 4, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawGate(now) {
  const p = cellXY(S.exit.x, S.exit.y), cs = p.cs;
  const open = shardsLeft() === 0;
  const pulse = 0.75 + 0.25 * Math.sin(now / 260);
  ctx.save();
  ctx.shadowColor = open ? '#ffd76a' : '#8a6d3b'; ctx.shadowBlur = open ? 26 * pulse : 8;
  ctx.fillStyle = open ? '#f4b942' : '#b08a4a';
  ctx.fillRect(p.x + cs * 0.14, p.y + cs * 0.08, cs * 0.72, cs * 0.84);
  ctx.fillStyle = open ? '#fff3c4' : '#6e5836';
  ctx.beginPath(); ctx.arc(p.x + cs / 2, p.y + cs * 0.42, cs * 0.2, Math.PI, 0);
  ctx.rect(p.x + cs * 0.3, p.y + cs * 0.42, cs * 0.4, cs * 0.5); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#5c4310'; ctx.font = 'bold ' + Math.max(11, cs * 0.34) + 'px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(open ? 'EXIT' : '🔒', p.x + cs / 2, p.y + cs * 0.68);
}
function drawShard(s, now) {
  const p = cellXY(s.x, s.y), cs = p.cs;
  const bob = Math.sin(now / 300 + s.x) * cs * 0.06;
  ctx.save(); ctx.shadowColor = '#39c2b8'; ctx.shadowBlur = 16;
  ctx.fillStyle = '#1f9e94'; ctx.beginPath();
  const cx = p.x + cs / 2, cy = p.y + cs / 2 + bob;
  ctx.moveTo(cx, cy - cs * 0.34); ctx.lineTo(cx + cs * 0.24, cy);
  ctx.lineTo(cx, cy + cs * 0.34); ctx.lineTo(cx - cs * 0.24, cy);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c8fff8'; ctx.beginPath(); ctx.arc(cx, cy - cs * 0.08, cs * 0.08, 0, 7); ctx.fill();
  ctx.restore();
}
function drawPlayer(now) {
  const p = cellXY(S.player.px, S.player.py), cs = p.cs;
  const cx = p.x + cs / 2, cy = p.y + cs / 2;
  ctx.save(); ctx.shadowColor = '#000'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.arc(cx, cy, cs * 0.32, 0, 7); ctx.fill();
  ctx.fillStyle = '#f6d8a8'; ctx.beginPath(); ctx.arc(cx, cy - cs * 0.1, cs * 0.17, 0, 7); ctx.fill();
  ctx.fillStyle = '#14424d'; ctx.beginPath();
  ctx.moveTo(cx - cs * 0.3, cy - cs * 0.18); ctx.lineTo(cx + cs * 0.3, cy - cs * 0.18);
  ctx.lineTo(cx, cy - cs * 0.46); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,215,106,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, cs * (0.44 + 0.05 * Math.sin(now / 240)), 0, 7); ctx.stroke();
}
function drawSidePanel(now) {
  const x = 946, y = 118, w = 298;
  ctx.fillStyle = 'rgba(233,220,188,0.96)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 646, 12); ctx.fill();
  ctx.fillStyle = '#14424d'; ctx.textAlign = 'left';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('THE CHART SO FAR', x + 18, y + 34);
  ctx.font = 'italic 15px Georgia, serif'; ctx.fillStyle = '#5c6b5e';
  ctx.fillText('ink spreads where you have walked', x + 18, y + 56);
  drawMinimap(x + 18, y + 70, w - 36, 300);
  let ly = y + 404;
  ctx.fillStyle = '#14424d'; ctx.font = 'bold 19px Georgia, serif';
  const got = S.shards.length - shardsLeft();
  ctx.fillText('◆ tide-shards  ' + got + ' / ' + S.shards.length, x + 18, ly); ly += 30;
  ctx.fillText(shardsLeft() === 0 ? '⚑ golden gate OPEN' : '⚑ gate sealed — ' + shardsLeft() + ' shard(s) left', x + 18, ly); ly += 30;
  ctx.font = '18px Georgia, serif';
  ctx.fillText('charted  ' + Math.round(100 * S.explored.size / (S.maze.w * S.maze.h)) + '% of the maze', x + 18, ly); ly += 28;
  ctx.fillText('dead ends felt  ' + S.deadEnds, x + 18, ly); ly += 28;
  ctx.fillText('sprint stamina', x + 18, ly); ly += 8;
  ctx.fillStyle = '#d9c9a2'; ctx.fillRect(x + 18, ly, w - 36, 12);
  ctx.fillStyle = '#c0392b'; ctx.fillRect(x + 18, ly, (w - 36) * S.stamina, 12); ly += 38;
  ctx.fillStyle = '#14424d'; ctx.font = 'italic 16px Georgia, serif';
  wrapText('C chalk · H compass (−15 tide) · click to walk · Shift sprint', x + 18, ly, w - 36, 21);
  if (now < S.messageUntil) {
    ctx.fillStyle = 'rgba(7,24,29,0.92)';
    ctx.beginPath(); ctx.roundRect(36, 728, 884, 44, 8); ctx.fill();
    ctx.fillStyle = '#f2e7cb'; ctx.font = 'italic 18px Georgia, serif';
    wrapText(S.message, 52, 756, 852, 22);
  }
}
function drawMinimap(x, y, w, h) {
  const cs = Math.min(w / S.maze.w, h / S.maze.h);
  const ox = x + (w - cs * S.maze.w) / 2, oy = y + (h - cs * S.maze.h) / 2;
  ctx.fillStyle = '#14424d'; ctx.fillRect(ox - 4, oy - 4, cs * S.maze.w + 8, cs * S.maze.h + 8);
  for (let cy = 0; cy < S.maze.h; cy++) for (let cx = 0; cx < S.maze.w; cx++) {
    if (!S.explored.has(keyOf(cx, cy))) continue;
    ctx.fillStyle = '#f2e7cb';
    ctx.fillRect(ox + cx * cs + 0.5, oy + cy * cs + 0.5, cs - 1, cs - 1);
  }
  for (const s of S.shards) if (!s.taken && S.explored.has(keyOf(s.x, s.y))) {
    ctx.fillStyle = '#1f9e94';
    ctx.fillRect(ox + s.x * cs + 1, oy + s.y * cs + 1, cs - 2, cs - 2);
  }
  if (S.explored.has(keyOf(S.exit.x, S.exit.y))) {
    ctx.fillStyle = '#f4b942';
    ctx.fillRect(ox + S.exit.x * cs, oy + S.exit.y * cs, cs, cs);
  }
  ctx.fillStyle = '#c0392b'; ctx.beginPath();
  ctx.arc(ox + (S.player.x + 0.5) * cs, oy + (S.player.y + 0.5) * cs, Math.max(3, cs * 0.42), 0, 7);
  ctx.fill();
}
function wrapText(text, x, y, maxW, lh) {
  const words = text.split(' '); let line = '', cy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) { ctx.fillText(line, x, cy); line = ''; cy += lh; }
    line += word + ' ';
  }
  if (line) ctx.fillText(line.trim(), x, cy);
}
function overlay(title, lines) {
  ctx.fillStyle = 'rgba(7,24,29,0.78)'; ctx.fillRect(0, 0, 1280, 800);
  ctx.fillStyle = '#e9dcbc'; ctx.beginPath(); ctx.roundRect(300, 210, 680, 380, 16); ctx.fill();
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#14424d'; ctx.textAlign = 'center';
  ctx.font = 'bold 46px Georgia, serif'; ctx.fillText(title, 640, 300);
  ctx.font = '21px Georgia, serif';
  lines.forEach((l, i) => ctx.fillText(l, 640, 356 + i * 34));
}
function drawTitle() {
  overlay('TIDECHART MAZE', [
    'Five charts. One rising tide.',
    'Gather the tide-shards, chart the corridors,',
    'and reach the golden gate before the water does.',
    '',
    'WASD / arrows / click to walk · Shift sprint',
    'C chalk mark · H compass hint',
    '',
    'Press Enter to set sail',
  ]);
}
function drawLevelDone() {
  overlay('CHART COMPLETE ⚑', [
    LEVELS[S.level].name + ' — gate reached with ' + fmtTime(S.tideLeft) + ' of tide to spare.',
    'time ' + fmtTime(S.seconds) + '   ·   moves ' + S.moves + '   ·   charted ' +
      Math.round(100 * S.explored.size / (S.maze.w * S.maze.h)) + '%',
    'score ' + S.score,
    '',
    S.level < 4 ? 'Press Enter for the next chart' : 'Press Enter to finish the voyage',
  ]);
}
function drawDrowned() {
  overlay('THE TIDE TOOK THE CHART', [
    'The water closed over ' + LEVELS[S.level].name + '.',
    'time ' + fmtTime(S.seconds) + '   ·   moves ' + S.moves + '   ·   score ' + S.score,
    '',
    'Press R to chart it again',
  ]);
}
function drawFinished() {
  overlay('VOYAGE COMPLETE ⚑', [
    'All five charts inked, every gate reached.',
    'total time ' + fmtTime(S.totalSeconds) + '   ·   total moves ' + S.totalMoves,
    'final score ' + S.score,
    '',
    'Press Enter to sail again',
  ]);
}
