// main.ts — the hand-in program for the Neon Drift Defender entry (Node 22, stdlib only).
//
// It copies this repository's game/ and screenshots/ into the output directory
// (MAKEFUN_OUTPUT_DIR, or /output in the grader) and writes /output/dossier.json
// with the vendored make.fun library. The dossier is the summary the judge reads:
// the game's sources, its screenshots and the file totals.
//
// Run it locally before submitting:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, from the competition kit: the dossier text is capped at
// 160 KiB, at most 4 screenshots of 256 KiB each, and game/ holds at most
// 993 files, 48 MiB in all, with no path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countTree(dir: string): { entries: number; bytes: number } {
  let entries = 0;
  let bytes = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    for (const e of readdirSync(cur, { withFileTypes: true })) {
      entries++;
      const p = join(cur, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) bytes += lstatSync(p).size;
    }
  }
  return { entries, bytes };
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const game = countTree(join(out, 'game'));
  const shots = existsSync(join(out, 'screenshots'))
    ? readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).length
    : 0;
  console.log(
    `main.ts: wrote ${join(out, 'dossier.json')} ` +
      `(game/: ${game.entries} entries, ${game.bytes} bytes; screenshots/: ${shots} images)`,
  );
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: buildDossier refuses this entry: ${err.message}`);
    console.error(
      'main.ts: check the caps — game/ at most 993 files / 48 MiB / 1000-byte paths, ' +
        'index.html at most 1 MiB, screenshots/ at most 4 images of 256 KiB each.',
    );
    process.exit(1);
  }
  throw err;
}
