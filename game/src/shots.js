// shots.js — staged scenes for screenshots (?shot=…&seed=N) and the autopilot that plays them.
// One job: drive the game without a human so screenshots show real play.
// The caller sets window.__shotReady after two paints once the stop condition is met.

import { FIELD_W, FIELD_H, PLAYER, OVERDRIVE } from './config.js';

export const SHOT_SEEDS = { start: 3, play: 3, combo: 2, end: 99 };

// Score candidate positions by projected danger over a horizon, then pull gently
// toward the lowest enemy's x and a home altitude near the bottom of the field.
// Returns a normalised move vector plus whether to fire the nova.
export function autopilotMove(world, horizon, useOverdrive) {
  const p = world.player;
  const candidates = [];
  for (const dx of [-170, -85, 0, 85, 170]) {
    for (const dy of [-130, -65, 0, 65, 130]) {
      const x = Math.max(PLAYER.radius, Math.min(FIELD_W - PLAYER.radius, p.x + dx));
      const y = Math.max(300, Math.min(FIELD_H - PLAYER.radius, p.y + dy));
      candidates.push({ x, y });
    }
  }
  // Lowest enemy (largest y) is the one to chase down and shoot.
  let lowest = null;
  for (const e of world.enemies) {
    if (!lowest || e.y > lowest.y) lowest = e;
  }
  let best = null;
  let bestScore = Infinity;
  for (const c of candidates) {
    let danger = 0;
    for (const o of world.orbs) {
      const px = o.x + o.vx * horizon;
      const py = o.y + o.vy * horizon;
      const d = Math.hypot(px - c.x, py - c.y);
      if (d < 46) danger += (1 - d / 46) * 10;
    }
    for (const e of world.enemies) {
      if (e.y > c.y - 110 && Math.abs(e.x - c.x) < 64) danger += 4;
      if (e.kind === 'diver' && e.diveTarget === null && Math.abs(e.x - c.x) < 50) danger += 3;
    }
    let score = danger;
    if (lowest) score += Math.abs(c.x - lowest.x) * 0.02;
    score += Math.abs(c.y - 620) * 0.012;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  const dx = best.x - p.x;
  const dy = best.y - p.y;
  const d = Math.hypot(dx, dy);
  const move = d < 6 ? { mx: 0, my: 0 } : { mx: dx / d, my: dy / d };
  const overdrive = !!useOverdrive && world.overdrive >= OVERDRIVE.max
    && (world.orbs.length >= 6 || world.enemies.length >= 8);
  return { ...move, overdrive };
}

// The weak autopilot: a short lookahead, slow rethinking, never the nova.
export function weakAutopilotMove(world, state) {
  state.think -= 1 / 60;
  if (state.think <= 0) {
    state.think = 0.3;
    state.move = autopilotMove(world, 0.2, false);
  }
  return state.move;
}

// Stop conditions, one per shot mode. `elapsed` is seconds since the shot started.
export function shotDone(mode, world, elapsed) {
  if (mode === 'start') return elapsed >= 5;
  if (mode === 'play') return world.wave >= 2 && world.enemies.length >= 8;
  if (mode === 'combo') {
    return (world.mult >= 3 || world.overdrive >= OVERDRIVE.max) && world.enemies.length >= 5;
  }
  if (mode === 'end') return world.phase === 'over';
  return false;
}

// The end shot falls back to standing still if the weak pilot survives 240 s.
export function endShotFallback(elapsed) {
  return elapsed > 240;
}
