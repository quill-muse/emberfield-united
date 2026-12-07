// Emberfield United — hand-in program for the make.fun soccer bounty.
//
// The entry itself is the `game/` folder next to this file: plain static
// files (an index.html plus ES modules, no build step, no network) with
// three screenshots in `screenshots/`. Running this program copies both
// folders into the output directory and writes `dossier.json` there with
// the vendored make.fun library, so the judges receive exactly the bytes
// the scorer expects.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Without MAKEFUN_OUTPUT_DIR the output defaults to /output, which is
// where the grader's container looks for it.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this competition, mirrored so buildDossier refuses
// locally anything the scorer would refuse remotely (too many or too-large
// screenshots, an oversized game tree, overlong paths).
const dossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntry() {
  // Fail fast with a readable reason when the entry is incomplete: a
  // missing game/index.html would otherwise surface only as a scorer
  // refusal on bytes nobody gets to read.
  if (!existsSync(join(repoDir, 'game', 'index.html'))) {
    console.error('hand-in aborted: game/index.html is missing beside main.ts');
    process.exit(1);
  }
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
  const shotsDir = join(repoDir, 'screenshots');
  if (existsSync(shotsDir)) {
    mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
    cpSync(shotsDir, join(outputDir, 'screenshots'), { recursive: true });
  }
}

copyEntry();

try {
  const dossier = buildDossier(outputDir, dossierCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`handed in: game/ + screenshots/ + dossier.json -> ${outputDir}`);
} catch (error) {
  if (error instanceof DossierError) {
    // Surface the refusal in plain words; the grader discards this output,
    // so a local run is the place to read it before submitting.
    console.error(`hand-in refused: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
