// render.js — every pixel the game draws: field, ships, enemies, HUD and screens.
// One job: drawing. It also owns the canvas fit and the client-to-field converter.

import { FIELD_W, FIELD_H, PLAYER, ENEMY_TYPES } from './config.js';

// Fit the 960x720 field into the window, letterboxed, device-pixel-ratio aware.
// Returns the viewport transform {scale, ox, oy} in CSS pixels.
export function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const availW = window.innerWidth;
  const availH = window.innerHeight;
  const scale = Math.min(availW / FIELD_W, availH / FIELD_H);
  const cssW = Math.floor(FIELD_W * scale);
  const cssH = Math.floor(FIELD_H * scale);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  return { scale, ox: (availW - cssW) / 2, oy: (availH - cssH) / 2, dpr };
}

// Convert a client (mouse) position into field coordinates.
export function clientToField(clientX, clientY, view) {
  return {
    x: (clientX - view.ox) / view.scale,
    y: (clientY - view.oy) / view.scale,
  };
}

function neonPath(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
}

function drawShipShape(ctx, x, y, size, color, angle = -Math.PI / 2) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + Math.PI / 2);
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  neonPath(ctx, [[0, -size], [size * 0.75, size * 0.8], [0, size * 0.35], [-size * 0.75, size * 0.8]]);
  ctx.globalAlpha = 0.9;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.stroke();
  ctx.restore();
}

function drawEnemyShape(ctx, e) {
  const t = ENEMY_TYPES[e.kind];
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.shadowColor = t.color;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = t.color;
  ctx.fillStyle = t.color;
  ctx.lineWidth = 2;
  const r = e.radius;
  if (t.shape === 'triangle') {
    const wob = Math.sin(e.t * 2) * 0.12;
    ctx.rotate(wob);
    neonPath(ctx, [[0, -r], [r * 0.9, r * 0.8], [-r * 0.9, r * 0.8]]);
    ctx.globalAlpha = 0.25;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
  } else if (t.shape === 'diamond') {
    ctx.rotate(Math.sin(e.t * 3) * 0.25);
    neonPath(ctx, [[0, -r], [r * 0.8, 0], [0, r], [-r * 0.8, 0]]);
    ctx.globalAlpha = 0.25;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (t.shape === 'hexagon') {
    ctx.rotate(e.t * 0.6);
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    neonPath(ctx, pts);
    ctx.globalAlpha = 0.25;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (t.shape === 'square') {
    ctx.rotate(Math.sin(e.t * 1.5) * 0.2);
    ctx.strokeRect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
    ctx.globalAlpha = 0.25;
    ctx.fillRect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, 0);
    ctx.lineTo(r * 0.85, 0);
    ctx.moveTo(0, -r * 0.85);
    ctx.lineTo(0, r * 0.85);
    ctx.stroke();
  } else if (t.shape === 'ring') {
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Health pips for tough enemies.
  if (t.hp > 1) {
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < e.hp; i++) {
      ctx.fillRect(-((e.hp - 1) * 5) + i * 10 - 2, -r - 12, 4, 4);
    }
  }
  ctx.restore();
}

function drawBackground(ctx, stars, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, FIELD_H);
  grad.addColorStop(0, '#0a1030');
  grad.addColorStop(0.55, '#05060f');
  grad.addColorStop(1, '#1a0b2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  // Faint vertical grid lines.
  ctx.strokeStyle = 'rgba(120, 160, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let x = 60; x < FIELD_W; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, FIELD_H);
    ctx.stroke();
  }
  // Parallax stars with twinkle.
  for (const s of stars) {
    const tw = 0.45 + 0.55 * Math.sin(time * s.twSpeed + s.phase);
    ctx.globalAlpha = tw * s.alpha;
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x, s.y, s.size, s.size);
  }
  ctx.globalAlpha = 1;
}

function drawWorld(ctx, world, stars, time) {
  drawBackground(ctx, stars, time);
  ctx.save();
  if (world.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  // Danger line: the lower 45% of the field pays x1.5.
  ctx.strokeStyle = 'rgba(255, 176, 46, 0.10)';
  ctx.setLineDash([8, 10]);
  ctx.beginPath();
  ctx.moveTo(0, FIELD_H * 0.55);
  ctx.lineTo(FIELD_W, FIELD_H * 0.55);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255, 176, 46, 0.35)';
  ctx.font = '11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('DANGER x1.5', 10, FIELD_H * 0.55 - 6);

  // Player bolts.
  for (const b of world.bolts) {
    ctx.save();
    ctx.shadowColor = '#7df9ff';
    ctx.shadowBlur = 8;
    ctx.strokeStyle = '#bffaff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y + 8);
    ctx.lineTo(b.x, b.y - 6);
    ctx.stroke();
    ctx.restore();
  }
  // Enemies.
  for (const e of world.enemies) drawEnemyShape(ctx, e);
  // Enemy orbs.
  for (const o of world.orbs) {
    ctx.save();
    ctx.shadowColor = '#ff3df0';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ff7df5';
    ctx.beginPath();
    ctx.arc(o.x, o.y, o.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(o.x, o.y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Player ship (blinks while invulnerable).
  const p = world.player;
  const blink = p.invuln > 0 && Math.floor(time * 12) % 2 === 0;
  if (!blink) {
    // Engine flame, flickering.
    const fl = 12 + 8 * p.flame;
    ctx.save();
    ctx.shadowColor = '#ff9a3d';
    ctx.shadowBlur = 10;
    ctx.fillStyle = 'rgba(255, 150, 60, 0.85)';
    neonPath(ctx, [[p.x - 5, p.y + 10], [p.x + 5, p.y + 10], [p.x, p.y + 10 + fl]]);
    ctx.fill();
    ctx.restore();
    drawShipShape(ctx, p.x, p.y, PLAYER.radius + 3, '#37f6ff');
    // Graze ring, faint.
    ctx.save();
    ctx.strokeStyle = 'rgba(55, 246, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.grazeRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  // Sparks.
  for (const s of world.sparks) {
    ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
  }
  ctx.globalAlpha = 1;
  // Score popups.
  ctx.textAlign = 'center';
  for (const pp of world.popups) {
    ctx.globalAlpha = Math.max(0, pp.life / pp.maxLife);
    ctx.fillStyle = pp.color;
    ctx.font = 'bold 15px monospace';
    ctx.fillText(pp.text, pp.x, pp.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Full-screen flash (nova cyan, hit red).
  if (world.flash > 0) {
    ctx.globalAlpha = Math.min(0.5, world.flash);
    ctx.fillStyle = world.flashColor;
    ctx.fillRect(0, 0, FIELD_W, FIELD_H);
    ctx.globalAlpha = 1;
  }
}

function drawHud(ctx, world, best) {
  // Lives, top-left, as small ship icons.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb4ff';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('LIVES', 16, 26);
  for (let i = 0; i < Math.max(0, world.lives); i++) {
    drawShipShape(ctx, 34 + i * 26, 46, 9, '#37f6ff');
  }
  // Score, top-centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px monospace';
  ctx.fillText(String(world.score).padStart(6, '0'), FIELD_W / 2, 38);
  ctx.fillStyle = '#9fb4ff';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('SCORE', FIELD_W / 2, 56);
  if (world.mult > 1) {
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`COMBO x${world.mult}`, FIELD_W / 2, 78);
  }
  // Wave and best, top-right.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`WAVE ${world.wave}`, FIELD_W - 16, 32);
  ctx.fillStyle = '#9fb4ff';
  ctx.font = 'bold 11px monospace';
  ctx.fillText(`BEST ${String(best).padStart(6, '0')}`, FIELD_W - 16, 50);
  // Overdrive bar, bottom-centre.
  const barW = 260;
  const barH = 12;
  const bx = FIELD_W / 2 - barW / 2;
  const by = FIELD_H - 26;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(bx, by, barW, barH);
  const full = world.overdrive >= 100;
  const pulse = full ? 0.65 + 0.35 * Math.sin(world.time * 8) : 1;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = full ? '#ffd94a' : '#22e6ff';
  ctx.fillRect(bx, by, barW * (world.overdrive / 100), barH);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = full ? '#ffd94a' : 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, barW, barH);
  ctx.textAlign = 'center';
  ctx.fillStyle = full ? '#ffd94a' : '#9fb4ff';
  ctx.font = 'bold 11px monospace';
  ctx.fillText(
    full ? 'OVERDRIVE READY — SPACE / CLICK' : 'OVERDRIVE',
    FIELD_W / 2, by - 6,
  );
  // Wave banner.
  if (world.phase === 'banner') {
    ctx.save();
    ctx.shadowColor = '#ffd94a';
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 40px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(world.bannerText, FIELD_W / 2, FIELD_H / 2 - 40);
    ctx.restore();
  }
}

function panel(ctx, title, titleColor, lines, hint) {
  ctx.save();
  ctx.fillStyle = 'rgba(3, 5, 16, 0.72)';
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  ctx.textAlign = 'center';
  ctx.shadowColor = titleColor;
  ctx.shadowBlur = 28;
  ctx.fillStyle = titleColor;
  ctx.font = 'bold 52px monospace';
  ctx.fillText(title, FIELD_W / 2, 240);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#dfe8ff';
  ctx.font = '17px monospace';
  lines.forEach((line, i) => ctx.fillText(line, FIELD_W / 2, 300 + i * 30));
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(hint, FIELD_W / 2, 300 + lines.length * 30 + 40);
  ctx.restore();
}

// Draw one frame for the given screen: 'title' | 'playing' | 'paused' | 'over'.
export function drawFrame(ctx, view, world, stars, best) {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.clearRect(0, 0, FIELD_W, FIELD_H);
  drawWorld(ctx, world, stars, world.time);
  if (view.screen === 'title') {
    drawHud(ctx, world, best);
    panel(ctx, 'NEON DRIFT DEFENDER', '#37f6ff', [
      'ARROWS / WASD or MOUSE — steer your dart',
      'Auto-fire is on — graze bullets to feed your combo',
      'SPACE / CLICK at full meter — unleash the OVERDRIVE nova',
      `BEST  ${String(best).padStart(6, '0')}`,
    ], 'PRESS SPACE OR CLICK TO LAUNCH');
  } else if (view.screen === 'playing') {
    drawHud(ctx, world, best);
  } else if (view.screen === 'paused') {
    drawHud(ctx, world, best);
    panel(ctx, 'PAUSED', '#9fb4ff', ['Take a breath, pilot.'], 'PRESS P OR CLICK TO RESUME');
  } else if (view.screen === 'over') {
    drawHud(ctx, world, best);
    panel(ctx, 'GAME OVER', '#ff2e4d', [
      `FINAL SCORE  ${String(world.score).padStart(6, '0')}`,
      `BEST  ${String(best).padStart(6, '0')}`,
      `REACHED WAVE ${world.wave}  •  ${world.kills} KILLS  •  ${world.grazes} GRAZES`,
    ], 'PRESS SPACE OR CLICK TO FLY AGAIN');
  }
}
