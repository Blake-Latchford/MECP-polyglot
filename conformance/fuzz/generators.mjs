// fast-check arbitraries for MECP decode inputs and encode fields, built from the latest release:
// its tests.json cases, its patterns.json decode and encode patterns and limits, and its codec's
// maxMessageBytes. The expected answer comes from oracle.mjs. Integer widths (2^31, 2^53, 2^63,
// 2^64) are probes, not limits.
//
//   node generators.mjs decode|encode [--count N] [--seed S] [--out FILE] [--suite DIR]
//   node generators.mjs shrink [--suite DIR]   (a server for fuzz.py; see shrinkServer)
//
// decode prints how many cases of each kind decode as MECP messages and how often each
// convention decodes; encode prints, per field, how many cases changing only that field the
// reference encoder accepts or refuses.
import * as fc from 'fast-check';
import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { decodeCase, encodeCase, loadSuite, representable, suiteOption } from './oracle.mjs';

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

/**
 * Coordinates written at the edge of a GPS limit: the limit plus 1 in the 6th to 20th decimal
 * (past it as written, though a double may read it as the limit itself), the limit with
 * trailing zeros, and values whose 7th decimal rounds onto or past it (§6.6 rounds to 6).
 */
function coordinateEdge({ min, max }) {
  const limits = [max, min].map((limit) => (limit < 0 ? `-${-limit}` : String(limit)));
  return fc.oneof(
    fc.tuple(fc.constantFrom(...limits), fc.integer({ min: 5, max: 19 })).map(([limit, zeros]) => `${limit}.${'0'.repeat(zeros)}1`),
    fc.tuple(fc.constantFrom(...limits), fc.integer({ min: 1, max: 20 })).map(([limit, zeros]) => `${limit}.${'0'.repeat(zeros)}`),
    fc.tuple(fc.constantFrom(...limits), fc.constantFrom('.0000005', '.0000004', '.00000049999', '.0000005000001'))
      .map(([limit, fraction]) => `${limit}${fraction}`),
    fc.tuple(fc.constantFrom(max - 1, -(max - 1)), fc.constantFrom('.9999995', '.9999994', '.99999949', '.9999995000001'))
      .map(([whole, fraction]) => `${whole}${fraction}`),
  );
}

/** Coordinates whose 7th decimal is a rounding tie, or just either side of one. */
const coordinateTie = fc.tuple(fc.constantFrom('', '-'), fc.integer({ min: 0, max: 89 }), digits(6, 6),
  fc.constantFrom('5', '50', '49999999', '5000001')).map(([sign, whole, six, tail]) => `${sign}${whole}.${six}${tail}`);

/** Values at and near the release's limits, and the forms past bugs turned on. */
function boundaryTokens(patterns) {
  const { lat, lon } = patterns.gps.limits;
  const coordinate = (limits) => fc.oneof({ weight: 3, arbitrary: fc.tuple(
    fc.constantFrom('', '', '-', '+', '\u2212', limits.min < 0 ? '-' : ''),
    fc.oneof(fc.constantFrom(0, 1, limits.max - 1, limits.max, limits.max + 1), fc.integer({ min: 0, max: limits.max })),
    fc.oneof(fc.constant(''), fc.constant('.'), digits(1, 20).map((fraction) => `.${fraction}`)),
  ).map(([sign, whole, fraction]) => `${sign}${whole}${fraction}`) },
  { weight: 1, arbitrary: coordinateEdge(limits) }, { weight: 1, arbitrary: coordinateTie });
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

/** Group 1 of strings matching a release encode pattern: a value encode() takes for that field. */
function encodedValue(source) {
  const pattern = anchored(source);
  return fc.stringMatching(pattern).map((token) => pattern.exec(token)[1]);
}

/**
 * Per-field arbitraries of {message, expect} changes. Values keep each field's JSON type and the
 * form decode gives them (freetext/README.md: an encoder is given message and expect), so no
 * sigils, case variants or padding, which only the JS encode() folds; invalid values stay.
 */
function fieldChanges(release) {
  const { patterns, tests } = release;
  const maxBytes = release.codec.maxMessageBytes;
  const scope = patterns.duration.scope;
  const letter = patterns.appDesignator.scopeCategory;
  const seedCodes = [...new Set(tests.flatMap((test) => test.message?.codes ?? []))];
  const code = fc.oneof(fc.constantFrom(...seedCodes), fc.stringMatching(/^[A-Z][0-9]{2}$/));
  const words = [...new Set(tests.flatMap((test) => (test.message?.freetext ?? '').split(' ')).filter(Boolean))];
  const { lat, lon } = patterns.gps.limits;
  const { maxLength } = patterns.callsign.limits;
  const paxCap = patterns.pax.limits.cap;
  const { minMinutes, capMinutes } = patterns.duration.limits;
  const withCode = (fields, wanted, present) => {
    const codes = fields.message.codes.filter((item) => item !== wanted && !(wanted === `${letter}04` && item.startsWith(letter)));
    const next = present ? [...codes, wanted] : codes.length ? codes : [seedCodes[0]];
    return { ...fields, message: { ...fields.message, codes: next } };
  };
  const message = (name, arbitrary) => arbitrary.map((value) => (fields) => ({ ...fields, message: { ...fields.message, [name]: value } }));
  const expect = (name, arbitrary) => arbitrary.map((value) => (fields) => ({ ...fields, expect: { ...fields.expect, [name]: value } }));
  const coordinate = ({ min, max }) => fc.oneof(fc.constantFrom(min, max, min - 1e-6, max + 1e-6, 0, 48.8566125,
    48.85661249999999, 1 / 3, -0.0000005, max - 0.0000005), fc.double({ min: min - 1, max: max + 1, noNaN: true }));
  const freetextForms = fc.oneof(
    fc.constant(''),
    fc.array(fc.constantFrom(...words), { minLength: 1, maxLength: 5 }).map((items) => items.join(' ')),
    fc.tuple(fc.constantFrom(...words), fc.constantFrom('\n', '\r', '\r\n', '\u2028', '\u2029', '\u0085', '\f', '\ufeff', '\t'),
      fc.constantFrom(...words)).map((parts) => parts.join('')),
    fc.tuple(fc.constantFrom(' ', ''), fc.constantFrom(...words), fc.constantFrom(' ', '')).map((parts) => parts.join('')),
    fc.tuple(fc.constantFrom('I75', 'B01', 'M01', 'B52', 'U04', 'i75', 'I-75'), fc.constantFrom(...words))
      .map((parts) => parts.join(' ')),
    fc.tuple(fc.constantFrom('4pax', '48.1,2.3', '@0630', '@de', '~OK1ABC', '#hut', '45min', 'rem', '5 people'),
      fc.constantFrom(...words)).map((parts) => parts.join(' ')),
    fc.tuple(fc.constantFrom(...words), fc.constantFrom(...EMOJI, ...WHITESPACE)).map(([item, extra]) => `${item} ${extra}x`),
  );
  return {
    severity: message('severity', fc.oneof({ weight: 4, arbitrary: fc.integer({ min: 0, max: 3 }) },
      { weight: 1, arbitrary: fc.constantFrom(-1, 4, 9) })),
    codes: message('codes', fc.oneof(
      fc.array(code, { minLength: 1, maxLength: 4 }),
      fc.constant([]),
      fc.array(code, { minLength: 37, maxLength: 60 }),
      fc.tuple(fc.array(code, { minLength: 1, maxLength: 3 }), fc.constantFrom('a01', 'A1', 'A001', 'AA1', '01A', 'A0\u0661', ''))
        .map(([codes, bad]) => [...codes, bad]),
      code.map((item) => [item, item]),
    )),
    freetext: message('freetext', freetextForms),
    appDesignator: fc.tuple(fc.oneof(encodedValue(patterns.appDesignator.encode),
      fc.constantFrom('eta', '1ab', 'a_b', 'a'.repeat(32), 'a'.repeat(33))), fc.boolean())
      .map(([value, scoped]) => (fields) => withCode({ ...fields, expect: { ...fields.expect, appDesignator: value } }, `${letter}04`, scoped)),
    gps: expect('gps', fc.record({ lat: coordinate(lat), lon: coordinate(lon) })),
    timestamp: expect('timestamp', fc.oneof(encodedValue(patterns.timestamp.encode).map((value) => `${value.slice(0, 2)}:${value.slice(2)}`),
      fc.constantFrom('24:00', '23:60', '99:99', '00:60'))),
    language: expect('language', fc.oneof(encodedValue(patterns.language.encode),
      fc.constantFrom('e', 'zh-w', 'abcd', 'en-abcdefghi', 'en-', 'en--us', 'en-a'))),
    callsign: expect('callsign', fc.oneof(encodedValue(patterns.callsign.encode),
      fc.constantFrom('A'.repeat(maxLength), 'A'.repeat(maxLength + 1), `${'A'.repeat(maxLength - 2)}/B`, 'A//B', '/A', 'A/',
        'A\u00c9', 'A-1'))),
    reference: expect('reference', fc.oneof(encodedValue(patterns.reference.encode),
      fc.constantFrom('-x', 'x-', 'a.b', '\u00e9', 'a b'))),
    pax: expect('pax', fc.oneof(fc.integer({ min: 1, max: 1000 }),
      fc.constantFrom(0, -1, 1.5, 2 ** 31 - 1, 2 ** 31, 2 ** 53, ...(paxCap ? [paxCap, paxCap + 1] : [])))),
    duration: fc.tuple(fc.oneof(fc.integer({ min: minMinutes, max: 10000 }),
      fc.constantFrom(minMinutes - 1, 1.5, -5, 2 ** 31 - 1, 2 ** 31, 2 ** 53, ...(capMinutes ? [capMinutes, capMinutes + 1] : []))),
    fc.boolean()).map(([value, scoped]) => (fields) => withCode({ ...fields, expect: { ...fields.expect, duration: value } }, scope, scoped)),
    limit: fc.tuple(fc.integer({ min: -1, max: 1 }), fc.constantFrom('a', 'x y', '\u00e9', '\u20ac')).map(([offset, fill]) => (fields) => {
      const base = release.codec.encode({ ...fields.message, ...fields.expect, freetext: '' }, 1e6);
      const room = base.ok ? maxBytes + offset - base.bytes - 1 : maxBytes;
      return { ...fields, message: { ...fields.message, freetext: room > 0 ? padToBytes('', fill, room) : 'x' } };
    }),
  };
}

/** Seeds and a fixed sample of each field change, so a fuzzer's bytes map to the same fields
 * every time they are replayed against the same release. */
export async function encodeChoices(release, seed = 1, perChange = 64) {
  const seeds = release.tests.filter((test) => test.message).map(({ message, expect }) => ({ message, expect }));
  const changes = {};
  for (const [name, arbitrary] of Object.entries(fieldChanges(release))) {
    changes[name] = await fc.sample(arbitrary, { numRuns: perChange, seed });
  }
  return { seeds, changes };
}

export function encodeArbitrary(release) {
  const seeds = release.tests.filter((test) => test.message).map(({ message, expect }) => ({ message, expect }));
  const changes = fieldChanges(release);
  const change = fc.oneof(...Object.entries(changes).map(([name, arbitrary]) => arbitrary.map((apply) => ({ name, apply }))));
  return fc.tuple(fc.constantFrom(...seeds), fc.array(change, { minLength: 1, maxLength: 3 })).map(([seed, steps]) => ({
    kind: steps.map((step) => step.name).join('+'),
    fields: steps.reduce((fields, step) => step.apply(fields), seed),
  }));
}

// Boundary classes are kept beside the coverage-selected cases: the reference takes the same code
// path for 90 and 45, so coverage can't tell a boundary value from any other on the same side of
// a check, and that is where implementations part ways.
const NEAR_CAP = (cap) => [cap - 1, cap, cap + 1, 2 ** 31 - 1, 2 ** 31, 2 ** 32, 2 ** 53].filter((value, index, all) =>
  value > 0 && all.indexOf(value) === index);

/** Decode inputs by boundary class, each an arbitrary of wire strings. */
export function decodeBoundaryClasses(release) {
  const { patterns, tests } = release;
  const maxBytes = release.codec.maxMessageBytes;
  const { lat, lon } = patterns.gps.limits;
  const scope = patterns.duration.scope;
  const codes = [...new Set(tests.flatMap((test) => test.message?.codes ?? []))];
  const head = fc.tuple(fc.constantFrom('0', '1', '2', '3'), fc.constantFrom(...codes)).map(([level, code]) => `MECP/${level}/${code}`);
  const plainLat = fc.constantFrom('48.8566', '-33.8688', '0.0');
  const plainLon = fc.constantFrom('2.3522', '-70.6693', '0.0');
  const gps = (latitude, longitude) => fc.tuple(head, latitude, fc.constantFrom(',', ', '), longitude)
    .map(([start, a, between, b]) => `${start} ${a}${between}${b}`);
  const paxCap = patterns.pax.limits.cap ?? 2 ** 31 - 1;
  const minutesCap = patterns.duration.limits.capMinutes ?? 2 ** 31 - 1;
  const durations = NEAR_CAP(minutesCap).flatMap((minutes) => [`${minutes}min`, `${Math.floor(minutes / 60)}h`,
    `${Math.ceil(minutes / 60)}h`, `${Math.floor(minutes / 1440)}d`, `${Math.ceil(minutes / 1440)}d`]);
  return {
    'gps latitude limit': gps(coordinateEdge(lat), plainLon),
    'gps longitude limit': gps(plainLat, coordinateEdge(lon)),
    'gps rounding tie': gps(coordinateTie, coordinateTie),
    'pax cap': fc.tuple(head, fc.constantFrom(...NEAR_CAP(paxCap)), fc.constantFrom('', '0', '00'), fc.constantFrom('pax', ' pax'))
      .map(([start, n, zeros, unit]) => `${start} ${zeros}${n}${unit}`),
    'duration cap': fc.tuple(head, fc.constantFrom(...durations), fc.constantFrom('', 'ETA '))
      .map(([start, value, prefix]) => `${start.replace(/\/[A-Z][0-9]{2}$/, `/${scope}`)} ${prefix}${value}`),
    'byte limit': fc.tuple(fc.constantFrom(...tests.filter((test) => test.message).map((test) => test.input)),
      fc.integer({ min: -1, max: 1 }), fc.constantFrom('a', 'x ', '\u00e9', '\u20ac', '\u{1F600}'))
      .filter(([input]) => bytes(input) < maxBytes - 4)
      .map(([input, offset, fill]) => padToBytes(`${input.trimEnd()} `, fill, maxBytes + offset)),
  };
}

/** Encode fields by boundary class, each an arbitrary of {message, expect}. */
export function encodeBoundaryClasses(release) {
  const { patterns, tests } = release;
  const { lat, lon } = patterns.gps.limits;
  const scope = patterns.duration.scope;
  const codes = [...new Set(tests.flatMap((test) => test.message?.codes ?? []))].filter((code) => code !== scope);
  const message = fc.tuple(fc.integer({ min: 0, max: 3 }), fc.constantFrom(...codes))
    .map(([severity, code]) => ({ severity, codes: [code], freetext: '' }));
  const edges = ({ min, max }) => fc.constantFrom(max, min, max + Number.EPSILON * max, min - Number.EPSILON * max,
    max - 0.0000005, max - 0.0000004, max + 0.0000004, max + 0.0000005, max + 1e-6, min - 1e-6, -(max - 0.0000005));
  const ties = fc.constantFrom(48.8566125, 48.85661249999999, 0.0000005, -0.0000005, 1.0000015, 2.5e-7, 179.9999995);
  const at = (expect) => fc.tuple(message, expect).map(([start, fields]) => ({ message: start, expect: fields }));
  const paxCap = patterns.pax.limits.cap ?? 2 ** 31 - 1;
  const minutesCap = patterns.duration.limits.capMinutes ?? 2 ** 31 - 1;
  const limit = fieldChanges(release).limit;
  return {
    'gps latitude limit': at(fc.record({ gps: fc.record({ lat: edges(lat), lon: fc.constantFrom(2.3522, -70.6693) }) })),
    'gps longitude limit': at(fc.record({ gps: fc.record({ lat: fc.constantFrom(48.8566, -33.8688), lon: edges(lon) }) })),
    'gps rounding tie': at(fc.record({ gps: fc.record({ lat: ties.filter((value) => Math.abs(value) <= lat.max), lon: ties }) })),
    'pax cap': at(fc.record({ pax: fc.constantFrom(...NEAR_CAP(paxCap)) })),
    'duration cap': at(fc.record({ duration: fc.constantFrom(...NEAR_CAP(minutesCap)) }))
      .map((fields) => ({ ...fields, message: { ...fields.message, codes: [...fields.message.codes, scope] } })),
    'byte limit': fc.tuple(message, limit).map(([start, apply]) => apply({ message: start, expect: {} })),
  };
}

const SHRINK_CANDIDATES = 100;

/** Whether encode fields keep the form decode gives each value (see fieldChanges). */
export function inExpectForm({ expect }) {
  const trimmed = (value) => typeof value !== 'string' || value === value.trim();
  const lower = ['appDesignator', 'language', 'reference'].every((name) =>
    typeof expect[name] !== 'string' || expect[name] === expect[name].toLowerCase());
  const upper = typeof expect.callsign !== 'string' || expect.callsign === expect.callsign.toUpperCase();
  const sigils = !/^[@~#]/.test(expect.language ?? '') && !(expect.callsign ?? '').startsWith('~')
    && !(expect.reference ?? '').startsWith('#');
  const clock = typeof expect.timestamp !== 'string' || /^[0-9]{2}:[0-9]{2}$/.test(expect.timestamp);
  const folded = !(expect.language ?? '').includes('_') && !/_|--/.test(expect.reference ?? '');
  return Object.values(expect).every(trimmed) && lower && upper && sigils && clock && folded;
}

/**
 * Serves fast-check shrink candidates, each with the reference's answer: one request per stdin
 * line, a JSON array of {mode, value} (value an input string, or {message, expect}), answered
 * with one line holding an array of candidate lists. fast-check shrinks values it didn't
 * generate ("without context"), so a fuzzer's corpus input shrinks the same way.
 */
async function shrinkServer(release) {
  const text = fc.string({ unit: 'binary', maxLength: 100000 });
  const number = fc.oneof(fc.integer(), fc.double({ noNaN: true, noDefaultInfinity: true }));
  const conventions = { appDesignator: text, gps: fc.record({ lat: number, lon: number }), timestamp: text,
    language: text, callsign: text, reference: text, pax: number, duration: number };
  const fields = fc.record({
    message: fc.record({ severity: fc.integer(), codes: fc.array(text), freetext: text }),
    expect: fc.record(conventions, { requiredKeys: [] }),
  });
  const candidates = (mode, value) => {
    // A null convention means not decoded, the same as leaving it out, and can't be shrunk.
    const start = mode === 'decode' ? value : { message: value.message,
      expect: Object.fromEntries(Object.entries(value.expect).filter(([, item]) => item !== null)) };
    const out = [];
    for (const shrunk of (mode === 'decode' ? text : fields).shrink(start, undefined)) {
      const candidate = shrunk.value;
      if (!JSON.stringify(candidate).isWellFormed() || (mode === 'encode' && !inExpectForm(candidate))) continue;
      const record = mode === 'decode' ? decodeCase(release.codec, candidate, 'shrunk')
        : encodeCase(release.codec, { title: 'shrunk', ...candidate });
      if (!representable(record)) continue;
      out.push(record);
      if (out.length === SHRINK_CANDIDATES) break;
    }
    return out;
  };
  for await (const line of createInterface({ input: process.stdin })) {
    const reply = JSON.parse(line).map(({ mode, value }) => candidates(mode, value));
    process.stdout.write(`${JSON.stringify(reply)}\n`);
  }
}

function option(argv, name, fallback) {
  const index = argv.indexOf(name);
  return index === -1 ? fallback : argv[index + 1];
}

function writeRecords(records, out) {
  const text = records.join('\n') + '\n';
  if (out) writeFileSync(out, text);
  else process.stdout.write(text);
}

async function encodeMain(release, count, seed, out) {
  const samples = await fc.sample(encodeArbitrary(release), { numRuns: count, seed });
  const byField = {};
  let accepted = 0;
  const records = samples.map(({ kind, fields }, index) => {
    const record = encodeCase(release.codec, { title: `generated: ${kind} #${index}`, ...fields });
    const outcome = record.canonical === null ? 'refused' : 'accepted';
    if (outcome === 'accepted') accepted++;
    if (!kind.includes('+')) (byField[kind] ??= { accepted: 0, refused: 0 })[outcome]++;
    return JSON.stringify(record);
  });
  writeRecords(records, out);
  console.error(`${release.tag}: ${count} encode cases, seed ${seed}; ${accepted} accepted`);
  console.error('  cases changing one field:');
  for (const [name, tally] of Object.entries(byField)) console.error(`  ${name}: ${tally.accepted} accepted, ${tally.refused} refused`);
}

async function main(argv) {
  if (argv[0] === 'shrink') {
    await shrinkServer(loadSuite(suiteOption(argv)));
    return;
  }
  if (argv[0] !== 'decode' && argv[0] !== 'encode') {
    console.error('usage: node generators.mjs decode|encode [--count N] [--seed S] [--out FILE] [--suite DIR]');
    process.exitCode = 2;
    return;
  }
  const count = Number(option(argv, '--count', 1000));
  const seed = Number(option(argv, '--seed', 1));
  const out = option(argv, '--out', null);
  const release = loadSuite(suiteOption(argv));
  if (argv[0] === 'encode') {
    await encodeMain(release, count, seed, out);
    return;
  }
  const samples = await fc.sample(decodeArbitrary(release), { numRuns: count, seed });
  const byKind = {};
  let unrepresentable = 0;
  const byConvention = Object.fromEntries(release.patterns.decodeOrder.map((name) => [name, 0]));
  let valid = 0;
  const records = samples.flatMap(({ kind, input }, index) => {
    const record = decodeCase(release.codec, input, `generated: ${kind} #${index}`);
    if (!representable(record)) {
      unrepresentable++;
      return [];
    }
    const tally = (byKind[kind] ??= { valid: 0, invalid: 0 });
    tally[record.expect ? 'valid' : 'invalid']++;
    if (record.expect) {
      valid++;
      for (const name of Object.keys(record.expect)) byConvention[name]++;
    }
    return [JSON.stringify(record)];
  });
  writeRecords(records, out);
  console.error(`${release.tag}: ${records.length} decode cases, seed ${seed}; ${valid} MECP messages; `
    + `${unrepresentable} dropped past Number.MAX_SAFE_INTEGER`);
  for (const [kind, { valid: yes, invalid }] of Object.entries(byKind)) console.error(`  ${kind}: ${yes} valid, ${invalid} invalid`);
  for (const [name, decoded] of Object.entries(byConvention)) console.error(`  ${name} decodes in ${decoded} of ${valid} messages`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
