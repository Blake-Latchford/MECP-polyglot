# lora-dash: MECP 1.4.1 decode conformance

- Client: SV8TTL LoRa Dash mecpDecode() in the chat page (src/main/assets/mecp.js)
- Repository: https://github.com/Antonis512/SV8TTL-LoRa-Dash
- Commit tested: `c6faa803e2` (2026-12-26)
- Decoder: `src/main/assets/mecp.js`
- Fields compared: valid, severity, codes, pax, gps, timestamp, language, callsign, reference, duration (others not exposed by this client)
- Vectors: `conformance/vectors/decode-1.4.1.json` plus mecp-org/MECP `freetext/tests.json` (256 cases), run 2026-12-26
- **Result: 255 pass, 1 fail, 0 error**
- **Code table: 109/109 (+11 extra)**

## Code table (§7)

Compared with `conformance/vectors/codes-1.4.1.json`. A missing code still decodes (Codes rule 5) but has no label, so it reads as unknown.

- Not in §7 (11): `D05` `M17` `M18` `M19` `M20` `S07` `T18` `T19` `T20` `W07` `W08`

## Decode vectors

Cases marked *(proposed)* depend on spec changes not yet merged upstream; see the vector's `proposed` field.

Each row is one vector. *Expected* is written by hand from the protocol brief (clause in the heading); *Got* is what this client's decoder returned.

### 6.1 Person count (1)

| Case | Input | Field | Expected | Got |
|---|---|---|---|---|
| `pax.after-decimal` | `MECP/1/S01 1.5pax` | pax | 5 | null |
