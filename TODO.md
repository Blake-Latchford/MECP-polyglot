# MECP work tracker

Open work across MECP clients and the spec. Last updated 2026-12-28.

The latest MECP release is [v1.6.1](https://github.com/mecp-org/MECP/releases/tag/v1.6.1) (`8aebc50`, 2026-12-28):
no protocol change, it adds the `@mecp/mecp` npm package and #121's vectors. Before it,
[v1.6.0](https://github.com/mecp-org/MECP/releases/tag/v1.6.0) (`63e6b72`, 2026-12-26) shipped
`freetext-conformance-v1.6.0.zip`. Over v1.5.0 (`83f4a52`, 2026-12-05) it ships `tests.json` schemaVersion 3
([#96](https://github.com/mecp-org/MECP/pull/96), [#101](https://github.com/mecp-org/MECP/pull/101)), #102's
claimed-character rule, #115's §6.6 whitespace leniency, and vectors from #103, #104 and #110 (162 cases).

Polyglot and the harness are still on v1.4.1 and need a `tools/mecp_sync.py` sync before any
client result below can be compared with 1.6.0.

## Goal status

Checked 2026-12-28 (evening) against each default branch. Not tracked: rinchen's (mecp-app, mesh-client) and
RobertMTalbot's (meshcore-tak-bridge, meshcore-kotlin) projects. Goal 1: the client's decoder passes
MECP's `tests.json` for the latest release (v1.6.1). Either it imports a codec whose publisher refuses to publish
when the suite fails (`@mecp/mecp`: `cut-release.yml` runs `npm run validate`, including `check-freetext.mjs`, before
`npm publish`), or its own CI runs the suite. Goal 2: a release update is a one-line pin bump, and
the client uses a shared codec where its language has one.

| Client | 1. Vector tests | 2. Shared work | Pending |
|---|---|---|---|
| MeshCore One (Swift) | ⚠️ `MECPConformanceTests` runs a vendored v1.5.0 `tests.json` ([#530](https://github.com/MeshCore-One/MeshCoreOne/pull/530), merged 2026-12-28), 120/120; its PR CI never ran (fork runs unapproved, `xcode-27` runners not acquired) | ❌ copied by hand, no sync script; only Swift decoder | [#536](https://github.com/MeshCore-One/MeshCoreOne/pull/536) (claim order, ready for review 2026-12-28, no review yet). v1.6.1 vectors (schemaVersion 3): 148/167 on `dev` `d950ded2`, 156 with #536; can't send MECP (issue first) |
| REM (TypeScript) | ⚠️ `mecp.conformance.test.mjs` fetches `tests.json` at tag `v1.5.0` in CI; [#437](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/437) moves it to `v1.6.1`, 168/168 | ✅ pin is one tag constant; ⚠️ #437 decodes and encodes events with `@mecp/mecp` 1.6.1; household status (B04) stays REM's own Rust | [#437](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/437) (opened 2026-12-28); then drop the B04 label; [MECP#125](https://github.com/mecp-org/MECP/issues/125) declined 2026-12-28 (200 bytes stays), so household status stays app-local under ADR 0006; step 2 (send U04) waits on phones updating |
| wadamesh (Lua) | ⚠️ `scripts/lua-harness/mecp-tests.json` is v1.6.0, vendored ([#1035](https://github.com/ALLFATHER-BV/wadamesh/pull/1035), merged 2026-12-28); one release behind; app 1.3 passes all 167 v1.6.1 cases; the repo has no CI | ❌ copied by hand; on-device Lua, no shared codec possible | [#1043](https://github.com/ALLFATHER-BV/wadamesh/pull/1043) (v1.6.1 vectors, opened 2026-12-28); CI would need an issue first |
| Meshcore-Solo (C++) | ⚠️ `test_mecp` runs v1.6.0 `tests.json`, vendored verbatim ([#91](https://github.com/MarekZegare4/MeshCore-Solo/pull/91), merged 2026-12-27), 162/162 in CI; one release behind: v1.6.1's 800-code oversize vector exceeds `kMaxCodes` (37) | ❌ vendored copy, no pin; own C++ `lib/mecp` | v1.6.1 vectors proposal queued 2026-12-28 (caps the compared codes at `kMaxCodes`) |
| Reticulum-Community-Hub (Rust, TypeScript UI) | ⚠️ `tests/mecp_conformance.rs` runs v1.6.0 `tests.json`, vendored verbatim ([#439](https://github.com/FreeTAKTeam/Reticulum-Community-Hub/pull/439), merged 2026-12-27), in CI; one release behind; 67/162 known failures after #443 | ❌ vendored copy, no pin; own Rust and TS decoders | [#447](https://github.com/FreeTAKTeam/Reticulum-Community-Hub/pull/447) (timestamp range, 4 cases, opened 2026-12-28); Rust harness adapter; the fixes listed below |
| MeshCore Companion (JavaScript) | ⚠️ `tools/check-mecp.js` in CI, on a vendored pre-schemaVersion-3 `tests.json` (109 cases, matches no release) + `canonical.json` | ❌ manual copy; own JS decoder | [#8](https://github.com/edleeman17/meshcore-companion/pull/8) (opened 2026-12-28) adopts `@mecp/mecp` 1.6.1 for the PWA, as edleeman17 agreed; that meets goal 1, so dropping `check-mecp.js` from CI is fine |
| SV8TTL LoRa Dash (JavaScript; Java for map marks) | ⚠️ `tests/mecp.cjs` in CI fetches `main` `75a8e3d`, and passes without running when offline | ⚠️ one-constant pin, but to `main`; own JS decoder | 148/162 at v1.6.0, all 14 failures ADR 0008 whitespace; [#83](https://github.com/Antonis512/SV8TTL-LoRa-Dash/pull/83) (opened 2026-12-28) adopts `@mecp/mecp`, as Antonis512 agreed, though the owner has merged only their own PRs |
| meshcore-open (Dart) | n/a: no MECP support | n/a | [#659](https://github.com/zjs81/meshcore-open/issues/659), no activity since 2026-11-13; a shared Dart package (MECP-dart) is the route |

Cross-client: [`@mecp/mecp`](https://www.npmjs.com/package/@mecp/mecp) 1.6.1 (published 2026-12-28, [#123](https://github.com/mecp-org/MECP/pull/123), closes [#119](https://github.com/mecp-org/MECP/issues/119)) is the non-normative JS reference decoder and encoder, with TypeScript types, in `packages/mecp/` and versioned with `protocolVersion`. Antonis512 (SV8TTL) and edleeman17 (MeshCore Companion) said on 2026-12-28 they'd replace their own decoders with it. Its `encode()` refuses more than 200 bytes, as §6.1 requires; [#125](https://github.com/mecp-org/MECP/issues/125) (a larger limit where the transport carries it) was declined 2026-12-28: 200 stays as a LoRa limit, and REM's 215-byte household status stays app-local. [#127](https://github.com/mecp-org/MECP/pull/127) (opened 2026-12-28) lets CommonJS consumers `require` the package. [#120](https://github.com/mecp-org/MECP/pull/120) (opened 2026-12-26) lets decoders read only some conventions; rinchen requested changes 2026-12-27; revised 2026-12-28 (rebased, `a98e393`), awaiting re-review. [#121](https://github.com/mecp-org/MECP/pull/121) (claim-order and preprocessing vectors) merged 2026-12-27, unreleased. Polyglot's codecs are on 1.4.0 and consumed by no client.

## TODO

- [ ] **Clients need v1.6.0's decode changes** (released 2026-12-26):
  - [#102](https://github.com/mecp-org/MECP/pull/102): the decimal and clock checks read claimed characters as
    spaces. wadamesh [#992](https://github.com/ALLFATHER-BV/wadamesh/pull/992) has a test for `@1430,4pax` that
    will change. RobertMTalbot noted the same for meshcore-kotlin, when it adopts claiming.
  - [#115](https://github.com/mecp-org/MECP/pull/115) (fixes [#111](https://github.com/mecp-org/MECP/issues/111),
    ADR 0008): decoders trim trailing §6.6 whitespace and read a run of it as one separator; encoders stay strict.
  - Every client that vendors or fetches `tests.json` moves to schemaVersion 3 at the same time.
- [ ] **MECP #101 follow-up**, from [RobertMTalbot](https://github.com/mecp-org/MECP/pull/101#issuecomment-7677759997): say in
  `freetext/README.md` that `main`'s manifest can describe unreleased content, so a sync script keyed on
  `protocolVersion` alone misses changes. It's now a live bug: v1.6.0's own
  [`freetext/README.md` L30](https://github.com/mecp-org/MECP/blob/63e6b727374dd149203320c42ab0561a8962e329/freetext/README.md?plain=1#L30)
  still says the latest tag is v1.5.0 and that schemaVersion 3 ships in the next cut-release. The fix should be
  wording that doesn't need editing at each release.
- [ ] **Rules no MECP vector catches** (re-checked 2026-12-26 against v1.6.0, `63e6b72`, 162 cases). Each vector passes the reference harness and catches its rule:
  - Envelope: a tab as the boundary before a value (`S01 note\t4pax` → pax 4); only one trailing line ending is
    stripped (`T05 damaged\n\n` → null; check it against #115 first).
  - GPS: longitude out of range alone (`0.0,180.0001` → none; the only vector, `95.0,200.0`, has both out);
    bounds inclusive (`-90.0,180.0`); range checked as 32-bit floats (`90.000001,0.0` is out of range but rounds
    to 90.0).
  - Language: primary tag 2–3 letters (`@engl` → null), subtags 2–8 (`@de-abcdefghi` → null).
  - Callsign: case-insensitive decode, uppercase output (`~dl1abc` → `DL1ABC`).
  - Duration: `ETA` with no space (`R03 ETA45min`, `R03 eta45min`); case-insensitive units (`2H`, `45MIN`, `2D`,
    and on the `XhYmin` pattern). Each of the 5 patterns needs its own vector.
  - Colon-clock rule (pax and duration): the hour must be valid (`R03 99:30h` → 1800), must not end a longer
    number (`S01 123:30 pax` → 30), and the minutes must be exactly `[0-5][0-9]` (`S01 6:75 pax` → 75,
    `S01 6:300 pax` → 300).
  - App designator: at most 32 characters (33-character first token after `U04` → null).
  - §6.1 rule 4 boundaries: ASCII `; ! ? ' " [ ] { }`, and U+1680, U+2000–U+200A, U+202F, U+205F, U+061B,
    U+061F, U+06D4, U+00AB, U+00BB, U+2013, U+2014, U+2026, U+3002, U+300C–U+300F, U+3010, U+3011, U+FF01,
    U+FF08, U+FF09, U+FF0E, U+FF1A, U+FF1B, U+FF1F.
  - No vector can catch these: appDesignator's `^` and the harness's index-0 check, and bare duration's
    "group 2 absent" and "no `.`/`,` + digit after group 1", each duplicate the other; encode patterns and token
    extent (rule 7) are outside the `expect` shape.
- [ ] **Meshcore-Solo** (MarekZegare4/MeshCore-Solo, `dev`): its decoder and encoder are your own PRs
  [#64](https://github.com/MarekZegare4/MeshCore-Solo/pull/64) and [#66](https://github.com/MarekZegare4/MeshCore-Solo/pull/66);
  they aren't in the harness. [#87](https://github.com/MarekZegare4/MeshCore-Solo/pull/87) (merged 2026-12-23) made it pass
  120/120 of the v1.5.0 vectors for the fields it decodes (validity, severity, codes, GPS).
  - [x] Follow #115 (in v1.6.0): [#91](https://github.com/MarekZegare4/MeshCore-Solo/pull/91) (merged 2026-12-27) does it
    and runs v1.6.0 `tests.json` in `test_mecp`, 162/162. Trim trailing §6.6 whitespace (undoing #87's rejection of a trailing
    space or tab) and read every §6.6 whitespace run between codes as one separator; two spaces after the codes are
    already accepted. `dev` `aa113532` (maintainer, 2026-12-26) does part of it outside the decoder: `decodeTyped()` in
    `mecp_text.cpp` turns line breaks into spaces and drops trailing spaces and tabs for the readable/SOS path.
- [ ] **Reticulum-Community-Hub has its own pre-1.2 MECP code and no vector tests**
  ([FreeTAKTeam/Reticulum-Community-Hub](https://github.com/FreeTAKTeam/Reticulum-Community-Hub), read 2026-12-26 at
  `main` `db885cc`; its MECP files are unchanged since `d5abe8b`, 2026-11-28). Same maintainer as REM (brothercorvo),
  who merges outside PRs. The REM work it waited on has cleared. Fork Blake-Latchford/Reticulum-Community-Hub; the checkout is
  `~/Projects/Reticulum-Community-Hub`.
  - Decoders: `crates/r3akt-profile-rch/src/mecp.rs` `decode_mecp_message()`, and `ui/src/utils/mecp-display.ts`, which
    shows the Rust result and falls back to its own severity, codes and details parse. Encoder:
    `ui/src/utils/mecp-compose.ts`. Tests: two hand-written cases in `src/tests.rs` and the two UI specs.
  - [ ] Add a Rust adapter to `conformance/` and run the harness.
  - [ ] The TS UI fallback in `mecp-display.ts` could decode with `@mecp/mecp`, like REM's #437, once #437 merges.
  - [x] Open a PR that runs the v1.6.0 `tests.json` as a Rust test, like REM's #360: [#439](https://github.com/FreeTAKTeam/Reticulum-Community-Hub/pull/439) (merged 2026-12-27),
    `crates/r3akt-profile-rch/tests/mecp_conformance.rs`. Each fix removes its titles from `KNOWN_FAILURES`.
  - [ ] Small fixes, one root cause each. From reading `mecp.rs`, not yet run:
    - Envelope: input is trimmed and split on any whitespace, so line breaks, runs of spaces and trailing
      whitespace are accepted; lowercase codes are uppercased.
    - Code table: `U` and other unknown codes are kept since brothercorvo's [#443](https://github.com/FreeTAKTeam/Reticulum-Community-Hub/pull/443) (merged 2026-12-27);
      M16–M20, S07, D05, T18–T20 and W07–W08 have no label; R03 still reads "ETA [minutes]".
    - Freetext: `details` is the tokens rejoined with single spaces, values included, not the verbatim text.
    - Values match only as whole tokens (no boundary class B), and the last match wins; references keep every
      match, with `#` and case.
    - GPS: no space allowed after the comma, and integers are read (`48,20`). Timestamp: `@HHMM` only, no range
      check, last wins (proposal queued 2026-12-28 for the range check and first-wins). Language: 2–3 letters, no subtags. Callsign: not uppercased, no length check. Pax: `Npax` only, and
      `0pax` is read. R03: a bare number, `Nm` or `Nmin` from any token; no `h`, `d`, `XhYmin` or `ETA` forms. No
      app designator.
    - Encoder: one code, severity unchecked.
- [ ] **meshcore-tak-bridge can't send MECP** (`main` `28e9276`, meshcore-kotlin `fcc7c93`, checked 2026-12-23).
  The README says "Sending MECP from ATAK is not built yet". `Mecp.kt` has no encoder, and `BridgeService`
  only turns received MECP into ATAK chat, markers and alerts. No issue exists. A feature, not a conformance fix:
  ask the maintainer in an issue before any PR. Until then the harness can't check its encoding (schemaVersion 3).
- [ ] **MeshCore One can't send MECP** (`dev` `ddcfdfb3`, checked 2026-12-23). `MC1Services/MECP/` only decodes and
  displays; there's no composer, code picker or encoder. No issue exists. A feature, not a conformance fix: ask
  the maintainer in an issue before any PR. Until then the harness can't check its encoding (schemaVersion 3).
- [ ] **Consider moving MeshCore Companion's encoder checks into MECP.** Companion's `mecp-package` branch drops
  `tools/check-mecp.js`, since `scripts/check-freetext.mjs` already runs `tests.json` through `@mecp/mecp`'s `decode`
  and `canonical`. Nothing in MECP calls the exported `encode()`, though. Companion checked: field order and code
  sorting, number GPS rounding (`-0.0000001` → `0.0`), reference and callsign normalization (`Base_Camp`, `oe7abc`),
  refusals (no codes, duration without R03, `W1AW-9`, lat 91, over 200 bytes) and the `limit` argument. See
  `edleeman17/meshcore-companion` `2a19202:tools/check-mecp.js`.
- [ ] **Drop MeshCore Companion's own duration formatter.** Companion PR
  [#8](https://github.com/edleeman17/meshcore-companion/pull/8) keeps its own copy (`mecpDuration` in `app.js`) to
  show an ETA, because `@mecp/mecp` 1.6.1 doesn't export `canonicalDuration`.
  [mecp-org/MECP#126](https://github.com/mecp-org/MECP/pull/126) (merged 2026-12-28, `5fbc82c`, unreleased) exports
  it; it returns `null` unless `minutes` is a whole number, 1 or more. Once a release ships it, bump Companion's
  `@mecp/mecp`, replace `mecpDuration` with `canonicalDuration` and delete the copy.
- [ ] **mecp-dart: ship the cap edit with the next release's vectors.** mecp-dart caps a person count and a duration
  at 2147483647, as [mecp-org/MECP#131](https://github.com/mecp-org/MECP/pull/131) requires (§6.1 rule 10, merged
  2026-12-29, `a3cd0de`, unreleased). v1.6.1 says a duration has no upper bound, so against the release it is out
  (`R03 4000000d` decodes as 2147483647, not 5760000000). Held uncommitted in `~/Projects/mecp-dart`: the comment on
  `_clampInt` cites rule 10 and `_intMax` is renamed `_cap`. When a release includes #131, re-vendor `tests.json`
  and `manifest.json`, set `mecpVersion`, commit the edit with them, and delete the local "clamps a number too large
  for 32 bits" tests, which the upstream vectors then cover. Then every decoder still on v1.6.1's unbounded rule is out.

## Fixes by client

Failing vectors from the [conformance harness](conformance/reports/SUMMARY.md), grouped by root cause the way
[MeshCoreOne#494](https://github.com/MeshCore-One/MeshCoreOne/issues/494) is. Each top-level checkbox is meant to be
one small PR.

### MeshCore One (MeshCore-One/MeshCoreOne): 255/256

Every section of #494 is fixed (#495–#497 and the owner's `28a771d0`), released in v1.8.0; #494 closed 2026-11-23.
Last run 2026-12-12 at `dev` `dd013b15`: 255/256, and 120/120 of the v1.5.0 `tests.json` (validity, pax, timestamp
and duration only); `dev` `ddcfdfb3` (2026-12-14) has no MECP changes since. Build the adapter from a `dev` checkout;
it needs `MECPDecode+Duration.swift`. Its own test vendors the v1.4.1-era `tests.json`;
[#530](https://github.com/MeshCore-One/MeshCoreOne/pull/530) (merged 2026-12-28) moved it to v1.5.0.

- [ ] **v1.6.1 `tests.json`**: at `dev` `d950ded2` the suite stops at `supportedSchemaVersion = 2`; with that
  raised to 3, 148/167 pass. (Its `#require` stops the loop at the first vector that doesn't decode, so count with
  that turned into `Issue.record` + `continue`.) Three small PRs; the vectors must land with the trailing-whitespace
  fix, because v1.5.0's "a trailing space is invalid" (`MECP/1/T05 `) is the only expectation v1.6.x reverses:
  - [ ] Claim order, 8 vectors ([#102](https://github.com/mecp-org/MECP/pull/102),
    [#121](https://github.com/mecp-org/MECP/pull/121)): a claimed timestamp, position or callsign still hides a
    following pax or duration (`@1430,4pax`, `@6:12:45min`, `~12:30pax`, `47.3769,8.5417,4pax`), and
    `@6:30.5,8.5` reads as 06:30. [MeshCoreOne#536](https://github.com/MeshCore-One/MeshCoreOne/pull/536) (draft, opened 2026-12-28,
    `bc4e7ef9`): 156/167 with it, the rest being the two whitespace items.
  - [ ] ADR 0008 separators, 5 vectors: a run of §6.6 whitespace (two spaces, tab, NBSP) after a code doesn't
    separate (`MECP/0/B01  help`, `MECP/0/B01\thelp`, `MECP/2/R03  45`, two spaces before R03).
  - [ ] ADR 0008 trailing whitespace, 6 vectors, plus vendoring v1.6.1 and schemaVersion 3. Fix drafted
    2026-12-28 on `fix/mecp-trailing-whitespace` (uncommitted).

- The one failure, `pax.after-decimal` (`1.5pax`: 5 under v1.4.1), is deliberate. MC1 follows `main`,
  where a decimal fraction is not a person count. The vector goes stale at the next release.

### reticulum-mobile (FreeTAKTeam/reticulum_mobile_emergency_management): 254/256

Re-run 2026-12-26 at `main` `ef271dbf` (includes #419–#423): 254/256, and all 120 codes plus B04. Its conformance
test downloads the v1.5.0 `tests.json` at test time, with no known failures
([#360](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/360),
[#420](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/420)).

- [ ] **Use `@mecp/mecp`**: [#437](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/437)
  (opened 2026-12-28) replaces `mecpFreetext.ts` with the package's `decode()`, pins the conformance suite to `v1.6.1`
  (168/168) and adds C09–C11 and R08–R10. REM keeps its compact-body fallback, spacing repair and warnings.
  - [ ] Encoder: the event form's details have no size cap and accept tabs, so REM sends messages `encode()` refuses;
    the household status (Rust `community.rs`) is 215 bytes in REM's tests. Waits on
    [MECP#125](https://github.com/mecp-org/MECP/issues/125), then needs a form error and a disabled Send.
- `env.no-prefix-compact`: `M01 P05 48.65,20.13` is read as `MECP/2/…` by `withPrefix()` in `mecp.ts`, a
  deliberate fallback. `pax.after-decimal` follows `main`, like MeshCore One's.
- [ ] **Community status sends `MECP/2/B04 REMCS1:…`**, which isn't an MECP code
  ([ADR 0006](https://github.com/mecp-org/MECP/blob/main/docs/adr/0006-private-use-and-b04.md)). brothercorvo
  [agreed](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/issues/417) on 2026-12-25 to
  `MECP/2/U04 rem #HH_… REMCS1:…`, in two steps because phones on 1.9.5 and older only accept B04:
  - [x] Step 1: read both `U04 rem` and `B04`, keep sending `B04`.
    [#423](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/423) (merged 2026-12-26; #417 closed).
  - [ ] Drop B04 from the code table (`apps/mobile/src/utils/mecpCodes.ts`, "plus REM's own B04"). brothercorvo said on
    #417 it can go in step 1, since the household card doesn't use the label; #423 left it. Proposal queued 2026-12-27;
    it edits the same test lines as #437, so rebase it once #437 merges.
  - [ ] Step 2, a later release: send `U04 rem`, keep reading `B04`. #423 shipped in 1.10.0 (and 1.10.1, `main` `a129134f`);
    brothercorvo wants it "once phones have updated", so ask him when.

### wadamesh (ALLFATHER-BV/wadamesh): 187/256 at app 1.0

[#992](https://github.com/ALLFATHER-BV/wadamesh/pull/992) (merged 2026-12-14, in beta_113) is MECP app 1.2: every
earlier failure fixed and all 120 codes, passing all 130 `main` (`3095e1f`) vectors for the fields the app decodes
(validity, severity, pax, GPS, timestamp). The vectors are vendored as `scripts/lua-harness/mecp-tests.json`, but the
repo has no CI, so nothing runs them automatically. Every app change ships as a full copy in a new
`deploy/apps/mecp/<ver>/` folder plus an `apps.json` bump. The harness adapter only drives app 1.0 (`mecp.lua:211`
errors on 1.2), so the 187/256 is stale until a 1.2 adapter exists. Known gap: `@0612:12pax` doesn't show the 12
people (#102's rule, unreleased). The older `mecp-message-pattern` work is stashed in `~/Projects/wadamesh`.

### Nothing to fix

- **MeshCore Companion** ([edleeman17/meshcore-companion](https://github.com/edleeman17/meshcore-companion), `42ac3228`,
  added and run 2026-12-26): 255/256, and all 120 codes. The one failure, `pax.after-decimal`, follows `main`, like MeshCore
  One's. The harness covers the PWA's `pwa/static/mecp.js`; `bridge/app/mecp.py` only reads severity, codes and freetext for
  push notifications and isn't run. Its own `tools/check-mecp.js` runs a vendored pre-schemaVersion-3 `docs/mecp/tests.json`
  and `canonical.json`. Against v1.6.0 `tests.json` (decode and canonical) it passes 130/162 (2026-12-27). Listed in the MECP
  README's known implementations. All six merged PRs are verdantran's, merged by the owner.
- **SV8TTL LoRa Dash** ([Antonis512/SV8TTL-LoRa-Dash](https://github.com/Antonis512/SV8TTL-LoRa-Dash), `c6faa803`,
  added and run 2026-12-26): 255/256 (freetext not compared: the decoder returns the leftover text), and all 120 codes.
  Same `pax.after-decimal` failure. The harness covers the chat page's `src/main/assets/mecp.js`; `src/main/java/Mecp.java`
  separately reads severity, codes and the first GPS position for map marks and isn't run. `tests/mecp.cjs` runs MECP's
  `tests.json` pinned at `main` `75a8e3d`; at v1.6.0 its decode checks pass 148/162 (`a3ea1f50`, 2026-12-27). Listed in the MECP README. All 77 merged PRs are the owner's: issues, not PRs.
- **mesh-client** (Colorado-Mesh/mesh-client): the committed report is from `a9165a99` (256/256, all 109 codes).
  `d33b696a` (2026-12-05, #1658) re-vendors MECP 1.5.0 and updates the decoder; through `2352753a` (2026-12-26) only
  alert, routing and settings changes since. Not re-run until the harness is on 1.5.0.
- **meshcore-tak-bridge** (Colorado-Mesh/meshcore-tak-bridge `08a3a4d`, meshcore-kotlin `0207e42`, run
  2026-11-21): 256/256, and all 109 codes. `28e9276` (#39, 2026-12-05) points meshcore-kotlin at MECP 1.5.0; not
  re-run until the harness is on 1.5.0.
- **meshcore-open:** has no MECP support yet; see [#659](https://github.com/zjs81/meshcore-open/issues/659) (no activity since 2026-11-13).

## Open pull requests

| Repo | PR | Title |
|---|---|---|
| Antonis512/SV8TTL-LoRa-Dash | [#83](https://github.com/Antonis512/SV8TTL-LoRa-Dash/pull/83) | Use @mecp/mecp for MECP decoding and encoding |
| edleeman17/meshcore-companion | [#8](https://github.com/edleeman17/meshcore-companion/pull/8) | Use @mecp/mecp for MECP decode and encode |
| FreeTAKTeam/Reticulum-Community-Hub | [#447](https://github.com/FreeTAKTeam/Reticulum-Community-Hub/pull/447) | fix(mecp): skip out-of-range timestamps and keep the first valid one |
| FreeTAKTeam/reticulum_mobile_emergency_management | [#437](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/437) | feat(mecp): decode and encode with the @mecp/mecp reference package |
| mecp-org/MECP | [#120](https://github.com/mecp-org/MECP/pull/120) | feat: allow decoders that read only some conventions |
| mecp-org/MECP | [#127](https://github.com/mecp-org/MECP/pull/127) | fix: let CommonJS consumers require @mecp/mecp |
| MeshCore-One/MeshCoreOne | [#536](https://github.com/MeshCore-One/MeshCoreOne/pull/536) | fix: apply mecp 1.6.0 claim order |

## Open issues

| Repo | Issue | Title |
|---|---|---|
| mecp-org/MECP | [#122](https://github.com/mecp-org/MECP/issues/122) | Create mecp-org/MECP-dart |
| mecp-org/MECP | [#14](https://github.com/mecp-org/MECP/issues/14) | [Sug] Centralised Coordination Conversations |
| zjs81/meshcore-open | [#659](https://github.com/zjs81/meshcore-open/issues/659) | Feature Request: Add MECP Support |
