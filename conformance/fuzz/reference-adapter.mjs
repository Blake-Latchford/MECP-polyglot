// Harness adapter for the @mecp/mecp reference codec in an mecp-org/MECP checkout.
//
//   node reference-adapter.mjs <MECP checkout>
//   stdin:  <id>\t<hex utf-8 input>     stdout: one JSON record per line
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const { decode } = await import(pathToFileURL(join(process.argv[2], 'packages/mecp/mecp.js')).href);

const out = [];
for await (const line of createInterface({ input: process.stdin })) {
  if (!line) continue;
  const [id, hex] = line.split('\t');
  try {
    const d = decode(Buffer.from(hex, 'hex').toString('utf8'));
    out.push(JSON.stringify({
      id,
      result: d ? { valid: true, severity: d.severity, codes: d.codes, freetext: d.freetext, ...d.conventions }
        : { valid: false },
    }));
  } catch (e) {
    out.push(JSON.stringify({ id, error: String(e) }));
  }
}
process.stdout.write(out.join('\n') + '\n');
