# reticulum-mobile: MECP 1.4.1 decode conformance

- Client: decodeMecpMessage() in the mobile app
- Repository: https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management
- Commit tested: `ebd1634812` (2026-12-25) (local changes)
- Decoder: `apps/mobile/src/utils/mecp.ts`
- Vectors: `conformance/vectors/decode-1.4.1.json` plus mecp-org/MECP `freetext/tests.json` (256 cases), run 2026-12-25
- **Result: 254 pass, 2 fail, 0 error**
- **Code table: 109/109 (+11 extra)**

## Code table (§7)

Compared with `conformance/vectors/codes-1.4.1.json`. A missing code still decodes (Codes rule 5) but has no label, so it reads as unknown.

- Not in §7 (11): `D05` `M17` `M18` `M19` `M20` `S07` `T18` `T19` `T20` `W07` `W08`

## Decode vectors

Cases marked *(proposed)* depend on spec changes not yet merged upstream; see the vector's `proposed` field.

Each row is one vector. *Expected* is written by hand from the protocol brief (clause in the heading); *Got* is what this client's decoder returned.

### 6.1 Message Format (1)

| Case | Input | Field | Expected | Got |
|---|---|---|---|---|
| `env.no-prefix-compact` | `M01 P05 48.65,20.13` | valid | false | true |

### 6.1 Person count (1)

| Case | Input | Field | Expected | Got |
|---|---|---|---|---|
| `pax.after-decimal` | `MECP/1/S01 1.5pax` | pax | 5 | null |
