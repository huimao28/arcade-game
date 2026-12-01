// main.js — boot, the fixed-step loop, the screen state machine, best-score persistence.
// One job: glue. The simulation lives in world.js, the drawing in render.js,
// the sound in audio.js, the input in input.js and the staged scenes in shots.js.

import { FIELD_W, FIELD_H } from './config.js';
import { mulberry32, rngRange } from './random.js';
import { SoundEngine } from './audio.js';
import { Input } from './input.js';
import { createWorld, stepWorld, STEP } from './world.js';
import { fitCanvas, clientToField, drawFrame } from './render.js';
import { autopilotMove, weakAutopilotMove, shotDone, endShotFallback, SHOT_SEEDS } from './shots.js';

const BEST_KEY = 'neon-drift-defender-best';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const sound = new SoundEngine();

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const shotSeed = Number(params.get('seed') || SHOT_SEEDS[shotMode] || 3);
const rng = mulberry32(shotSeed || (Date.now() % 2147483647));

let best = 0;
try {
  best = Number(localStorage.getItem(BEST_KEY) || 0) || 0;
} catch {
  best = 0;
}

// Parallax stars for the field background.
const stars = [];
for (let i = 0; i < 110; i++) {
  stars.push({
    x: rngRange(rng, 0, FIELD_W),
    y: rngRange(rng, 0, FIELD_H),
    size: rngRange(rng, 1, 2.4),
    alpha: rngRange(rng, 0.3, 1),
    twSpeed: rngRange(rng, 0.8, 3.2),
    phase: rngRange(rng, 0, Math.PI * 2),
    color: ['#ffffff', '#bcd2ff', '#ffd9a0', '#9ff5ff'][Math.floor(rng() * 4)],
  });
}

let view = fitCanvas(canvas);
window.addEventListener('resize', () => {
  view = fitCanvas(canvas);
});

const input = new Input(canvas, (cx, cy) => clientToField(cx, cy, view));

let world;
let screen = 'title';
let shotElapsed = 0;
let shotReadyPaints = 0;
const weakState = { think: 0, move: { mx: 0, my: 0, overdrive: false } };

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function newRun() {
  world = createWorld(mulberry32((Math.random() * 2147483647) | 0));
  screen = 'playing';
  announce('Wave 1. Good luck, pilot.');
}

function startShotWorld() {
  if (shotMode === 'start') {
    world = createWorld(mulberry32(shotSeed), { demo: true });
    screen = 'title';
  } else {
    world = createWorld(mulberry32(shotSeed));
    screen = 'playing';
  }
  announce(`Staged scene ${shotMode}, seed ${shotSeed}.`);
}

if (shotMode) startShotWorld();
else world = createWorld(mulberry32((Math.random() * 2147483647) | 0), { demo: true });

function playEventSound(ev) {
  if (ev.type === 'shoot') sound.shoot();
  else if (ev.type === 'kill') sound.explosion();
  else if (ev.type === 'graze') sound.graze();
  else if (ev.type === 'hit') {
    sound.hit();
    announce(`Hit! ${world.lives} ${world.lives === 1 ? 'life' : 'lives'} left.`);
  } else if (ev.type === 'nova') sound.nova();
  else if (ev.type === 'waveClear') {
    sound.waveClear();
    announce(`Wave ${ev.wave} clear. Bonus ${ev.bonus}.`);
  } else if (ev.type === 'waveStart') {
    announce(`Wave ${ev.wave}.`);
  } else if (ev.type === 'gameOver') {
    sound.gameOver();
    if (world.score > best) {
      best = world.score;
      try {
        localStorage.setItem(BEST_KEY, String(best));
      } catch {
        // Private mode: the best score just does not persist.
      }
    }
    announce(`Game over. Final score ${world.score}. Best ${best}.`);
  }
}

// First gesture unlocks audio.
const unlock = () => sound.ensure();
window.addEventListener('keydown', unlock, { once: true });
window.addEventListener('pointerdown', unlock, { once: true });

// Leaving the tab pauses a live run.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'playing' && !shotMode) {
    screen = 'paused';
    announce('Paused.');
  }
});

let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  acc += dt;

  input.tick(dt);
  const actions = input.drainActions();

  // --- screen state machine (actions are routed by screen) ---
  if (actions.has('mute')) {
    const muted = sound.toggleMute();
    announce(muted ? 'Sound muted.' : 'Sound on.');
  }
  if (actions.has('pause') && !shotMode) {
    if (screen === 'playing') {
      screen = 'paused';
      announce('Paused.');
    } else if (screen === 'paused') {
      screen = 'playing';
      announce('Resumed.');
    }
  }
  if (actions.has('confirm')) {
    sound.ensure();
    if (screen === 'title') newRun();
    else if (screen === 'over') newRun();
    else if (screen === 'paused') {
      screen = 'playing';
      announce('Resumed.');
    }
  }

  // --- fixed-step simulation ---
  // One step of the world, driven by the current input (or the autopilot in shot mode).
  const stepOnce = () => {
    if (screen === 'playing' || (shotMode && screen !== 'over')) {
      let simInput;
      if (shotMode && shotMode !== 'start') {
        if (shotMode === 'end' && endShotFallback(shotElapsed)) {
          simInput = { mx: 0, my: 0, mouse: false, overdrive: false };
        } else if (shotMode === 'end') {
          const m = weakAutopilotMove(world, weakState);
          simInput = { mx: m.mx, my: m.my, mouse: false, overdrive: false };
        } else {
          const m = autopilotMove(world, 0.6, true);
          simInput = { mx: m.mx, my: m.my, mouse: false, overdrive: m.overdrive };
        }
      } else if (shotMode === 'start') {
        simInput = { mx: 0, my: 0, mouse: false, overdrive: false };
      } else {
        const mv = input.moveVector();
        simInput = {
          mx: mv.x, my: mv.y,
          mouse: input.mouseActive, mouseX: input.mouseX, mouseY: input.mouseY,
          overdrive: actions.has('overdrive'),
        };
      }
      const events = stepWorld(world, STEP, simInput);
      for (const ev of events) playEventSound(ev);
      if (world.phase === 'over' && screen === 'playing') screen = 'over';
      if (shotMode) shotElapsed += STEP;
    } else if (screen === 'title' && !shotMode) {
      // The title screen idles over the ambient demo world.
      stepWorld(world, STEP, { mx: 0, my: 0, mouse: false, overdrive: false });
    }
  };

  if (shotMode) {
    // Staged scenes fast-forward: simulate in big chunks per paint so a scene
    // completes even where the browser issues frames slowly (headless software
    // rendering). Real play below is untouched by this.
    let budget = 3600; // up to 60 game-seconds per frame
    while (budget > 0 && !shotDone(shotMode, world, shotElapsed)) {
      stepOnce();
      budget--;
    }
    if (shotDone(shotMode, world, shotElapsed)) shotReadyPaints++;
  } else {
    while (acc >= STEP) {
      acc -= STEP;
      stepOnce();
    }
  }

  drawFrame(ctx, { ...view, screen }, world, stars, best);
  if (shotMode && shotReadyPaints >= 2) window.__shotReady = true;
}

requestAnimationFrame(frame);
