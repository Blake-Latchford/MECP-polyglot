// fast-check arbitraries for MECP decode inputs, built from the latest release: its tests.json
// inputs, its patterns.json decode patterns and limits, and its codec's maxMessageBytes. The
// expected answer comes from oracle.mjs. Integer widths (2^31, 2^53, 2^63, 2^64) are probes,
// not limits.
//
//   node generators.mjs decode [--count N] [--seed S] [--out FILE]
//
// Prints how many cases of each kind decode as MECP messages, and how often each convention
// decodes.
import * as fc from 'fast-check';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { decodeCase, fetchRelease } from './oracle.mjs';

// §6.6 whitespace, §6.1 rule 4 boundaries, and characters that are neither.
const WHITESPACE = ['\t', ' ', '\u00a0', '\u1680', '\u2000', '\u2005', '\u200a', '\u202f', '\u205f', '\u3000'];
const BOUNDARY = [...',.;:!?\'"()[]{}', '\n', '\f', '\r', '\u060c', '\u061b', '\u00ab', '\u2013', '\u2014',
  '\u2018', '\u201d', '\u2026', '\u3001', '\u3002', '\uff0c', '\uff1f'];
const NEITHER = ['\u000b', '\ufeff', '\u200b', '\u2028', '\u2029', '\u0085', '\u180e', '/', '+', '-', '_', '#',
  '@', '~', '\u00b7', '\u2022'];
const TRAILERS = [' ', '\t', '\r', '\n', '\r\n', '\n\r', '\n\n', '\r\r', ' \n', '\n ', '\t\r\n', '\u00a0',
  '\u3000', '\u2028', '\ufeff', '\u000b', '\f', '  ', ' \t ', '\u0085'];
const EMOJI = ['\u{1F198}', '\u{1F600}', '\u{1F1E9}\u{1F1EA}', '\u{1F469}\u200D\u{1F469}\u200D\u{1F467}',
  '\u{1F44D}\u{1F3FD}', '\u2764\uFE0F', '\u{1F6A8}'];
const INTEGER_PROBES = [2 ** 31 - 1, 2 ** 31, 2 ** 53, 2n ** 63n, 2n ** 64n, 10n ** 22n];

const anchored = (source) => new RegExp(`^(?:${source})$`);
const digits = (min, max) => fc.string({ unit: fc.constantFrom(...'0123456789'), minLength: min, maxLength: max });
const bytes = (text) => Buffer.byteLength(text, 'utf8');

function padToBytes(text, fill, target) {
  let out = text;
  while (bytes(out) < target) out += fill;
  const points = Array.from(out);
  while (bytes(points.join('')) > target) points.pop();
  return points.join('');
}

/** Values at and near the release's limits, and the forms past bugs turned on. */
function boundaryTokens(patterns) {
  const { lat, lon } = patterns.gps.limits;
  const coordinate = ({ min, max }) => fc.tuple(
    fc.constantFrom('', '', '-', '+', '\u2212', min < 0 ? '-' : ''),
    fc.oneof(fc.constantFrom(0, 1, max - 1, max, max + 1), fc.integer({ min: 0, max })),
    fc.oneof(fc.constant(''), fc.constant('.'), digits(1, 20).map((fraction) => `.${fraction}`)),
  ).map(([sign, whole, fraction]) => `${sign}${whole}${fraction}`);
  const gps = fc.tuple(coordinate(lat), fc.constantFrom(',', ',', ', ', ',  ', ';', ' ,', ',\u00a0', '\uff0c'),
    coordinate(lon)).map((parts) => parts.join(''));

  const paxCap = patterns.pax.limits.cap;
  const pax = fc.tuple(
    fc.constantFrom(0, 1, 2, 9, 10, ...(paxCap ? [paxCap, BigInt(paxCap) + 1n] : []), ...INTEGER_PROBES),
    fc.constantFrom('', '', '0', '00', '000'),
    fc.constantFrom('pax', 'PAX', ' pax', '  pax', 'paxx'),
    fc.constantFrom('{z}{n}{u}', '{n}.5{u}', '1.{z}{n}{u}', '14:{z}{n}{u}', '@14:{z}{n}{u}', '{n},{n}{u}', '-{n}{u}', '+{n}{u}'),
  ).map(([n, z, u, form]) => form.replaceAll('{z}', z).replaceAll('{n}', n).replaceAll('{u}', u));

  const { minMinutes, capMinutes } = patterns.duration.limits;
  const duration = fc.tuple(
    fc.constantFrom(minMinutes - 1, minMinutes, 2, 45, 59, 60, 90, 1440, 99999,
      ...(capMinutes ? [capMinutes, BigInt(capMinutes) + 1n] : []), ...INTEGER_PROBES),
    fc.constantFrom('min', 'MIN', 'm', 'h', 'H', 'hr', 'hours', 'd', 'days', 's', '', ' min', ' h'),
    fc.constantFrom('{n}{u}', 'ETA {n}{u}', 'eta {n}{u}', 'ETA{n}{u}', 'ETA  {n}{u}', '{n}.5{u}', '{n},5{u}',
      '0{n}{u}', '{n}-{u}', '1h {n}min', '2:{n}h'),
  ).map(([n, u, form]) => form.replaceAll('{n}', n).replaceAll('{u}', u));

  const timestamp = fc.tuple(fc.integer({ min: 0, max: 99 }), fc.integer({ min: 0, max: 99 }),
    fc.constantFrom('@{HH}{MM}', '@{H}:{MM}', '@{HH}:{MM}', '@{H}{MM}', '@{HH}{MM}0', '@{HH}:{M}', '@{HH}{MM}Z',
      '@{HH}.{MM}', '@@{HH}{MM}', '@0{HH}{MM}'))
    .map(([hour, minute, form]) => form.replaceAll('{HH}', String(hour).padStart(2, '0'))
      .replaceAll('{MM}', String(minute).padStart(2, '0')).replaceAll('{H}', hour).replaceAll('{M}', minute));

  const { maxLength } = patterns.callsign.limits;
  const callsign = fc.tuple(
    fc.string({ unit: fc.constantFrom(...'ABCOK19abz'), minLength: 1, maxLength: maxLength + 2 }),
    fc.constantFrom('', '/', '//'), fc.string({ unit: fc.constantFrom(...'ABC19'), maxLength: 4 }),
    fc.constantFrom('', '', '/', '/9', '\u00e9', '-1'),
  ).map(([head, slash, tail, end]) => `~${head}${slash}${tail}${end}`);

  return {
    gps, pax, duration, timestamp, callsign,
    reference: fc.constantFrom('hut', 'Base', 'day2', 'camp9').chain((word) => fc.constantFrom(word, `${word}_camp`,
      `${word}--2`, `${word}__2`, `_${word}`, `${word}-`, `-${word}`, `${word}_-_x`, `${word.toUpperCase()}_A`,
      `${word}\u00e9`, `${word}.2`, '')).map((form) => `#${form}`),
    language: fc.constantFrom('de', 'DE', 'de_AT', 'de-at', 'DE_at', 'zh-TW', 'zh-Hant-TW', 'es-419', 'yue', 'e',
      'zh-W', 'en-abcdefghi', 'en-abcdefgh', 'en-US-x-priv', 'abcd', 'en--US', 'en-', 'en_', '@en', 'en-a')
      .map((tag) => `@${tag}`),
    codeToken: fc.constantFrom('I75', 'B01', 'M01', 'B52', 'U04', 'D01', 'i75', 'I7', 'I750', 'I75x', 'I-75', 'Z99'),
    eta: fc.tuple(fc.constantFrom('eta', 'ETA', 'Eta', 'etas', 'et'),
      fc.constantFrom('45min', '2h', '1h30min', '2d', '45', '45 min', '@en 45min', '45min 2h', ''))
      .map(([word, value]) => `${word} ${value}`.trim()),
    emoji: fc.tuple(fc.constantFrom(...EMOJI), fc.constantFrom('', ' ', '\u00a0'), fc.constantFrom('@1430', '4pax', '#hut', 'x'))
      .map((parts) => parts.join('')),
  };
}

export function decodeArbitrary(release) {
  const { patterns, tests } = release;
  const maxBytes = release.codec.maxMessageBytes;
  const seeds = tests.map((test) => test.input);
  const seedWords = [...new Set(seeds.flatMap((input) => input.split(' ').slice(1)).filter(Boolean))];
  const seedCodes = [...new Set(tests.flatMap((test) => test.message?.codes ?? []))];
  const scopeCodes = [patterns.duration.scope, `${patterns.appDesignator.scopeCategory}04`];

  const fromPatterns = patterns.decodeOrder.map((name) =>
    fc.oneof(...[patterns[name].decode].flat().map((source) => fc.stringMatching(anchored(source)))));
  const word = fc.oneof(
    { weight: 3, arbitrary: fc.oneof(...fromPatterns) },
    { weight: 3, arbitrary: fc.oneof(...Object.values(boundaryTokens(patterns))) },
    { weight: 3, arbitrary: fc.constantFrom(...seedWords) },
    { weight: 1, arbitrary: fc.string({ unit: 'grapheme', minLength: 1, maxLength: 6 }) },
  );
  const separator = fc.oneof(
    { weight: 8, arbitrary: fc.constant(' ') },
    { weight: 2, arbitrary: fc.tuple(fc.constantFrom(...WHITESPACE, ...BOUNDARY, ...NEITHER), fc.integer({ min: 1, max: 3 }))
      .map(([character, count]) => character.repeat(count)) },
  );
  const code = fc.oneof(
    { weight: 6, arbitrary: fc.oneof(fc.constantFrom(...seedCodes, ...scopeCodes), fc.stringMatching(/^[A-Z][0-9]{2}$/)) },
    { weight: 1, arbitrary: fc.constantFrom('r03', 'u04', 'U4', 'U100', 'U0A', 'a01', 'A1') },
  );
  const severity = fc.oneof({ weight: 9, arbitrary: fc.constantFrom('0', '1', '2', '3') },
    { weight: 1, arbitrary: fc.constantFrom('4', '9', 'x', '') });
  const trailer = fc.oneof({ weight: 4, arbitrary: fc.constant('') }, { weight: 1, arbitrary: fc.constantFrom(...TRAILERS) });
  const joined = (items) => items.map(([between, item]) => between + item).join('');

  const built = fc.tuple(severity, code, fc.array(fc.tuple(separator, code), { maxLength: 4 }),
    fc.array(fc.tuple(separator, word), { maxLength: 6 }), trailer)
    .map(([level, first, codes, words, end]) => `MECP/${level}/${first}${joined(codes)}${joined(words)}${end}`);

  const seeded = fc.tuple(fc.constantFrom(...seeds), fc.array(fc.tuple(fc.nat(), word, separator), { minLength: 1, maxLength: 4 }),
    trailer).map(([input, inserts, end]) => {
    const parts = input.split(' ');
    for (const [position, token, between] of inserts) parts.splice(1 + (position % parts.length), 0, `${token}${between === ' ' ? '' : between}`);
    return parts.join(' ') + end;
  });

  const limit = fc.tuple(fc.oneof(built, fc.constantFrom(...seeds)), fc.integer({ min: -1, max: 3 }),
    fc.constantFrom('a', 'x ', '\u00e9', '\u20ac', '\u{1F600}', '\u3000', ' ', '4pax '))
    .map(([message, offset, fill]) => padToBytes(`${message} `, fill, maxBytes + offset));

  const long = fc.oneof(
    fc.tuple(built, fc.constantFrom(2, 5), fc.array(word, { minLength: 1, maxLength: 8 })).map(([message, factor, words]) => {
      let out = message;
      for (let index = 0; bytes(out) < factor * maxBytes; index++) out += ` ${words[index % words.length]}`;
      return out;
    }),
    fc.tuple(severity, fc.array(code, { minLength: 10, maxLength: 200 }), fc.constantFrom(' ', '  ', '\t', '\u00a0'),
      fc.array(word, { maxLength: 3 }))
      .map(([level, codes, between, words]) => `MECP/${level}/${codes.join(between)}${words.map((item) => ` ${item}`).join('')}`),
  );

  const kinds = { built, seeded, limit, long };
  return fc.oneof(
    ...Object.entries(kinds).map(([kind, arbitrary], index) => ({
      weight: [4, 4, 1, 1][index],
      arbitrary: arbitrary.filter((input) => input.isWellFormed()).map((input) => ({ kind, input })),
    })),
  );
}

function option(argv, name, fallback) {
  const index = argv.indexOf(name);
  return index === -1 ? fallback : argv[index + 1];
}

async function main(argv) {
  if (argv[0] !== 'decode') {
    console.error('usage: node generators.mjs decode [--count N] [--seed S] [--out FILE]');
    process.exitCode = 2;
    return;
  }
  const count = Number(option(argv, '--count', 1000));
  const seed = Number(option(argv, '--seed', 1));
  const out = option(argv, '--out', null);
  const release = await fetchRelease();
  const samples = await fc.sample(decodeArbitrary(release), { numRuns: count, seed });
  const byKind = {};
  const byConvention = Object.fromEntries(release.patterns.decodeOrder.map((name) => [name, 0]));
  let valid = 0;
  const records = samples.map(({ kind, input }, index) => {
    const record = decodeCase(release.codec, input, `generated: ${kind} #${index}`);
    const tally = (byKind[kind] ??= { valid: 0, invalid: 0 });
    tally[record.expect ? 'valid' : 'invalid']++;
    if (record.expect) {
      valid++;
      for (const name of Object.keys(record.expect)) byConvention[name]++;
    }
    return JSON.stringify(record);
  });
  const text = records.join('\n') + '\n';
  if (out) writeFileSync(out, text);
  else process.stdout.write(text);
  console.error(`${release.tag}: ${count} decode cases, seed ${seed}; ${valid} MECP messages`);
  for (const [kind, { valid: yes, invalid }] of Object.entries(byKind)) console.error(`  ${kind}: ${yes} valid, ${invalid} invalid`);
  for (const [name, decoded] of Object.entries(byConvention)) console.error(`  ${name} decodes in ${decoded} of ${valid} messages`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
