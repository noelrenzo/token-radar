// A working token-radar-01 entry (Node 22, standard library only).
//
// The program reads the sealed snapshot from /input/snapshot.json (or --input <file|dir>), scores every
// pre-token protocol with the model in lib/model.ts, writes the ranked board to /output/board.json, and
// copies this repository's dashboard/ and screenshots/ to /output. Last, it writes /output/dossier.json,
// the summary the judge reads, with the vendored make.fun library.
//
// The dashboard is a static page, no framework and no network: dashboard/index.html, dashboard/app.css
// and dashboard/app.js read /output/data.js, which this program writes from the same board. A starting
// point, not a winner: it covers the watchlist, states the model and gives every protocol a farm plan.
// Change the model, the page or the plan; keep the gate's shape.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const MAX_SCREENSHOT_BYTES = 512 * 1024;
const MAX_DASHBOARD_SOURCE_BYTES = 60 * 1024;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

function filesBelow(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name);
    const info = statSync(path);
    if (info.isDirectory()) files.push(...filesBelow(path));
    else if (info.isFile()) files.push(path);
  }
  return files;
}

function imageDimensions(bytes: Buffer): { kind: string; width: number; height: number } | null {
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { kind: 'PNG', width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2;
    while (at + 4 < bytes.length) {
      if (bytes[at] !== 0xff) { at++; continue; }
      while (at < bytes.length && bytes[at] === 0xff) at++;
      const marker = bytes[at++]!;
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (at + 2 > bytes.length) return null;
      const segmentLength = bytes.readUInt16BE(at);
      if (segmentLength < 2 || at + segmentLength > bytes.length) return null;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        if (segmentLength < 7) return null;
        return { kind: 'JPEG', height: bytes.readUInt16BE(at + 3), width: bytes.readUInt16BE(at + 5) };
      }
      at += segmentLength;
    }
  }
  return null;
}

/** Re-read emitted files and stop the run if any of the entry's hard gate checks fail. */
function selfCheck(output: string, snapshotSlugs: Set<string>, watchlist: string[]): string[] {
  const errors: string[] = [];
  const boardPath = join(output, 'board.json');
  let rows: unknown[] = [];
  try {
    const parsed = JSON.parse(readFileSync(boardPath, 'utf8')) as { rows?: unknown[] };
    if (!Array.isArray(parsed.rows)) errors.push('board.json must contain a rows array');
    else rows = parsed.rows;
  } catch (e) { errors.push(`board.json cannot be read as UTF-8 JSON (${String(e)})`); }
  if (rows.length < 100 || rows.length > 4_000) errors.push(`board.json has ${rows.length} rows; expected 100..4000`);
  const slugs = new Set<string>(), rankMap = new Map<number, { slug: string; value: number }>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] as Record<string, unknown>;
    if (!r || typeof r !== 'object') { errors.push(`board row ${i + 1} is not an object`); continue; }
    if (typeof r.slug !== 'string' || !snapshotSlugs.has(r.slug)) errors.push(`board row ${i + 1} names an unknown protocol`);
    else if (slugs.has(r.slug)) errors.push(`board repeats slug ${r.slug}`);
    else slugs.add(r.slug);
    if (typeof r.name !== 'string' || !r.name.trim()) errors.push(`board row ${i + 1} has no name`);
    if (!Number.isSafeInteger(r.rank) || (r.rank as number) < 1) errors.push(`board row ${i + 1} has an invalid rank`);
    else if (rankMap.has(r.rank as number)) errors.push(`board repeats rank ${r.rank}`);
    if (!Number.isSafeInteger(r.implied_value_usd) || (r.implied_value_usd as number) <= 0 || (r.implied_value_usd as number) > 100_000_000_000_000) {
      errors.push(`board row ${i + 1} has an invalid implied_value_usd`);
    } else if (Number.isSafeInteger(r.rank)) rankMap.set(r.rank as number, { slug: String(r.slug), value: r.implied_value_usd as number });
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12 ||
      r.farm_steps.some((s) => typeof s !== 'string' || s.trim().length < 20 || s.trim().length > 600)) {
      errors.push(`board row ${i + 1} needs 3..12 farm steps of 20..600 trimmed characters`);
    }
  }
  for (const slug of watchlist) if (!slugs.has(slug)) errors.push(`watchlist protocol is missing: ${slug}`);
  const ordered = [...rankMap.entries()].sort((a, b) => a[0] - b[0]);
  if (ordered.length !== rows.length || ordered.some(([rank], i) => rank !== i + 1)) errors.push('board ranks must be exactly 1..N once each');
  for (let i = 1; i < ordered.length; i++) if (ordered[i]![1].value > ordered[i - 1]![1].value) errors.push(`implied value rises at rank ${ordered[i]![0]}`);
  if (ordered.length > 1 && ordered[0]![1].value === ordered.at(-1)![1].value) errors.push('all board rows have the same implied value');

  const dashboardDir = join(output, 'dashboard'), dashboardFiles = filesBelow(dashboardDir);
  const names = dashboardFiles.map((path) => path.slice(dashboardDir.length + 1).replaceAll('\\', '/'));
  if (!names.includes('index.html') || !names.some((n) => n.endsWith('.css')) || !names.some((n) => n.endsWith('.js'))) errors.push('dashboard needs index.html, a CSS file and a JavaScript file');
  if (dashboardFiles.length > 400) errors.push(`dashboard has ${dashboardFiles.length} files; limit is 400`);
  const dashboardBytes = dashboardFiles.reduce((sum, path) => sum + statSync(path).size, 0);
  if (dashboardBytes > 4 * 1024 * 1024) errors.push(`dashboard totals ${dashboardBytes} bytes; limit is 4 MiB`);
  if (dashboardBytes >= MAX_DASHBOARD_SOURCE_BYTES) errors.push(`dashboard source is ${dashboardBytes} bytes; limit is under 60 KiB`);
  for (const path of dashboardFiles) {
    const name = path.slice(dashboardDir.length + 1);
    if (name.split(/[\\/]/).some((part) => !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(part))) errors.push(`dashboard has an invalid file path: ${name}`);
    const source = readFileSync(path, 'utf8');
    if (/https?:\/\//i.test(source)) errors.push(`dashboard contains an http(s) address: ${name}`);
    if (name.endsWith('.js')) {
      try { new Function(source); } catch (e) { errors.push(`dashboard JavaScript does not parse: ${name} (${String(e)})`); }
    }
  }

  const screenshotsDir = join(output, 'screenshots'), screenshots = filesBelow(screenshotsDir);
  if (screenshots.length < 3 || screenshots.length > 4) errors.push(`screenshots directory has ${screenshots.length} images; expected 3..4`);
  for (const path of screenshots) {
    const name = path.slice(screenshotsDir.length + 1);
    const bytes = readFileSync(path), info = imageDimensions(bytes);
    if (!IMAGE_NAME.test(name)) errors.push(`screenshot has an invalid name: ${name}`);
    if (bytes.length >= MAX_SCREENSHOT_BYTES) errors.push(`screenshot must be under 512 KiB: ${name}`);
    if (!info) errors.push(`screenshot is not a whole PNG or JPEG image: ${name}`);
    else if (Math.max(info.width, info.height) > 1_440 || Math.min(info.width, info.height) < 800) errors.push(`screenshot dimensions are outside 800..1440: ${name} (${info.width}x${info.height})`);
    if (name === '1-board.png' && info && (info.width !== 1_440 || info.height !== 1_440)) errors.push(`1-board.png must be 1440x1440, got ${info.width}x${info.height}`);
    if (name === '1-board.png' && bytes.length >= 350 * 1024) errors.push('1-board.png must be under 350 KiB');
  }
  return errors;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

const selfCheckErrors = selfCheck(out, new Set(snapshot.protocols.map((p) => p.slug)), snapshot.watchlist);
if (selfCheckErrors.length) {
  process.stderr.write(`token radar self-check failed (${selfCheckErrors.length} issue${selfCheckErrors.length === 1 ? '' : 's'}):\n${selfCheckErrors.map((e) => `- ${e}`).join('\n')}\n`);
  process.exit(1);
}

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (3 files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n` +
    `token radar: self-check passed (ranks, values, watchlist, farm steps, screenshots and offline dashboard)\n`,
);
