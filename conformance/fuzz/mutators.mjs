// Case generator: mutates the latest release's tests.json inputs (decode) or each case's
// message and expect (encode), and takes the expected answer from oracle.mjs. Mutation works
// on code points, so no lone surrogate is produced. Boundary values come from the release's
// patterns.json limits and the codec's maxMessageBytes; integer widths (2^31, 2^53, 2^63,
// 2^64) are probes, not limits.
//
//   node mutators.mjs decode|encode [--count N] [--seed S] [--max-chain K] [--out FILE]
//
// Prints, for each mutator, how many cases containing it decode as MECP messages or not
// (decode), or are accepted or refused by the reference encoder (encode).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { decodeCase, encodeCase, fetchRelease } from './oracle.mjs';

/** mulberry32: small, seedable, and the same on every Node. */
export function randomSource(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const int = (n) => Math.floor(next() * n);
  return { int, pick: (list) => list[int(list.length)], chance: (p) => next() < p };
}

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
const ENVELOPE = /^(MECP\/[0-9]\/)([A-Za-z][0-9]{2}(?:[ \t][A-Za-z][0-9]{2})*)(?:[ \t](.*))?$/s;

function split(text) {
  const match = ENVELOPE.exec(text);
  return match && { head: match[1], codes: match[2].split(/[ \t]/), freetext: match[3] ?? '' };
}

function join({ head, codes, freetext }) {
  return head + codes.join(' ') + (freetext ? ` ${freetext}` : '');
}

function parts(text) {
  return split(text) ?? { head: 'MECP/1/', codes: ['A01'], freetext: text };
}

function withToken(random, text, token) {
  const message = parts(text);
  const words = message.freetext ? message.freetext.split(' ') : [];
  words.splice(random.int(words.length + 1), 0, token);
  return join({ ...message, freetext: words.join(' ') });
}

function withCode(message, code) {
  return message.codes.includes(code) ? message : { ...message, codes: [...message.codes, code] };
}

function digits(random, count) {
  return Array.from({ length: count }, () => random.pick('0123456789')).join('');
}

function padToBytes(text, fill, target) {
  const bytes = (value) => Buffer.byteLength(value, 'utf8');
  let out = text;
  while (bytes(out) < target) out += fill;
  const points = Array.from(out);
  while (bytes(points.join('')) > target) points.pop();
  return points.join('');
}

function separator(random, text) {
  const points = Array.from(text);
  const spaces = points.flatMap((point, index) => (point === ' ' ? [index] : []));
  const index = spaces.length ? random.pick(spaces) : points.length;
  const run = random.pick(random.pick([WHITESPACE, BOUNDARY, NEITHER])).repeat(random.pick([1, 1, 1, 2, 3]));
  points.splice(index, random.chance(0.7) ? 1 : 0, run);
  return points.join('');
}

function trailing(random, text) {
  return text.replace(/ +$/, '') + Array.from({ length: random.pick([1, 1, 2]) }, () => random.pick(TRAILERS)).join('');
}

function order(random, text, context) {
  const message = split(text);
  if (!message) return text;
  const words = message.freetext ? message.freetext.split(' ') : [];
  const donor = split(random.pick(context.seeds));
  if (donor?.freetext && random.chance(0.5)) words.splice(random.int(words.length + 1), 0, random.pick(donor.freetext.split(' ')));
  const shuffle = (list) => list.map((item) => [random.int(1e9), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
  return join({ ...message, codes: random.chance(0.3) ? shuffle(message.codes) : message.codes, freetext: shuffle(words).join(' ') });
}

function coordinate(random, { min, max }) {
  const whole = random.pick([0, 1, max - 1, max, max + 1, random.int(max + 1)]);
  const decimals = random.pick([0, 1, 4, 5, 6, 7, 8, 9, 12, 17, 20]);
  const fraction = Array.from({ length: decimals }, () => random.pick('0000059999')).join('');
  const sign = random.pick(['', '', '-', '+', '\u2212', min < 0 ? '-' : '']);
  const zeros = random.chance(0.1) ? random.pick(['0', '00']) : '';
  return `${sign}${zeros}${whole}${decimals ? `.${fraction}` : random.pick(['', '.'])}`;
}

function gps(random, text, context) {
  const { lat, lon } = context.patterns.gps.limits;
  const between = random.pick([',', ',', ', ', ',  ', ';', ' ,', ',\u00a0', '\uff0c']);
  return withToken(random, text, `${coordinate(random, lat)}${between}${coordinate(random, lon)}`);
}

function timestamp(random, text) {
  const hour = random.pick([random.int(24), 0, 23, 24, 25, 29, 99]);
  const minute = random.pick([0, 59, 60, 99, random.int(60)]);
  const h2 = String(hour).padStart(2, '0');
  const m2 = String(minute).padStart(2, '0');
  const form = random.pick([`@${h2}${m2}`, `@${hour}:${m2}`, `@${h2}:${m2}`, `@${hour}${m2}`, `@${h2}${m2}0`,
    `@${h2}:${minute}`, `@${h2}${m2}Z`, `@${h2}.${m2}`, `@@${h2}${m2}`, `@${String(hour).padStart(3, '0')}${m2}`]);
  return withToken(random, text, form);
}

function duration(random, text, context) {
  const scope = context.patterns.duration.scope;
  const { minMinutes, capMinutes } = context.patterns.duration.limits;
  let message = parts(text);
  if (random.chance(0.8)) message = withCode(message, random.pick([scope, scope, scope.toLowerCase()]));
  const n = random.pick([minMinutes - 1, minMinutes, 2, 5, 15, 30, 45, 59, 60, 90, 120, 1440, 99999,
    ...(capMinutes ? [capMinutes, BigInt(capMinutes) + 1n] : []), ...INTEGER_PROBES]);
  const unit = random.pick(['min', 'MIN', 'Min', 'm', 'M', 'h', 'H', 'hr', 'hrs', 'hour', 'hours', 'd', 'D', 'day',
    'days', 's', '', ' min', ' h']);
  const h = random.pick([0, 1, 2, 23, 24, 99]);
  const mm = random.pick([0, 5, 30, 59, 60, 75]);
  const form = random.pick([`${n}${unit}`, `${n}${unit}`, `ETA ${n}${unit}`, `eta ${n}${unit}`, `ETA${n}${unit}`,
    `ETA  ${n}${unit}`, `${h}h${mm}min`, `${h}h${mm}`, `${h}H${mm}MIN`, `${h}:${String(mm).padStart(2, '0')}h`,
    `${h}:${String(mm).padStart(2, '0')}`, `${n}.5${unit}`, `${n},5${unit}`, `0${n}${unit}`, `${h}h ${mm}min`,
    `${n}-${unit}`]);
  return withToken(random, join(message), form);
}

function userCode(random, text, context) {
  const letter = context.patterns.appDesignator.scopeCategory;
  const message = parts(text);
  const code = random.pick([`${letter}01`, `${letter}04`, `${letter}99`, `${letter}00`, `${letter.toLowerCase()}04`,
    `${letter}4`, `${letter}100`, `${letter}0A`]);
  const codes = random.chance(0.7) ? [...message.codes] : [];
  codes.splice(random.int(codes.length + 1), 0, code);
  const alphabet = random.pick(['abcxyz', 'ABC019', 'a-_.b', 'a/b:c', '\u00e9\u00fc', 'app']);
  const designator = Array.from({ length: random.pick([1, 2, 8, 31, 32, 33, 40]) }, () => random.pick(Array.from(alphabet))).join('');
  const freetext = random.chance(0.8) ? [designator, message.freetext].filter(Boolean).join(' ') : message.freetext;
  return join({ ...message, codes, freetext });
}

function length(random, text, context) {
  const target = random.pick([context.maxBytes - 1, context.maxBytes, context.maxBytes + 1, context.maxBytes + 2,
    context.maxBytes + 3, 256]);
  const fill = random.pick(['a', 'x ', '\u00e9', '\u20ac', '\u{1F600}', '\u3000', ' ', '4pax ']);
  const message = split(text);
  if (message?.freetext && random.chance(0.5)) {
    // Push the original freetext to the end so its conventions straddle the limit.
    const padding = padToBytes(join({ ...message, freetext: '' }) + ' ', fill, target).slice(join({ ...message, freetext: '' }).length + 1);
    return join({ ...message, freetext: padding + message.freetext });
  }
  return padToBytes(message && !message.freetext ? `${text} ` : text, fill, target);
}

function pax(random, text, context) {
  const { cap } = context.patterns.pax.limits;
  const n = random.pick([0, 1, 2, 9, 10, ...(cap ? [cap, BigInt(cap) + 1n] : []), ...INTEGER_PROBES]);
  const zeros = random.pick(['', '', '0', '00', '000']);
  const form = random.pick([`${zeros}${n}pax`, `${zeros}${n}PAX`, `${zeros}${n} pax`, `${zeros}${n}  pax`,
    `${n}.5pax`, `${zeros}1.${n}pax`, `14:${zeros}${n} pax`, `@14:${zeros}${n}pax`, `${n},${n}pax`, `${n}paxx`,
    `-${n}pax`, `+${n}pax`]);
  return withToken(random, text, form);
}

function callsign(random, text, context) {
  const { maxLength } = context.patterns.callsign.limits;
  const size = random.pick([1, maxLength - 1, maxLength, maxLength + 1, 3, 6]);
  const body = Array.from({ length: size }, () => random.pick(Array.from('ABCOK19abz'))).join('');
  const slash = random.int(Math.max(1, size - 1)) + 1;
  const form = random.pick([body, `${body.slice(0, slash)}/${body.slice(slash)}`, `${body.slice(0, slash)}//${body.slice(slash)}`,
    `/${body}`, `${body}/`, `${body.slice(0, slash)}/${body.slice(slash)}/9`, `${body}\u00e9`, `${body}-1`]);
  return withToken(random, text, `~${form}`);
}

function reference(random, text) {
  const word = random.pick(['hut', 'Base', 'day2', 'x', 'camp9']);
  const form = random.pick([word, `${word}_camp`, `${word}--2`, `${word}__2`, `_${word}`, `${word}-`, `-${word}`,
    `${word}_-_x`, `${word.toUpperCase()}_A`, `${word}\u00e9`, `${word}.2`, '']);
  return withToken(random, text, `#${form}`);
}

function language(random, text) {
  const tag = random.pick(['de', 'DE', 'de_AT', 'de-at', 'DE_at', 'zh-TW', 'zh-Hant-TW', 'es-419', 'yue', 'e', 'zh-W',
    'en-abcdefghi', 'en-abcdefgh', 'en-US-x-priv', 'abcd', 'en--US', 'en-', 'en_', '@en', 'en-a']);
  return withToken(random, text, `@${tag}`);
}

function codeToken(random, text) {
  const message = parts(text);
  const token = random.pick(['I75', 'B01', 'M01', 'B52', 'U04', 'D01', 'i75', 'I7', 'I750', 'I75x', 'I-75', 'Z99']);
  return join({ ...message, freetext: [token, message.freetext].filter(Boolean).join(' ') });
}

function emoji(random, text) {
  const message = split(text);
  if (!message?.freetext) return withToken(random, text, random.pick(EMOJI));
  const words = message.freetext.split(' ');
  const index = random.int(words.length);
  words[index] = random.pick(EMOJI) + random.pick(['', ' ', '\u00a0']) + words[index];
  return join({ ...message, freetext: words.join(' ') });
}

function eta(random, text, context) {
  const letter = context.patterns.appDesignator.scopeCategory;
  let message = withCode(parts(text), random.pick([`${letter}04`, `${letter}01`]));
  if (random.chance(0.8)) message = withCode(message, context.patterns.duration.scope);
  const word = random.pick(['eta', 'ETA', 'Eta', 'etas', 'et']);
  const value = random.pick(['45min', '2h', '1h30min', '2d', '45', '45 min', '@en 45min', '45min 2h', '']);
  return join({ ...message, freetext: [`${word} ${value}`.trim(), message.freetext].filter(Boolean).join(' ') });
}

function codeRun(random, text) {
  const message = parts(text);
  const count = random.pick([10, 16, 37, 38, 49, 50, 51, 80, 200]);
  const codes = Array.from({ length: count }, () => (random.chance(0.5) ? random.pick(message.codes)
    : `${random.pick(Array.from('ABCDLMPRSTUXZ'))}${digits(random, 2)}`));
  const between = random.pick([' ', ' ', '  ', '\t', '\u00a0']);
  return message.head + codes.join(between) + (message.freetext ? ` ${message.freetext}` : '');
}

function oversize(random, text, context) {
  const message = parts(text);
  const words = random.pick(context.seeds).split(' ');
  const target = context.maxBytes * random.pick([2, 5, 20]);
  let freetext = message.freetext;
  while (Buffer.byteLength(join({ ...message, freetext }), 'utf8') < target) freetext += ` ${random.pick(words)}`;
  return join({ ...message, freetext: freetext.trim() });
}

export const DECODE_MUTATORS = { separator, trailing, order, gps, timestamp, duration, userCode, length, pax,
  callsign, reference, language, codeToken, emoji, eta, codeRun, oversize };

export function decodeContext(release) {
  return { seeds: release.tests.map((test) => test.input), patterns: release.patterns,
    maxBytes: release.codec.maxMessageBytes };
}

/** One mutant of input: {input, chain}, chain naming the mutators applied in order. */
export function mutateDecode(random, input, context, maxChain = 3) {
  const names = Object.keys(DECODE_MUTATORS);
  const steps = 1 + random.int(maxChain);
  const chain = [];
  let text = input;
  for (let step = 0; step < steps; step++) {
    const name = random.pick(names);
    text = DECODE_MUTATORS[name](random, text, context);
    chain.push(name);
  }
  return { input: text, chain };
}

// Encode mutators change one field of {message, expect} and keep each field's JSON type, so
// typed implementations can read every case; out-of-range values stay in-type.
function setExpect(fields, name, value) {
  return { ...fields, expect: { ...fields.expect, [name]: value } };
}

function setMessage(fields, name, value) {
  return { ...fields, message: { ...fields.message, [name]: value } };
}

function randomCode(random) {
  return `${random.pick(Array.from('ABCDLMPRSTUXZ'))}${digits(random, 2)}`;
}

const encodeSeverity = (random, fields) => setMessage(fields, 'severity', random.pick([0, 1, 2, 3, -1, 4, 9]));

function encodeCodes(random, fields) {
  const codes = fields.message.codes;
  const form = random.pick(['none', 'one', 'many', 'duplicate', 'shape', 'unsorted']);
  const value = {
    none: [],
    one: [randomCode(random)],
    many: Array.from({ length: random.pick([37, 38, 48, 49, 50, 60]) }, () => randomCode(random)),
    duplicate: codes.length ? [...codes, codes[0]] : ['A01', 'A01'],
    shape: [...codes, random.pick(['a01', 'A1', 'A001', 'AA1', '01A', 'A0\u0661', ''])],
    unsorted: [...codes, 'Z99', 'A01'],
  }[form];
  return setMessage(fields, 'codes', value);
}

function encodeFreetext(random, fields, context) {
  const freetext = fields.message.freetext;
  const form = random.pick(['break', 'bom', 'tab', 'lead', 'trail', 'code', 'convention', 'bytes', 'unicode']);
  if (form === 'bytes') {
    const target = context.maxBytes + random.pick([-1, 0, 1]);
    const base = context.codec.encode({ ...fields.message, ...fields.expect, freetext: '' }, 1e6);
    if (!base.ok) return setMessage(fields, 'freetext', padToBytes(freetext || 'x', random.pick(['a', '\u00e9']), target));
    const room = target - base.bytes - 1;
    return setMessage(fields, 'freetext', room > 0 ? padToBytes('', random.pick(['a', 'x y', '\u00e9', '\u20ac']), room) : 'x');
  }
  const value = {
    break: `${freetext || 'a'}${random.pick(['\n', '\r', '\r\n', '\u2028', '\u2029', '\u0085', '\f'])}b`,
    bom: random.pick([`\ufeff${freetext || 'a'}`, `${freetext || 'a'}\ufeff`, 'a\ufeffb']),
    tab: `${freetext || 'a'}\tb`,
    lead: ` ${freetext || 'a'}`,
    trail: `${freetext || 'a'} `,
    code: `${random.pick(['I75', 'B01', 'M01', 'B52', 'U04'])} ${freetext || 'blocked'}`,
    convention: [random.pick(['4pax', '48.1,2.3', '@0630', '@de', '~OK1ABC', '#hut', '45min', 'rem', '5 people']), freetext]
      .filter(Boolean).join(' '),
    unicode: `${freetext || 'a'} ${random.pick(EMOJI)} ${random.pick(WHITESPACE)}x`,
  }[form];
  return setMessage(fields, 'freetext', value);
}

function encodeAppDesignator(random, fields, context) {
  const letter = context.patterns.appDesignator.scopeCategory;
  const value = random.pick(['rem', 'eta', 'REM', '1ab', 'a_b', 'a-b', 'a', 'a'.repeat(32), 'a'.repeat(33), '']);
  const withScope = random.chance(0.7);
  const codes = fields.message.codes.filter((code) => !code.startsWith(letter));
  return setExpect(setMessage(fields, 'codes', withScope ? [...codes, `${letter}04`] : codes.length ? codes : ['A01']),
    'appDesignator', value);
}

function encodeGps(random, fields, context) {
  const { lat, lon } = context.patterns.gps.limits;
  const value = (limit) => random.pick([limit.min, limit.max, limit.min - 1e-6, limit.max + 1e-6, 0,
    48.8566125, 48.85661249999999, 1 / 3, -0.0000005, limit.max - 0.0000005]);
  return setExpect(fields, 'gps', { lat: value(lat), lon: value(lon) });
}

const encodeTimestamp = (random, fields) => setExpect(fields, 'timestamp', random.pick(['06:30', '0630', '@0630',
  '6:30', '24:00', '23:59', '23:60', '00:00', '2400', '12:5', 'x', '']));

const encodeLanguage = (random, fields) => setExpect(fields, 'language', random.pick(['de', 'DE', 'de_AT', '@de',
  'e', 'zh-W', 'zh-TW', 'es-419', 'yue', 'abcd', 'en-abcdefghi', 'en-', 'en--us', '']));

function encodeCallsign(random, fields, context) {
  const { maxLength } = context.patterns.callsign.limits;
  return setExpect(fields, 'callsign', random.pick(['ok1abc', '~OK1ABC', 'A'.repeat(maxLength), 'A'.repeat(maxLength + 1),
    `${'A'.repeat(maxLength - 2)}/B`, 'A//B', '/A', 'A/', 'A\u00c9', 'A-1', '']));
}

const encodeReference = (random, fields) => setExpect(fields, 'reference', random.pick(['Base_Camp', '#hut', '_x',
  'x-', 'a--b', 'a__b', 'A B', 'a.b', '\u00e9', '']));

function encodePax(random, fields, context) {
  const { cap } = context.patterns.pax.limits;
  return setExpect(fields, 'pax', random.pick([0, 1, 2, -1, 1.5, 2 ** 31 - 1, 2 ** 31, 2 ** 53, ...(cap ? [cap, cap + 1] : [])]));
}

function encodeDuration(random, fields, context) {
  const { minMinutes, capMinutes } = context.patterns.duration.limits;
  const scope = context.patterns.duration.scope;
  const value = random.pick([minMinutes - 1, minMinutes, 45, 90, 1440, 1.5, -5, 2 ** 31 - 1, 2 ** 31, 2 ** 53,
    ...(capMinutes ? [capMinutes, capMinutes + 1] : [])]);
  const codes = fields.message.codes.filter((code) => code !== scope);
  const withScope = random.chance(0.7);
  return setExpect(setMessage(fields, 'codes', withScope ? [...codes, scope] : codes.length ? codes : ['A01']),
    'duration', value);
}

export const ENCODE_MUTATORS = { severity: encodeSeverity, codes: encodeCodes, freetext: encodeFreetext,
  appDesignator: encodeAppDesignator, gps: encodeGps, timestamp: encodeTimestamp, language: encodeLanguage,
  callsign: encodeCallsign, reference: encodeReference, pax: encodePax, duration: encodeDuration };

export function encodeContext(release) {
  return { seeds: release.tests.filter((test) => test.message).map(({ message, expect }) => ({ message, expect })),
    patterns: release.patterns, maxBytes: release.codec.maxMessageBytes, codec: release.codec };
}

/** One mutant of fields ({message, expect}): {fields, chain}. */
export function mutateEncode(random, fields, context, maxChain = 3) {
  const names = Object.keys(ENCODE_MUTATORS);
  const steps = 1 + random.int(maxChain);
  const chain = [];
  let mutant = fields;
  for (let step = 0; step < steps; step++) {
    const name = random.pick(names);
    mutant = ENCODE_MUTATORS[name](random, mutant, context);
    chain.push(name);
  }
  return { fields: mutant, chain };
}

function option(argv, name, fallback) {
  const index = argv.indexOf(name);
  return index === -1 ? fallback : argv[index + 1];
}

const KINDS = {
  decode: {
    mutators: DECODE_MUTATORS,
    context: decodeContext,
    outcomes: ['valid', 'invalid'],
    make(random, context, release, maxChain, title) {
      const { input, chain } = mutateDecode(random, random.pick(context.seeds), context, maxChain);
      const record = decodeCase(release.codec, input, title(chain));
      return { record, chain, outcome: record.expect ? 'valid' : 'invalid' };
    },
  },
  encode: {
    mutators: ENCODE_MUTATORS,
    context: encodeContext,
    outcomes: ['accepted', 'refused'],
    make(random, context, release, maxChain, title) {
      const { fields, chain } = mutateEncode(random, random.pick(context.seeds), context, maxChain);
      const record = encodeCase(release.codec, { title: title(chain), ...fields });
      return { record, chain, outcome: record.canonical === null ? 'refused' : 'accepted' };
    },
  },
};

async function main(argv) {
  const kind = KINDS[argv[0]];
  if (!kind) {
    console.error('usage: node mutators.mjs decode|encode [--count N] [--seed S] [--max-chain K] [--out FILE]');
    process.exitCode = 2;
    return;
  }
  const count = Number(option(argv, '--count', 1000));
  const seed = Number(option(argv, '--seed', 1));
  const maxChain = Number(option(argv, '--max-chain', 3));
  const out = option(argv, '--out', null);
  const release = await fetchRelease();
  const context = kind.context(release);
  const random = randomSource(seed);
  const tally = Object.fromEntries(Object.keys(kind.mutators).map((name) =>
    [name, Object.fromEntries(kind.outcomes.map((outcome) => [outcome, 0]))]));
  const records = [];
  for (let index = 0; index < count; index++) {
    const { record, chain, outcome } = kind.make(random, context, release, maxChain,
      (names) => `generated: ${names.join('+')} #${index}`);
    for (const name of new Set(chain)) tally[name][outcome]++;
    records.push(JSON.stringify(record));
  }
  const text = records.join('\n') + '\n';
  if (out) writeFileSync(out, text);
  else process.stdout.write(text);
  console.error(`${release.tag}: ${count} ${argv[0]} cases, seed ${seed}`);
  for (const [name, counts] of Object.entries(tally)) {
    console.error(`  ${name}: ${kind.outcomes.map((outcome) => `${counts[outcome]} ${outcome}`).join(', ')}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
