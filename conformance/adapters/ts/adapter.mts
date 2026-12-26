// Conformance adapter for TypeScript MECP clients. Imports each client's own
// decoder from its checkout (nothing is copied here) and maps its output to the
// harness record. Mapping is representation-only: no protocol logic.
//
//   tsx adapter.mts <client> <checkout-dir>
//   stdin:  <id>\t<hex utf-8 input>     stdout: one JSON record per line
//   tsx adapter.mts <client> <checkout-dir> --codes
//   stdout: JSON array of the codes in the client's own code table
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

if (mode === '--codes') {
  process.stdout.write(JSON.stringify(await codeTables[client]()) + '\n');
  process.exit(0);
}

const decode = await clients[client]();
const out: string[] = [];
for await (const line of createInterface({ input: process.stdin })) {
  if (!line) continue;
  const [id, hex] = line.split('\t');
  try {
    out.push(JSON.stringify({ id, result: decode(Buffer.from(hex, 'hex').toString('utf8')) }));
  } catch (e) {
    out.push(JSON.stringify({ id, error: String(e) }));
  }
}
process.stdout.write(out.join('\n') + '\n');
