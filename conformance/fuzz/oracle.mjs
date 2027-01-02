// The @mecp/mecp reference gives the expected answer for generated decode and encode cases,
// against a suite folder holding a release's freetext files (manifest.json, tests.json,
// patterns.json, schema.json). The codec is the @mecp/mecp dependency and must be the suite's
// protocolVersion; in mecp-org/MECP both are the repo's own freetext/ and packages/mecp.
//
//   node oracle.mjs fetch [--suite DIR]           fills DIR from the latest MECP release, and
//                                                 says if @mecp/mecp needs updating to match
//   node oracle.mjs decode <inputs> [--out FILE]  inputs: a directory of one file per input, or
//                                                 JSON Lines of strings or {title, input}
//   node oracle.mjs encode <fields> [--out FILE]  JSON Lines of {title, message, expect}
//   node oracle.mjs check [decode.jsonl]          the suite's own cases through both paths; the
//                                                 file (default: those cases) against schema.json
//
// --suite defaults to .cache/freetext here. decode lines are schemaVersion 3 cases {title,
// input, expect, message, canonical}. encode lines are {title, message, expect, canonical}:
// canonical is encode()'s text, or null when the reference refuses. Input that isn't
// well-formed Unicode is skipped and counted.
import * as codec from '@mecp/mecp';
import Ajv2020 from 'ajv/dist/2020.js';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_SUITE = join(HERE, '.cache/freetext');
const SUPPORTED_SCHEMA_VERSION = 3;
const SUITE_FILES = ['manifest.json', 'tests.json', 'patterns.json', 'schema.json'];

async function fetchOk(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'mecp-polyglot-oracle' } });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

/** Writes the latest MECP release's suite files into suite; returns the release tag. */
async function fetchLatestSuite(suite) {
  const { tag_name: tag } = await (await fetchOk('https://api.github.com/repos/mecp-org/MECP/releases/latest')).json();
  mkdirSync(suite, { recursive: true });
  for (const name of SUITE_FILES) {
    const url = `https://raw.githubusercontent.com/mecp-org/MECP/${tag}/freetext/${name}`;
    writeFileSync(join(suite, name), await (await fetchOk(url)).text());
  }
  return tag;
}

/** The suite in folder suite, with the codec; refuses a codec of another protocolVersion. */
export function loadSuite(suite = DEFAULT_SUITE) {
  const read = (name) => JSON.parse(readFileSync(join(suite, name), 'utf8'));
  const manifest = read('manifest.json');
  if (manifest.schemaVersion !== SUPPORTED_SCHEMA_VERSION) {
    throw new Error(`${suite} has schemaVersion ${manifest.schemaVersion}; this tool reads ${SUPPORTED_SCHEMA_VERSION}`);
  }
  if (codec.protocolVersion !== manifest.protocolVersion) {
    throw new Error(`${suite} is MECP ${manifest.protocolVersion} but @mecp/mecp is ${codec.protocolVersion}: `
      + `npm install --save-exact @mecp/mecp@${manifest.protocolVersion}`);
  }
  return { tag: `v${manifest.protocolVersion}`, suite, codec, manifest, tests: read('tests.json'),
    patterns: read('patterns.json'), schema: read('schema.json') };
}

/** --suite's value in argv, or the default folder. */
export function suiteOption(argv) {
  const index = argv.indexOf('--suite');
  return index === -1 ? DEFAULT_SUITE : argv[index + 1];
}

/**
 * False when a decoded pax or duration is past Number.MAX_SAFE_INTEGER: there the reference's
 * double isn't the number written, so it can't be the expected answer.
 */
export function representable(record) {
  return !record.expect || ['pax', 'duration'].every((name) => !(record.expect[name] > Number.MAX_SAFE_INTEGER));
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
  if (statSync(path).isDirectory()) {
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
  const validate = new Ajv2020({ allErrors: true, strict: true }).compile(release.schema);
  if (!validate(records)) failures.push(`schema: ${JSON.stringify(validate.errors.slice(0, 5))}`);
  console.log(`${release.tag}: ${tests.length} cases decode as released; encode gives ${encoded} canonical forms, `
    + `${gpsFromNumbers} with GPS formatted from numbers, refuses ${refused}; ${records.length} records `
    + `${file ? `in ${basename(file)} ` : ''}checked against schema.json`);
  for (const failure of failures) console.error(failure);
  return failures.length === 0;
}

async function main(argv) {
  const [command] = argv;
  const path = argv[1]?.startsWith('--') ? undefined : argv[1];
  const outIndex = argv.indexOf('--out');
  const out = outIndex === -1 ? null : argv[outIndex + 1];
  if (command === 'fetch') {
    const tag = await fetchLatestSuite(suiteOption(argv));
    console.log(`${suiteOption(argv)}: ${tag}`);
    loadSuite(suiteOption(argv));
    return;
  }
  const release = loadSuite(suiteOption(argv));
  if (command === 'decode' && path) {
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
    console.error('usage: node oracle.mjs fetch | decode <inputs> | encode <fields> | check [decode.jsonl], with [--suite DIR] [--out FILE]');
    process.exitCode = 2;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
