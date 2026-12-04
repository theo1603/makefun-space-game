// main.ts — the entrypoint for Starfall Survey (Node 22, standard library
// only). It hands the game in: it copies this repository's game/ and
// screenshots/ beside it into /output (or $MAKEFUN_OUTPUT_DIR outside the
// grader) and writes /output/dossier.json with buildDossier from the vendored
// make.fun library. The game itself is plain static files under game/ that a
// desktop browser loads offline; this program never touches the network.
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, openSync, closeSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the
// rest refuse an entry the scorer would refuse anyway (too many screenshots
// or one too large; game/ over its file, byte or path caps).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function countGameTree(root: string): { entries: number; bytes: number; problems: string[] } {
  const problems: string[] = [];
  let entries = 0;
  let bytes = 0;
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let listing;
    try {
      listing = readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true });
    } catch {
      problems.push(`dossier: game/${rel === '' ? '' : rel + '/'} cannot be read`);
      continue;
    }
    for (const entry of listing) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries++;
      if (Buffer.byteLength(path) > caps.game_path_max_bytes) {
        problems.push(`dossier cap: game/${path} is a path of ${Buffer.byteLength(path)} bytes (max ${caps.game_path_max_bytes})`);
      }
      const full = join(root, path);
      const st = lstatSync(full);
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) bytes += st.size;
      else problems.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
    }
  }
  return { entries, bytes, problems };
}

function checkScreenshots(dir: string): string[] {
  const problems: string[] = [];
  if (!isDir(dir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return problems;
  }
  const shots = readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > DOSSIER_MAX_IMAGES) problems.push(`dossier cap: screenshots/ has ${shots.length} files (max ${DOSSIER_MAX_IMAGES})`);
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(dir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const size = lstatSync(path).size;
    if (size > DOSSIER_MAX_BYTES) problems.push(`dossier cap: screenshots/${name} is ${size} bytes (max ${DOSSIER_MAX_BYTES})`);
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
  }
  return problems;
}

// Every refusal buildDossier would make of the output directory, one line
// each. buildDossier itself stops at the first; this lists them all so a
// local run shows the whole repair list at once.
function listRefusals(out: string): string[] {
  const problems: string[] = [];
  const gameRoot = join(out, 'game');
  if (!isDir(gameRoot)) {
    problems.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
  } else {
    const tree = countGameTree(gameRoot);
    problems.push(...tree.problems);
    if (tree.entries > caps.game_max_files) problems.push(`dossier cap: game/ has ${tree.entries} files and directories (max ${caps.game_max_files})`);
    if (tree.bytes > caps.game_max_bytes) problems.push(`dossier cap: game/'s files come to ${tree.bytes} bytes (max ${caps.game_max_bytes})`);
    const indexPath = join(gameRoot, 'index.html');
    if (!existsSync(indexPath)) problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (lstatSync(indexPath).size > INDEX_HTML_MAX_BYTES) problems.push(`dossier cap: game/index.html is ${lstatSync(indexPath).size} bytes (max ${INDEX_HTML_MAX_BYTES})`);
  }
  problems.push(...checkScreenshots(join(out, 'screenshots')));
  return problems;
}

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const found = listRefusals(outDir);
  if (found.length === 0) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
  } else {
    console.error(
      [
        `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
        ...found.map((line) => `  ${line}`),
        `(buildDossier stopped at the first it met: ${err.message})`,
      ].join('\n'),
    );
  }
  process.exitCode = 1;
}
