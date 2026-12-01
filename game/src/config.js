// config.js — every tuning number, the enemy table and the wave roster.
// One job: numbers. No DOM, no drawing, no simulation logic lives here.

export const FIELD_W = 960;
export const FIELD_H = 720;
export const DANGER_LINE = 0.55; // kills below this fraction of the height pay x1.5

export const PLAYER = {
  radius: 11,
  grazeRadius: 30,
  speed: 430,
  minY: 300,
  fireInterval: 0.13,
  boltSpeed: 660,
  boltRadius: 4,
  invulnTime: 2.5,
};

export const COMBO = {
  window: 3.5, // seconds; refreshed on every feed
  perKill: 3,
  perGraze: 1,
  maxMult: 8, // multiplier = 1 + floor(combo / 4), capped here
};

export const OVERDRIVE = {
  max: 100,
  perKill: 5,
  perGraze: 2,
  novaDamage: 2, // damage dealt to every enemy on the field
  novaBulletScore: 25, // flat points per enemy bullet vaporised
};

export const BULLET = {
  baseSpeed: 215,
  speedPerWave: 7,
  aimSpread: 0.12, // radians of random spread around the aim at the player
  radius: 5,
};

export const WAVE = {
  spawnInterval: 0.32, // seconds between spawns from the queue
  clearBannerTime: 2.2, // seconds the wave-clear banner stays up
  clearBonus: 500, // multiplied by the wave number
  fireRateBase: 0.22, // enemy fire rate starts here and grows 0.03 per wave
  fireRatePerWave: 0.03,
  fireRateCap: 0.6,
  fireIntervalMin: 1.6, // seconds between shots, before the rate scales it
  fireIntervalMax: 3.2,
  speedScalePerWave: 0.02, // enemy speed x (1 + 0.02 * wave)
};

export const LIVES_START = 3;
export const HIT_CLEAR_RADIUS = 130; // orbs cleared around the ship on a hit
export const SPARK_BURST_MIN = 14;
export const SPARK_BURST_MAX = 26;

// Enemy table: shape, colour, health, score, movement and shooting behaviour.
// hp is the hits a bolt must land; score is the base before multiplier and danger pay.
export const ENEMY_TYPES = {
  drifter: {
    hp: 1, score: 100, color: '#22e6ff', shape: 'triangle', radius: 15,
    speed: 55, sineAmp: 42, sineFreq: 1.3, shoots: false,
  },
  weaver: {
    hp: 1, score: 150, color: '#ff3df0', shape: 'diamond', radius: 15,
    speed: 85, sineAmp: 140, sineFreq: 2.1, shoots: true,
  },
  diver: {
    hp: 1, score: 200, color: '#ffb02e', shape: 'hexagon', radius: 16,
    speed: 70, sineAmp: 0, sineFreq: 0, shoots: true, diveSpeed: 265,
  },
  splitter: {
    hp: 2, score: 150, color: '#39ff88', shape: 'square', radius: 17,
    speed: 50, sineAmp: 30, sineFreq: 1.0, shoots: false,
  },
  shard: {
    hp: 1, score: 50, color: '#7dffb0', shape: 'triangle', radius: 9,
    speed: 175, sineAmp: 18, sineFreq: 2.6, shoots: false,
  },
  guardian: {
    hp: 3, score: 300, color: '#c9a7ff', shape: 'ring', radius: 22,
    speed: 34, sineAmp: 0, sineFreq: 0, shoots: true, fireScale: 0.55,
  },
};

// Wave roster for wave N, shuffled with the run's seeded generator.
export function rosterForWave(n, rng) {
  const list = [];
  const add = (kind, count) => {
    for (let i = 0; i < count; i++) list.push(kind);
  };
  add('drifter', 4 + n);
  if (n >= 2) {
    add('weaver', 2 + Math.floor(n / 2));
    add('diver', 1 + Math.floor(n / 2));
  }
  if (n >= 3) add('splitter', Math.floor(n / 2));
  if (n >= 4) add('guardian', Math.floor((n - 2) / 2));
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}
