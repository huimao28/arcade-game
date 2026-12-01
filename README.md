# Neon Drift Defender

[![make.fun](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/c/best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/huimao28/arcade-game/rank.svg)](https://make.fun/c/best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/huimao28/arcade-game/reward.svg)](https://make.fun/c/best-arcade-game-20261201-2000)

A neon arcade space shooter built for the [make.fun best arcade game bounty](https://make.fun/c/best-arcade-game-20261201-2000). Pilot a dart ship through escalating waves of neon enemies, graze enemy bullets to feed your combo, and unleash the Overdrive nova when the meter is full.

## How to play

Serve `game/` with any static HTTP server and open `index.html` in a desktop browser:

```sh
cd game && python3 -m http.server 8080
```

- **Move:** Arrow keys / WASD, or steer with the mouse — the ship chases your pointer.
- **Fire:** automatic. Your bolts fly from the nose as fast as you can aim.
- **Graze:** skim enemy bullets (inside the faint ring, outside the hull) to feed the combo and the Overdrive meter.
- **Overdrive:** at a full meter, press Space / Shift or click to fire the nova — every enemy bullet on screen vaporises for +25 each and every enemy takes 2 damage.
- **Danger pay:** kills below the DANGER line (the lower 45% of the field) score ×1.5.
- **Pause:** P or Esc. **Mute:** M. Leaving the tab auto-pauses.

## The game

- Six enemy kinds with distinct shapes, colours and behaviour: the sine-drifting Drifter, the wide-weaving Weaver, the diving Diver, the Splitting Splitter (which bursts into two fast Shards), and the tough ringed Guardian.
- Combo multiplier up to ×8, wave-clear bonuses, floating score popups, screen shake, hit flashes and a synthesised WebAudio soundscape — no audio files, everything is oscillators and noise.
- Best score persists in the browser. Three lives; a hit costs one, clears nearby bullets and grants 2.5 s of invulnerability.
- Staged scenes for screenshots: open `game/?shot=start|play|combo|end&seed=N` and the game plays itself until the scene is ready (`window.__shotReady`).

## Layout

- `game/index.html` — the page; `game/src/` — the game, one job per file:
  - `config.js` — tuning numbers, enemy table, wave roster
  - `random.js` — seeded generator
  - `audio.js` — WebAudio sound engine
  - `input.js` — keyboard / mouse → move vector + action bits
  - `world.js` — pure simulation, fixed 1/60 s steps
  - `render.js` — all drawing, HUD and screens
  - `shots.js` — staged scenes + autopilot
  - `main.js` — boot, fixed-step loop, screen state machine
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `screenshots/` — four renders of the game itself, taken in a browser.

## License

MIT — see [LICENSE](LICENSE).
