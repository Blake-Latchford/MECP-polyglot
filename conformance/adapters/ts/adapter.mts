// Conformance adapter for TypeScript MECP clients. Imports each client's own
// decoder from its checkout (nothing is copied here) and maps its output to the
// harness record. Mapping is representation-only: no protocol logic.
//
//   tsx adapter.mts <client> <checkout-dir>
//   stdin:  <id>\t<hex utf-8 input>     stdout: one JSON record per line
//   tsx adapter.mts <client> <checkout-dir> --codes
//   stdout: JSON array of the codes in the client's own code table
//   tsx adapter.mts <client> <checkout-dir> --encode
//   stdin:  <id>, then \t<field>=<value> per field (see fuzz/fuzz.py)
//   stdout: one {"id": ..., "result": {"canonical": text or null}} per line
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

type Rec = Record<string, unknown>;
const [client, dir, mode] = process.argv.slice(2);
const hhmm = (t: string | null | undefined) =>
  !t ? null : t.includes(':') ? t : `${t.slice(0, 2)}:${t.slice(2)}`;
const load = (rel: string) => import(pathToFileURL(join(dir, rel)).href);
// For plain browser scripts that also export through CommonJS `module.exports`.
const requireScript = (rel: string) => createRequire(import.meta.url)(join(dir, rel));
// For a browser script that only declares a global (`const NAME = …`).
const scriptGlobal = (rel: string, name: string) =>
  runInNewContext(`${readFileSync(join(dir, rel), 'utf8')}\n;${name}`);

// The `values` record both pwa-style decoders return, keyed by convention.
const fromValues = (v: any): Rec => ({
  pax: v.pax ?? null, gps: v.gps ? { lat: v.gps.lat, lon: v.gps.lon } : null,
  timestamp: v.timestamp ?? null, language: v.language ?? null, callsign: v.callsign ?? null,
  reference: v.reference ?? null, duration: v.duration ?? null,
});

// @mecp/engine's ParsedMessage, as vendored by mesh-client.
function fromEngine(p: any): Rec {
  if (!p || !p.valid) return { valid: false };
  const x = p.extracted;
  return {
    valid: true, severity: p.severity, codes: p.codes, freetext: p.freetext,
    pax: x.count, gps: x.gps, timestamp: hhmm(x.timestamp), language: x.language,
    callsign: x.callsign, reference: x.reference,
    duration: 'duration' in x ? x.duration : x.eta, // eta before 1.2
  };
}

const clients: Record<string, () => Promise<(s: string) => Rec>> = {
  async 'mesh-client'() {
    // tryParseMecp is what the app runs on inbound chat text.
    const m = await load('src/renderer/lib/mecp/mecpMessages.ts');
    return (s) => fromEngine(m.tryParseMecp(s));
  },
  async 'meshcore-companion'() {
    // The PWA's decoder; the bridge's mecp.py only reads the header for push notifications.
    const m = requireScript('pwa/static/mecp.js');
    return (s) => {
      const d = m.decode(s);
      if (!d) return { valid: false };
      return { valid: true, severity: d.severity, codes: d.codes, freetext: d.freetext, ...fromValues(d.values) };
    };
  },
  async 'lora-dash'() {
    // The chat page's decoder. Its `freetext` is what is left after the conventions,
    // not regex group 3, so the field is not reported (see clients.json `fields`).
    const m = requireScript('src/main/assets/mecp.js');
    return (s) => {
      const d = m.mecpDecode(s);
      if (!d) return { valid: false };
      return { valid: true, severity: d.severity, codes: d.codes, ...fromValues(d.values) };
    };
  },
  async 'reticulum-mobile'() {
    const m = await load('apps/mobile/src/utils/mecp.ts');
    return (s) => {
      const d = m.decodeMecpMessage(s);
      if (!d.valid) return { valid: false };
      const x = d.extras;
      return {
        valid: true, severity: d.severity, codes: d.codes, freetext: d.details === '' ? null : d.details,
        pax: x.pax, gps: x.coordinates && { lat: x.coordinates.latitude, lon: x.coordinates.longitude },
        timestamp: hhmm(x.timestamp), language: x.language, callsign: x.callsign,
        reference: x.reference?.id ?? null, duration: x.etaMinutes,
      };
    };
  },
};

// The code table each client shows labels from.
const codeTables: Record<string, () => Promise<string[]>> = {
  async 'mesh-client'() {
    const m = await load('src/renderer/lib/mecp/mecpMessages.ts');
    return Object.keys(m.getCachedMecpLanguage('en').codes);
  },
  async 'meshcore-companion'() {
    requireScript('pwa/static/mecp-en.js');
    return Object.keys((globalThis as any).MECP_EN.codes);
  },
  async 'lora-dash'() {
    return Object.keys(scriptGlobal('src/main/assets/mecp-codes.js', 'MECP_BUNDLED').packs.en.codes);
  },
  async 'reticulum-mobile'() {
    const m = await load('apps/mobile/src/utils/mecp.ts');
    return Object.values(m.MECP_EVENT_CODES).flat().map((c: any) => c.code);
  },
};

// Encode fields as fuzz/fuzz.py writes them: numbers as JSON, gps as <lat>,<lon>, codes as
// comma-separated hex UTF-8, other strings as hex UTF-8.
type Fields = Record<string, any>;
const fromHex = (hex: string) => Buffer.from(hex, 'hex').toString('utf8');
function fieldsOf(parts: string[]): Fields {
  const fields: Fields = {};
  for (const part of parts) {
    const [name, value] = [part.slice(0, part.indexOf('=')), part.slice(part.indexOf('=') + 1)];
    if (name === 'codes') fields.codes = value ? value.split(',').map(fromHex) : [];
    else if (name === 'gps') fields.gps = { lat: JSON.parse(value.split(',')[0]), lon: JSON.parse(value.split(',')[1]) };
    else if (['severity', 'pax', 'duration'].includes(name)) fields[name] = JSON.parse(value);
    else fields[name] = fromHex(value);
  }
  return fields;
}

const encoders: Record<string, () => Promise<(f: Fields) => Rec>> = {
  async 'lora-dash'() {
    // The compose page's encoder. It takes no app designator, so a case with one is skipped, as
    // a decoder's missing conventions are; an oversize text is its only refusal (`fits`).
    const m = requireScript('src/main/assets/mecp.js');
    return (f) => {
      if ('appDesignator' in f) return { skip: 'no app designator input' };
      const { text, fits } = m.mecpEncode(f);
      return { canonical: fits ? text : null };
    };
  },
};

if (mode === '--codes') {
  process.stdout.write(JSON.stringify(await codeTables[client]()) + '\n');
  process.exit(0);
}

// One answer per stdin line `<id>\t<parts...>`. No process.exit(): it can cut off a piped stdout.
async function serve(answer: (parts: string[]) => Rec) {
  const out: string[] = [];
  for await (const line of createInterface({ input: process.stdin })) {
    if (!line) continue;
    const [id, ...parts] = line.split('\t');
    try {
      out.push(JSON.stringify({ id, result: answer(parts) }));
    } catch (e) {
      out.push(JSON.stringify({ id, error: String(e) }));
    }
  }
  process.stdout.write(out.join('\n') + '\n');
}

if (mode === '--encode') {
  const encode = await encoders[client]();
  await serve((parts) => encode(fieldsOf(parts)));
} else {
  const decode = await clients[client]();
  await serve(([hex]) => decode(fromHex(hex)));
}
