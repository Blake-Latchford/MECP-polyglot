// The @mecp/mecp reference from the latest MECP release gives the expected answer for
// generated decode and encode cases. Nothing here reads MECP main or a client's copy.
//
//   node oracle.mjs fetch                         prints the cache directory of the latest release
//   node oracle.mjs decode <inputs> [--out FILE]  inputs: a directory of one file per input, or
//                                                 JSON Lines of strings or {title, input}
//   node oracle.mjs encode <fields> [--out FILE]  JSON Lines of {title, message, expect}
//   node oracle.mjs check [decode.jsonl]          the release's own cases through both paths; the
//                                                 file (default: those cases) against schema.json
//
// decode lines are schemaVersion 3 cases {title, input, expect, message, canonical}. encode
// lines are {title, message, expect, canonical}: canonical is encode()'s text, or null when
// the reference refuses. Input that isn't well-formed Unicode is skipped and counted.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const CACHE = join(dirname(fileURLToPath(import.meta.url)), '.cache');
const SUPPORTED_SCHEMA_VERSION = 3;
const SUITE_FILES = ['manifest.json', 'tests.json', 'patterns.json', 'schema.json'];

async function fetchOk(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'mecp-polyglot-oracle' } });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

function run(command, args, options = {}) {
  return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...options });
}

/** The latest release's suite files, codec and ajv, cached under .cache/<tag>/. */
export async function fetchRelease() {
  const release = await (await fetchOk('https://api.github.com/repos/mecp-org/MECP/releases/latest')).json();
  const tag = release.tag_name;
  const directory = join(CACHE, tag);
  const freetext = join(directory, 'freetext');
  if (!existsSync(join(directory, 'complete'))) {
    mkdirSync(freetext, { recursive: true });
    for (const name of SUITE_FILES) {
      const url = `https://raw.githubusercontent.com/mecp-org/MECP/${tag}/freetext/${name}`;
      writeFileSync(join(freetext, name), await (await fetchOk(url)).text());
    }
    const manifest = JSON.parse(readFileSync(join(freetext, 'manifest.json'), 'utf8'));
    const [packed] = JSON.parse(run('npm', ['pack', `@mecp/mecp@${manifest.protocolVersion}`, '--json',
      '--pack-destination', directory]));
    run('tar', ['-xzf', join(directory, packed.filename), '-C', directory]);
    run('npm', ['install', '--prefix', join(directory, 'tools'), '--no-package-lock', '--silent', 'ajv@8']);
    writeFileSync(join(directory, 'complete'), `${tag}\n`);
  }
  const manifest = JSON.parse(readFileSync(join(freetext, 'manifest.json'), 'utf8'));
  const codec = await import(pathToFileURL(join(directory, 'package/mecp.js')).href);
  if (manifest.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
    throw new Error(`${tag} has schemaVersion ${manifest.schemaVersion}; this tool reads ${SUPPORTED_SCHEMA_VERSION}`);
  }
  if (codec.protocolVersion !== manifest.protocolVersion || tag !== `v${manifest.protocolVersion}`) {
    throw new Error(`${tag}: manifest ${manifest.protocolVersion}, @mecp/mecp ${codec.protocolVersion}`);
  }
  const read = (name) => JSON.parse(readFileSync(join(freetext, name), 'utf8'));
  return { tag, directory, codec, manifest, tests: read('tests.json'), patterns: read('patterns.json'),
    schema: read('schema.json') };
}

export function decodeCase(codec, input, title) {
  const decoded = codec.decode(input);
  if (!decoded) return { title, input, expect: null, message: null, canonical: null };
  return { title, input, expect: decoded.conventions, message: decoded.message, canonical: decoded.canonical };
}

export function encodeCase(codec, { title, message, expect }) {
  const result = codec.encode({ ...message, ...expect });
  return { title, message, expect, canonical: result.ok ? result.text : null };
}

function readInputs(path) {
  const skipped = { notUtf8: 0, notWellFormed: 0 };
  const inputs = [];
  if (readdirSafe(path)) {
    const utf8 = new TextDecoder('utf-8', { fatal: true });
    for (const name of readdirSync(path).sort()) {
      try {
        inputs.push({ title: `generated: ${name}`, input: utf8.decode(readFileSync(join(path, name))) });
      } catch {
        skipped.notUtf8++;
      }
    }
  } else {
    readJsonLines(path).forEach((line, index) => {
      const entry = typeof line === 'string' ? { input: line } : line;
      if (!entry.input.isWellFormed()) skipped.notWellFormed++;
      else inputs.push({ title: entry.title ?? `generated: #${index}`, input: entry.input });
    });
  }
  return { inputs, skipped };
}

function readdirSafe(path) {
  try {
    readdirSync(path);
    return true;
  } catch {
    return false;
  }
}

function readJsonLines(path) {
  return readFileSync(path, 'utf8').split('\n').filter((line) => line !== '').map((line) => JSON.parse(line));
}

function writeJsonLines(records, out) {
  const text = records.map((record) => JSON.stringify(record)).join('\n') + '\n';
  if (out) writeFileSync(out, text);
  else process.stdout.write(text);
}

function withoutNulls(object) {
  return object && Object.fromEntries(Object.entries(object).filter(([, value]) => value !== null));
}

async function schemaValidator(release) {
  const ajvPath = join(release.directory, 'tools/node_modules/ajv/dist/2020.js');
  const { default: Ajv2020 } = await import(pathToFileURL(ajvPath).href);
  return new Ajv2020({ allErrors: true, strict: true }).compile(release.schema);
}

/** text with its decoded GPS token cut out. */
function withoutGps(codec, text) {
  const decoded = codec.decode(text);
  const gps = decoded?.claims.find((claim) => claim.name === 'gps');
  if (!gps) return text;
  const start = text.length - decoded.freetext.length;
  return text.slice(0, start + gps.start) + text.slice(start + gps.end);
}

async function check(release, file) {
  const { codec, tests } = release;
  const failures = [];
  let encoded = 0;
  let refused = 0;
  // freetext/README.md: the encode path formats expect.gps numbers, while canonicalizing an
  // input rounds the digits as written, so the two may differ in the GPS token alone.
  let gpsFromNumbers = 0;
  for (const test of tests) {
    const got = decodeCase(codec, test.input, test.title);
    if (!isDeepStrictEqual(withoutNulls(got.expect), withoutNulls(test.expect))
      || !isDeepStrictEqual(got.message, test.message) || got.canonical !== test.canonical) {
      failures.push(`decode ${JSON.stringify(test.input)}: got ${JSON.stringify(got)}`);
    }
    if (!test.message) continue;
    const { canonical } = encodeCase(codec, test);
    if (canonical === null) refused++;
    else if (canonical === test.canonical) encoded++;
    else if (test.expect.gps && withoutGps(codec, canonical) === withoutGps(codec, test.canonical)) gpsFromNumbers++;
    else failures.push(`encode ${JSON.stringify(test.input)}: got ${JSON.stringify(canonical)}, case has ${JSON.stringify(test.canonical)}`);
  }
  const records = file ? readJsonLines(file) : tests.map((test) => decodeCase(codec, test.input, test.title));
  const validate = await schemaValidator(release);
  if (!validate(records)) failures.push(`schema: ${JSON.stringify(validate.errors.slice(0, 5))}`);
  console.log(`${release.tag}: ${tests.length} cases decode as released; encode gives ${encoded} canonical forms, `
    + `${gpsFromNumbers} with GPS formatted from numbers, refuses ${refused}; ${records.length} records `
    + `${file ? `in ${basename(file)} ` : ''}checked against schema.json`);
  for (const failure of failures) console.error(failure);
  return failures.length === 0;
}

async function main(argv) {
  const [command, path, ...rest] = argv;
  const outIndex = rest.indexOf('--out');
  const out = outIndex === -1 ? null : rest[outIndex + 1];
  const release = await fetchRelease();
  if (command === 'fetch') {
    console.log(release.directory);
  } else if (command === 'decode' && path) {
    const { inputs, skipped } = readInputs(path);
    writeJsonLines(inputs.map(({ title, input }) => decodeCase(release.codec, input, title)), out);
    console.error(`${release.tag}: ${inputs.length} decode cases; skipped ${skipped.notUtf8} not UTF-8, `
      + `${skipped.notWellFormed} not well-formed`);
  } else if (command === 'encode' && path) {
    const records = readJsonLines(path).map((fields, index) =>
      encodeCase(release.codec, { title: `generated: #${index}`, ...fields }));
    writeJsonLines(records, out);
    console.error(`${release.tag}: ${records.length} encode cases`);
  } else if (command === 'check') {
    process.exitCode = (await check(release, path)) ? 0 : 1;
  } else {
    console.error('usage: node oracle.mjs fetch | decode <inputs> [--out FILE] | encode <fields> [--out FILE] | check [decode.jsonl]');
    process.exitCode = 2;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
