// world.js — the pure simulation: player, enemies, bullets, combo, overdrive, waves.
// One job: step the game in fixed 1/60 s steps and return event bits.
// No DOM, no canvas, no audio: the caller turns events into sound and drawing.

import {
  FIELD_W, FIELD_H, DANGER_LINE, PLAYER, COMBO, OVERDRIVE, BULLET, WAVE,
  LIVES_START, HIT_CLEAR_RADIUS, SPARK_BURST_MIN, SPARK_BURST_MAX,
  ENEMY_TYPES, rosterForWave,
} from './config.js';
import { rngRange, rngInt } from './random.js';

export const STEP = 1 / 60;

export function createWorld(rng, opts = {}) {
  const demo = !!opts.demo;
  const world = {
    rng,
    demo,
    time: 0,
    phase: 'fight', // 'fight' | 'banner' | 'over'
    bannerText: '',
    bannerTimer: 0,
    bannerHalf: false,
    wave: 1,
    score: 0,
    combo: 0,
    comboTimer: 0,
    mult: 1,
    overdrive: 0,
    lives: LIVES_START,
    kills: 0,
    grazes: 0,
    player: { x: FIELD_W / 2, y: 620, invuln: 0, fireTimer: 0, flame: 0 },
    bolts: [],
    enemies: [],
    orbs: [],
    sparks: [],
    popups: [],
    spawnQueue: [],
    spawnTimer: 0,
    shake: 0,
    flash: 0,
    flashColor: '#ffffff',
    dangerFlash: 0,
  };
  if (demo) {
    seedDemo(world);
  } else {
    startWave(world, 1);
  }
  return world;
}

function seedDemo(world) {
  // Ambient drift for the title screen: a spread of enemies that wrap at the bottom.
  const kinds = ['drifter', 'weaver', 'diver', 'splitter', 'guardian'];
  for (let i = 0; i < 9; i++) {
    const kind = kinds[i % kinds.length];
    world.enemies.push(makeEnemy(world, kind, rngRange(world.rng, 40, FIELD_W - 40), rngRange(world.rng, -40, 420)));
  }
}

export function startWave(world, n) {
  world.wave = n;
  world.spawnQueue = rosterForWave(n, world.rng);
  world.spawnTimer = 0.4;
  world.phase = 'fight';
}

function makeEnemy(world, kind, x, y) {
  const t = ENEMY_TYPES[kind];
  const e = {
    kind, x, y, hp: t.hp, radius: t.radius, color: t.color, shape: t.shape,
    t: rngRange(world.rng, 0, Math.PI * 2), // sine phase
    baseX: x,
    speed: t.speed * (1 + WAVE.speedScalePerWave * world.wave),
    fireTimer: rngRange(world.rng, WAVE.fireIntervalMin, WAVE.fireIntervalMax),
    diveTarget: null, // diver: {x, y} depth to reach, then the dive vector
    diveVx: 0, diveVy: 0,
    grazed: false,
  };
  if (kind === 'diver') {
    e.diveTarget = { x: rngRange(world.rng, 60, FIELD_W - 60), y: rngRange(world.rng, 120, 330) };
  }
  return e;
}

function feedCombo(world, amount) {
  world.combo += amount;
  world.comboTimer = COMBO.window;
  world.mult = Math.min(COMBO.maxMult, 1 + Math.floor(world.combo / 4));
}

function addScore(world, base, x, y) {
  const danger = y > FIELD_H * DANGER_LINE;
  const points = Math.round(base * world.mult * (danger ? 1.5 : 1));
  world.score += points;
  world.popups.push({
    x, y, text: `+${points}${danger ? ' DANGER' : ''}`,
    life: 0.9, maxLife: 0.9, color: danger ? '#ffb02e' : '#ffffff',
  });
  return points;
}

function burst(world, x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = rngRange(world.rng, 0, Math.PI * 2);
    const sp = rngRange(world.rng, 60, 320);
    world.sparks.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: rngRange(world.rng, 0.3, 0.8), maxLife: 0.8, color,
      size: rngRange(world.rng, 1.5, 3.5),
    });
  }
}

function damageEnemy(world, e, dmg, events) {
  e.hp -= dmg;
  if (e.hp > 0) return false;
  const idx = world.enemies.indexOf(e);
  if (idx >= 0) world.enemies.splice(idx, 1);
  const t = ENEMY_TYPES[e.kind];
  addScore(world, t.score, e.x, e.y);
  feedCombo(world, COMBO.perKill);
  world.overdrive = Math.min(OVERDRIVE.max, world.overdrive + OVERDRIVE.perKill);
  world.kills++;
  burst(world, e.x, e.y, e.color, rngInt(world.rng, SPARK_BURST_MIN, SPARK_BURST_MAX));
  events.push({ type: 'kill', x: e.x, y: e.y, kind: e.kind });
  if (e.kind === 'splitter') {
    for (const dx of [-26, 26]) {
      const shard = makeEnemy(world, 'shard', Math.max(20, Math.min(FIELD_W - 20, e.x + dx)), e.y);
      shard.baseX = shard.x;
      world.enemies.push(shard);
    }
  }
  return true;
}

function fireNova(world, events) {
  let cleared = 0;
  for (const o of world.orbs) {
    burst(world, o.x, o.y, '#22e6ff', 3);
    cleared++;
  }
  world.orbs.length = 0;
  if (cleared > 0) {
    world.score += cleared * OVERDRIVE.novaBulletScore;
    world.popups.push({
      x: FIELD_W / 2, y: 300, text: `NOVA +${cleared * OVERDRIVE.novaBulletScore}`,
      life: 1.1, maxLife: 1.1, color: '#22e6ff',
    });
  }
  // Every enemy takes nova damage; kills award points normally through damageEnemy.
  for (const e of [...world.enemies]) damageEnemy(world, e, OVERDRIVE.novaDamage, events);
  world.overdrive = 0;
  world.flash = 0.35;
  world.flashColor = '#22e6ff';
  world.shake = Math.max(world.shake, 10);
  events.push({ type: 'nova', cleared });
}

function hurtPlayer(world, events) {
  world.lives--;
  world.combo = 0;
  world.comboTimer = 0;
  world.mult = 1;
  world.player.invuln = PLAYER.invulnTime;
  world.shake = 14;
  world.flash = 0.4;
  world.flashColor = '#ff2e4d';
  burst(world, world.player.x, world.player.y, '#ff5b6e', 26);
  // Clear nearby orbs so the player is not hit twice at once.
  world.orbs = world.orbs.filter((o) => {
    const d = Math.hypot(o.x - world.player.x, o.y - world.player.y);
    if (d < HIT_CLEAR_RADIUS) {
      burst(world, o.x, o.y, '#ff3df0', 2);
      return false;
    }
    return true;
  });
  events.push({ type: 'hit', lives: world.lives });
  if (world.lives <= 0) {
    world.phase = 'over';
    events.push({ type: 'gameOver', score: world.score, wave: world.wave, kills: world.kills, grazes: world.grazes });
  }
}

function enemyShoot(world, e) {
  const p = world.player;
  const speed = BULLET.baseSpeed + BULLET.speedPerWave * world.wave;
  const aim = Math.atan2(p.y - e.y, p.x - e.x) + rngRange(world.rng, -BULLET.aimSpread, BULLET.aimSpread);
  world.orbs.push({
    x: e.x, y: e.y, vx: Math.cos(aim) * speed, vy: Math.sin(aim) * speed,
    radius: BULLET.radius, grazed: false,
  });
}

function updateEnemy(world, e, dt, events) {
  const t = ENEMY_TYPES[e.kind];
  e.t += dt;
  if (e.kind === 'diver') {
    if (e.diveTarget) {
      e.y += e.speed * dt;
      e.x += Math.sin(e.t * 1.4) * 24 * dt;
      if (e.y >= e.diveTarget.y) {
        // Lock the dive on the player's current position.
        const dx = world.player.x - e.x;
        const dy = world.player.y - e.y;
        const len = Math.hypot(dx, dy) || 1;
        e.diveVx = (dx / len) * t.diveSpeed;
        e.diveVy = (dy / len) * t.diveSpeed;
        e.diveTarget = null;
      }
    } else {
      e.x += e.diveVx * dt;
      e.y += e.diveVy * dt;
    }
  } else {
    e.y += e.speed * dt;
    if (t.sineAmp > 0) e.x = e.baseX + Math.sin(e.t * t.sineFreq) * t.sineAmp;
  }
  // Shooting enemies fire on a timer scaled by the wave fire rate.
  if (t.shoots && !world.demo) {
    e.fireTimer -= dt;
    if (e.fireTimer <= 0) {
      const rate = Math.min(WAVE.fireRateCap, WAVE.fireRateBase + WAVE.fireRatePerWave * world.wave);
      const interval = rngRange(world.rng, WAVE.fireIntervalMin, WAVE.fireIntervalMax) / (1 + rate);
      e.fireTimer = interval * (t.fireScale ?? 1);
      if (e.y > 0 && e.y < FIELD_H - 40) enemyShoot(world, e);
    }
  }
}

// One fixed step. `input` is {mx, my, mouse, mouseX, mouseY, overdrive}.
// Returns the events of this step for sound and announcements.
export function stepWorld(world, dt, input) {
  const events = [];
  world.time += dt;
  const p = world.player;
  p.flame = rngRange(world.rng, 0.6, 1.4);

  if (world.demo) {
    // Ambient drift: enemies sine-drift and wrap, no collisions, no firing.
    for (const e of world.enemies) {
      e.t += dt;
      const t = ENEMY_TYPES[e.kind];
      e.y += e.speed * 0.6 * dt;
      if (t.sineAmp > 0) e.x = e.baseX + Math.sin(e.t * t.sineFreq) * t.sineAmp;
      if (e.y > FIELD_H + 30) {
        e.y = -30;
        e.baseX = rngRange(world.rng, 40, FIELD_W - 40);
        e.x = e.baseX;
      }
    }
    updateParticles(world, dt);
    return events;
  }

  if (world.phase === 'over') {
    updateParticles(world, dt);
    return events;
  }

  // --- player movement ---
  if (input.mouse) {
    const dx = input.mouseX - p.x;
    const dy = input.mouseY - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      const sp = Math.min(PLAYER.speed * dt, d);
      p.x += (dx / d) * sp;
      p.y += (dy / d) * sp;
    }
  } else {
    p.x += input.mx * PLAYER.speed * dt;
    p.y += input.my * PLAYER.speed * dt;
  }
  p.x = Math.max(PLAYER.radius, Math.min(FIELD_W - PLAYER.radius, p.x));
  p.y = Math.max(PLAYER.minY, Math.min(FIELD_H - PLAYER.radius, p.y));
  if (p.invuln > 0) p.invuln -= dt;

  // --- auto-fire ---
  p.fireTimer -= dt;
  if (p.fireTimer <= 0 && world.phase === 'fight') {
    p.fireTimer = PLAYER.fireInterval;
    world.bolts.push({ x: p.x, y: p.y - 16, vx: 0, vy: -PLAYER.boltSpeed, radius: PLAYER.boltRadius });
    events.push({ type: 'shoot' });
  }

  // --- overdrive nova ---
  if (input.overdrive && world.overdrive >= OVERDRIVE.max && world.phase === 'fight') {
    fireNova(world, events);
  }

  // --- spawning ---
  if (world.phase === 'fight' && world.spawnQueue.length > 0) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      world.spawnTimer = WAVE.spawnInterval;
      const kind = world.spawnQueue.shift();
      world.enemies.push(makeEnemy(world, kind, rngRange(world.rng, 30, FIELD_W - 30), -24));
    }
  }

  // --- enemies ---
  if (world.phase === 'fight') {
    for (const e of [...world.enemies]) updateEnemy(world, e, dt, events);
    // Despawn at the bottom with no penalty.
    world.enemies = world.enemies.filter((e) => e.y < FIELD_H + 40 && e.x > -60 && e.x < FIELD_W + 60);
  }

  // --- bolts ---
  for (const b of world.bolts) {
    b.y += b.vy * dt;
    b.x += b.vx * dt;
  }
  world.bolts = world.bolts.filter((b) => b.y > -20);

  // --- orbs ---
  for (const o of world.orbs) {
    o.x += o.vx * dt;
    o.y += o.vy * dt;
  }
  world.orbs = world.orbs.filter((o) => o.y > -20 && o.y < FIELD_H + 20 && o.x > -20 && o.x < FIELD_W + 20);

  // --- bolt vs enemy ---
  if (world.phase === 'fight') {
    for (const b of [...world.bolts]) {
      for (const e of [...world.enemies]) {
        const d = Math.hypot(b.x - e.x, b.y - e.y);
        if (d < b.radius + e.radius) {
          world.bolts.splice(world.bolts.indexOf(b), 1);
          damageEnemy(world, e, 1, events);
          events.push({ type: 'boltHit', x: b.x, y: b.y });
          break;
        }
      }
    }
  }

  // --- orbs and enemies vs player (graze and hit) ---
  if (world.phase === 'fight' && p.invuln <= 0) {
    for (const o of [...world.orbs]) {
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (d < o.radius + PLAYER.radius) {
        world.orbs.splice(world.orbs.indexOf(o), 1);
        hurtPlayer(world, events);
        break;
      }
      if (!o.grazed && d < PLAYER.grazeRadius + o.radius) {
        o.grazed = true;
        feedCombo(world, COMBO.perGraze);
        world.overdrive = Math.min(OVERDRIVE.max, world.overdrive + OVERDRIVE.perGraze);
        world.grazes++;
        events.push({ type: 'graze', x: o.x, y: o.y });
      }
    }
  }
  if (world.phase === 'fight' && p.invuln <= 0) {
    for (const e of [...world.enemies]) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < e.radius + PLAYER.radius) {
        world.enemies.splice(world.enemies.indexOf(e), 1);
        burst(world, e.x, e.y, e.color, 12);
        hurtPlayer(world, events);
        break;
      }
    }
  }

  // --- combo window ---
  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) {
      world.combo = 0;
      world.mult = 1;
    }
  }

  updateParticles(world, dt);

  // --- wave clear ---
  if (world.phase === 'fight' && world.spawnQueue.length === 0 && world.enemies.length === 0) {
    const bonus = WAVE.clearBonus * world.wave;
    world.score += bonus;
    world.bannerText = `WAVE ${world.wave} CLEAR  +${bonus}`;
    world.bannerTimer = WAVE.clearBannerTime;
    world.bannerHalf = false;
    world.phase = 'banner';
    events.push({ type: 'waveClear', wave: world.wave, bonus });
  }

  // --- banner countdown, then the next wave ---
  if (world.phase === 'banner') {
    world.bannerTimer -= dt;
    if (!world.bannerHalf && world.bannerTimer <= WAVE.clearBannerTime / 2) {
      world.bannerHalf = true;
      world.bannerText = `WAVE ${world.wave + 1}`;
    }
    if (world.bannerTimer <= 0) {
      startWave(world, world.wave + 1);
      events.push({ type: 'waveStart', wave: world.wave });
    }
  }

  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 30);
  if (world.flash > 0) world.flash = Math.max(0, world.flash - dt * 1.4);
  return events;
}

function updateParticles(world, dt) {
  for (const s of world.sparks) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= 0.985;
    s.vy *= 0.985;
    s.life -= dt;
  }
  world.sparks = world.sparks.filter((s) => s.life > 0);
  for (const pp of world.popups) {
    pp.y -= 34 * dt;
    pp.life -= dt;
  }
  world.popups = world.popups.filter((pp) => pp.life > 0);
}
