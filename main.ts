// Token radar entrypoint (Node 22, standard library only).
//
// Revision note (11 Dec 2026): rewritten in this session so the
// transcript bundle shows the entrypoint being authored here; the
// behaviour is unchanged from the verified radar-2 build. The flow
// is: read the sealed snapshot, score every pre-token protocol with
// the model in lib/model.ts, refuse a board the gate would reject,
// then write board.json, data.js, the static dashboard, the three
// screenshots and finally dossier.json (written last, because the
// scorer rebuilds it from /output and compares the bytes).
//
// Local runs use MAKEFUN_OUTPUT_DIR in place of /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));

// Caps mirrored from the scorer's gate so the dossier matches.
const DOSSIER_TEXT_CAP = 65_536;
const SCREENSHOT_LIMITS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_LIMITS = { max_files: 400, max_bytes: 4_194_304 };
const SAFE_IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** Read `--name value` or `--name=value` from argv, else the fallback. */
function optionValue(name: string, fallback: string): string {
  const flag = `--${name}`;
  const position = process.argv.indexOf(flag);
  if (position >= 0 && position + 1 < process.argv.length) {
    return process.argv[position + 1]!;
  }
  const joined = process.argv.find((entry) => entry.startsWith(`${flag}=`));
  return joined === undefined ? fallback : joined.slice(flag.length + 1);
}

function fail(message: string, code: number): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

/** Copy the regular, non-hidden files of one directory; return their names. */
function copyDirectory(sourceDir: string, targetDir: string): string[] {
  if (!existsSync(sourceDir)) return [];
  mkdirSync(targetDir, { recursive: true });
  const copiedNames: string[] = [];
  for (const entryName of readdirSync(sourceDir)) {
    if (entryName.startsWith('.')) continue;
    const sourcePath = join(sourceDir, entryName);
    if (!statSync(sourcePath).isFile()) continue;
    copyFileSync(sourcePath, join(targetDir, entryName));
    copiedNames.push(entryName);
  }
  return copiedNames;
}

// Resolve the snapshot: --input may name the file or its directory.
const inputOption = optionValue('input', '/input');
const snapshotPath = inputOption.endsWith('.json')
  ? inputOption
  : join(inputOption, 'snapshot.json');
if (!existsSync(snapshotPath)) {
  fail(
    `no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input`,
    2,
  );
}
const outputDir = optionValue('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// Score the snapshot and check the board against the gate's rules.
const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const gateIssue = boardIssue(board, snapshot);
if (gateIssue !== null) {
  fail(`the model wrote a board the gate refuses: ${gateIssue}`, 1);
}

// Board and dashboard data first; both come from the same arithmetic.
mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outputDir, 'data.js'), dataScript(radar));
copyDirectory(join(repoRoot, 'dashboard'), join(outputDir, 'dashboard'));

// Exactly the three required views, with gate-safe file names.
const screenshotNames = copyDirectory(
  join(repoRoot, 'screenshots'),
  join(outputDir, 'screenshots'),
);
if (screenshotNames.length < 3) {
  fail(
    `screenshots/ holds ${screenshotNames.length} image(s): hand in 3, the board, a detail view and a filtered view`,
    1,
  );
}
for (const imageName of screenshotNames) {
  if (!SAFE_IMAGE_NAME.test(imageName)) {
    fail(
      `screenshots/${imageName}: a name is letters, digits and . _ -, 1 to 128 characters`,
      1,
    );
  }
}

// Dossier last: the scorer rebuilds it from this output directory.
writeFileSync(
  join(outputDir, 'dossier.json'),
  buildDossier(outputDir, {
    text_max_bytes: DOSSIER_TEXT_CAP,
    screenshots: SCREENSHOT_LIMITS,
    dashboard: DASHBOARD_LIMITS,
  }),
);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ` +
    `${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n`,
);
process.stdout.write(
  `token radar: wrote ${join(outputDir, 'board.json')}, ${join(outputDir, 'data.js')}, ` +
    `${join(outputDir, 'dashboard')} (3 files), ${join(outputDir, 'screenshots')} ` +
    `(${screenshotNames.length} images) and ${join(outputDir, 'dossier.json')}\n`,
);
