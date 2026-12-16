// LOOPBACK entrypoint (Node 22, standard library only).
// Stages game/ + screenshots/ beside this file into /output (or
// $MAKEFUN_OUTPUT_DIR outside the grader) and writes dossier.json with the
// vendored make.fun library. The game itself is plain static files under
// game/: snapshot vs live-loop spot-the-difference, fully offline.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const repoRoot = fileURLToPath(new URL(".", import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(outDir, { recursive: true });
for (const part of ["game", "screenshots"]) {
  const src = join(repoRoot, part);
  if (!existsSync(src)) throw new Error(`LOOPBACK staging: missing ${part}/ beside main.ts`);
  cpSync(src, join(outDir, part), { recursive: true });
}

// Scorer caps: 4 screenshots max at 256 KiB each, game/ within file/byte caps.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, "dossier.json"), buildDossier(outDir, caps));
  console.log(`LOOPBACK staged to ${outDir} (game, screenshots, dossier.json)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`LOOPBACK dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
