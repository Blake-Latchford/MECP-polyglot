// Jazzer.js fuzz functions over the latest release's reference codec, and the runner that seeds
// them, runs them in chunks until a chunk finds no new feature three times, minimises the corpus
// with -merge=1 and annotates it with the reference's answers, then adds a fixed sample of each
// boundary class from generators.mjs, which coverage alone would merge away.
//
//   node target.mjs decode|encode [--seed S] [--chunk SECONDS] [--out FILE] [--suite DIR]
//
// Only the codec's mecp.js is instrumented. Each case also reports its output signature, so
// cases that reach the same code but decode or encode differently are kept apart.
import { FuzzedDataProvider } from '@jazzer.js/core';
import { fuzzer } from '@jazzer.js/fuzzer';
import * as fc from 'fast-check';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeArbitrary, decodeBoundaryClasses, encodeBoundaryClasses, encodeChoices } from './generators.mjs';
import { HERE, decodeCase, encodeCase, loadSuite, representable, suiteOption } from './oracle.mjs';

const JAZZER = join(HERE, 'node_modules/.bin/jazzer');
const SUITE = 'MECP_SUITE';
// Matches the codec as a dependency (node_modules/@mecp/mecp) and in MECP's workspace (packages/mecp).
const CODEC_FILE = 'mecp/mecp.js';
const SIGNATURE_ID = 0x4d454350;
const QUIET_CHUNKS = 3;
const MAX_CHUNKS = 40;
const GENERATED_SEEDS = 2000;
const BOUNDARY_PER_CLASS = 40;
const UTF8 = new TextDecoder('utf-8', { fatal: true });

// Set by the runner for the Jazzer.js process; unset when this file runs as the runner.
const fuzzed = process.env[SUITE] ? loadSuite(process.env[SUITE]) : null;
const choices = fuzzed ? await encodeChoices(fuzzed) : null;

function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (const byte of Buffer.from(text, 'utf8')) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return hash;
}

function reportSignature(signature) {
  // Jazzer.js 4.0.0's exploreState drops a numeric state and throws on a string
  // (jazzer.js#907); this is the call it wraps.
  fuzzer.tracer.tracePcIndir(SIGNATURE_ID, fnv1a(signature));
}

function decodeSignature(record) {
  return record.expect ? `valid:${Object.keys(record.expect).sort().join(',')}` : 'invalid';
}

function encodeSignature(codec, record) {
  if (record.canonical !== null) {
    const encoded = Object.keys(record.expect).filter((name) => record.expect[name] !== null && record.expect[name] !== '');
    const atLimit = Buffer.byteLength(record.canonical, 'utf8') === codec.maxMessageBytes;
    return `accepted:${encoded.sort().join(',')}${atLimit ? ':at the byte limit' : ''}`;
  }
  const result = codec.encode({ ...record.message, ...record.expect }, 1e6);
  return result.ok ? 'refused:over the byte limit' : `refused:${result.error}`;
}

/** The fields a fuzzer input stands for: a release seed and up to three sampled field changes. */
export function fieldsFromBytes(bytes, { seeds, changes }) {
  const provider = new FuzzedDataProvider(Buffer.from(bytes));
  const names = Object.keys(changes);
  let fields = provider.pickValue(seeds);
  const applied = [];
  for (let count = provider.consumeIntegralInRange(0, 3); count > 0; count--) {
    const name = provider.pickValue(names);
    fields = provider.pickValue(changes[name])(fields);
    applied.push(name);
  }
  return { fields, kind: applied.join('+') || 'seed' };
}

// An exception from the reference is a finding, not a fuzzer crash: it becomes a signature, so
// the input is kept and the run goes on, and the runner reports it.
function signatureOf(annotate) {
  try {
    return annotate();
  } catch (error) {
    return `throws:${error?.name}`;
  }
}

export function fuzzDecode(data) {
  let input;
  try {
    input = UTF8.decode(data);
  } catch {
    return;
  }
  reportSignature(signatureOf(() => decodeSignature(decodeCase(fuzzed.codec, input, ''))));
}

export function fuzzEncode(data) {
  const { fields } = fieldsFromBytes(data, choices);
  reportSignature(signatureOf(() => encodeSignature(fuzzed.codec, encodeCase(fuzzed.codec, { title: '', ...fields }))));
}

/** A libFuzzer dictionary line: the token's UTF-8 bytes, printable ASCII as is. */
function dictionaryEntry(token) {
  const escaped = [...Buffer.from(token, 'utf8')].map((byte) => {
    const character = String.fromCharCode(byte);
    if (character === '"' || character === '\\') return `\\${character}`;
    return byte >= 0x20 && byte < 0x7f ? character : `\\x${byte.toString(16).padStart(2, '0')}`;
  }).join('');
  return `"${escaped}"`;
}

async function decodeDictionary(release, seed) {
  const tokens = new Set(['MECP/0/', 'MECP/1/', 'MECP/2/', 'MECP/3/', release.patterns.duration.scope,
    `${release.patterns.appDesignator.scopeCategory}04`, '\t', '\u00a0', '\u3000', '\ufeff', '\r\n', 'ETA ']);
  for (const name of release.patterns.decodeOrder) {
    for (const source of [release.patterns[name].decode].flat()) {
      for (const token of await fc.sample(fc.stringMatching(new RegExp(`^(?:${source})$`)), { numRuns: 8, seed })) {
        if (Buffer.byteLength(token, 'utf8') <= 64) tokens.add(token);
      }
    }
  }
  return [...tokens].map(dictionaryEntry).join('\n') + '\n';
}

function jazzer(release, fn, directories, libFuzzerOptions) {
  const result = spawnSync(JAZZER, [join(HERE, 'target.mjs'), ...directories, '-f', fn, '--includes', CODEC_FILE,
    '--', ...libFuzzerOptions], { cwd: HERE, encoding: 'utf8', env: { ...process.env, [SUITE]: release.suite },
    maxBuffer: 1 << 30 });
  const done = [...result.stderr.matchAll(/DONE +cov: (\d+) ft: (\d+)/g)].at(-1);
  return { status: result.status, stderr: result.stderr, cov: done ? Number(done[1]) : null, ft: done ? Number(done[2]) : null };
}

/** Appends each boundary class's distinct sampled cases to records; returns the count per class. */
async function addBoundaryCases(release, kind, seed, records) {
  const classes = kind === 'decode' ? decodeBoundaryClasses(release) : encodeBoundaryClasses(release);
  const counts = {};
  for (const [name, arbitrary] of Object.entries(classes)) {
    const samples = await fc.sample(arbitrary, { numRuns: BOUNDARY_PER_CLASS, seed });
    const distinct = [...new Map(samples.map((value) => [JSON.stringify(value), value])).values()];
    const cases = distinct.map((value, index) => (kind === 'decode'
      ? decodeCase(release.codec, value, `boundary: ${name} #${index}`)
      : encodeCase(release.codec, { title: `boundary: ${name} #${index}`, ...value }))).filter(representable);
    records.push(...cases);
    counts[name] = cases.length;
  }
  return counts;
}

function option(argv, name, fallback) {
  const index = argv.indexOf(name);
  return index === -1 ? fallback : argv[index + 1];
}

async function main(argv) {
  const kind = argv[0];
  if (kind !== 'decode' && kind !== 'encode') {
    console.error('usage: node target.mjs decode|encode [--seed S] [--chunk SECONDS] [--out FILE] [--suite DIR]');
    process.exitCode = 2;
    return;
  }
  const seed = Number(option(argv, '--seed', 1));
  const chunkSeconds = Number(option(argv, '--chunk', 60));
  const out = option(argv, '--out', null);
  const started = Date.now();
  const release = loadSuite(suiteOption(argv));
  const maxBytes = release.codec.maxMessageBytes;
  const work = join(HERE, '.cache', `select-${kind}`);
  rmSync(work, { recursive: true, force: true });
  const [corpus, seeds, merged] = ['corpus', 'seeds', 'merged'].map((name) => join(work, name));
  for (const directory of [corpus, seeds, merged]) mkdirSync(directory, { recursive: true });

  const common = ['-use_value_profile=1', `-max_len=${5 * maxBytes}`, `-artifact_prefix=${work}/`];
  if (kind === 'decode') {
    // Release inputs start the merged corpus, so it keeps only cases that add to them.
    release.tests.forEach((test, index) => writeFileSync(join(merged, `release-${index}`), test.input));
    release.tests.forEach((test, index) => writeFileSync(join(seeds, `release-${index}`), test.input));
    const generated = await fc.sample(decodeArbitrary(release), { numRuns: GENERATED_SEEDS, seed });
    generated.forEach(({ input }, index) => writeFileSync(join(seeds, `generated-${index}`), input));
    writeFileSync(join(work, 'dictionary'), await decodeDictionary(release, seed));
    common.push(`-dict=${join(work, 'dictionary')}`);
  } else {
    const generated = await fc.sample(fc.uint8Array({ minLength: 2, maxLength: 64 }), { numRuns: GENERATED_SEEDS, seed });
    generated.forEach((bytes, index) => writeFileSync(join(seeds, `generated-${index}`), bytes));
  }
  const fn = kind === 'decode' ? 'fuzzDecode' : 'fuzzEncode';

  let best = -1;
  let quiet = 0;
  let chunks = 0;
  let last = null;
  while (quiet < QUIET_CHUNKS && chunks < MAX_CHUNKS) {
    last = jazzer(release, fn, [corpus, seeds], [`-max_total_time=${chunkSeconds}`, `-seed=${seed + chunks}`, ...common]);
    chunks++;
    if (last.ft === null) {
      const crash = readdirSync(work).filter((name) => /^(crash|timeout|oom)-/.test(name));
      console.error(last.stderr.split('\n').filter((line) => /Exception|Error|SUMMARY/.test(line)).slice(0, 5).join('\n'));
      throw new Error(`chunk ${chunks} stopped without finishing (exit ${last.status}); artifacts: ${crash.join(', ') || 'none'}`);
    }
    quiet = last.ft > best ? 0 : quiet + 1;
    best = Math.max(best, last.ft);
    console.error(`chunk ${chunks}: cov ${last.cov}, ft ${last.ft}, corpus ${readdirSync(corpus).length}`);
  }

  const mergedRun = jazzer(release, fn, [merged, corpus, seeds], ['-merge=1', ...common]);
  if (mergedRun.status !== 0) throw new Error(`merge failed (exit ${mergedRun.status})`);
  const files = readdirSync(merged).filter((name) => !name.startsWith('release-')).sort();
  let skipped = 0;
  let unrepresentable = 0;
  const throws = [];
  const choicesForAnnotation = kind === 'encode' ? await encodeChoices(release) : null;
  const records = [];
  for (const name of files) {
    const bytes = readFileSync(join(merged, name));
    let input;
    if (kind === 'decode') {
      try {
        input = UTF8.decode(bytes);
      } catch {
        skipped++;
        continue;
      }
    }
    const { fields, kind: changed } = kind === 'encode' ? fieldsFromBytes(bytes, choicesForAnnotation) : {};
    try {
      const record = kind === 'decode' ? decodeCase(release.codec, input, `generated: jazzer ${name}`)
        : encodeCase(release.codec, { title: `generated: jazzer ${changed} ${name}`, ...fields });
      if (representable(record)) records.push(record);
      else unrepresentable++;
    } catch (error) {
      throws.push({ file: name, ...(kind === 'decode' ? { input } : { fields }), error: String(error) });
    }
  }
  if (throws.length) {
    const path = `${out ?? join(work, kind)}.throws.jsonl`;
    writeFileSync(path, throws.map((item) => JSON.stringify(item)).join('\n') + '\n');
    console.error(`the reference threw on ${throws.length} inputs: ${path}`);
  }
  const boundaryCounts = await addBoundaryCases(release, kind, seed, records);
  const text = records.map((record) => JSON.stringify(record)).join('\n') + '\n';
  if (out) writeFileSync(out, text);
  else process.stdout.write(text);
  const seconds = Math.round((Date.now() - started) / 1000);
  console.error(`${release.tag}: ${kind} seed ${seed}, ${chunks} chunks of ${chunkSeconds} s, ${seconds} s in all; `
    + `cov ${last.cov}, ft ${best}; corpus ${readdirSync(corpus).length}, merged ${files.length} beyond the release; `
    + `${records.length} records (${Object.entries(boundaryCounts).map(([name, n]) => `${n} ${name}`).join(', ')}); `
    + `${unrepresentable} dropped past Number.MAX_SAFE_INTEGER${skipped ? `, ${skipped} not UTF-8 skipped` : ''}${quiet < QUIET_CHUNKS ? `; stopped at the ${MAX_CHUNKS}-chunk cap` : ''}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
