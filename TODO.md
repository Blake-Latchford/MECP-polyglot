# MECP work tracker

Open work across MECP clients and the spec. Last updated 2026-12-30.

The latest MECP release is [v1.6.1](https://github.com/mecp-org/MECP/releases/tag/v1.6.1) (`8aebc50`, 2026-12-28):
no protocol change, it adds the `@mecp/mecp` npm package and #121's vectors. Before it,
[v1.6.0](https://github.com/mecp-org/MECP/releases/tag/v1.6.0) (`63e6b72`, 2026-12-26) shipped
`freetext-conformance-v1.6.0.zip`. Over v1.5.0 (`83f4a52`, 2026-12-05) it ships `tests.json` schemaVersion 3
([#96](https://github.com/mecp-org/MECP/pull/96), [#101](https://github.com/mecp-org/MECP/pull/101)), #102's
claimed-character rule, #115's §6.6 whitespace leniency, and vectors from #103, #104 and #110 (162 cases).

Polyglot and the harness are still on v1.4.1 and need a `tools/mecp_sync.py` sync before any
client result below can be compared with 1.6.0.

## Goal status

Checked 2026-12-30 against each default branch. Not tracked: rinchen's (mecp-app, mesh-client) and
RobertMTalbot's (meshcore-tak-bridge, meshcore-kotlin) projects. Goal 1: the client's decoder passes
MECP's `tests.json` for the latest release (v1.6.1). Either it imports a codec whose publisher refuses to publish
when the suite fails (`@mecp/mecp`: `cut-release.yml` runs `npm run validate`, including `check-freetext.mjs`, before
`npm publish`), or its own CI runs the suite. Goal 2: a release update is a one-line pin bump, and
the client uses a shared codec where its language has one.

| Client | 1. Vector tests | 2. Shared work | Pending |
|---|---|---|---|
| MeshCore One (Swift) | ⚠️ `MECPConformanceTests` runs a vendored v1.5.0 `tests.json` ([#530](https://github.com/MeshCore-One/MeshCoreOne/pull/530), merged 2026-12-28), 120/120; its PR CI never ran (fork runs unapproved, `xcode-27` runners not acquired) | ❌ copied by hand, no sync script; only Swift decoder | [#536](https://github.com/MeshCore-One/MeshCoreOne/pull/536) (claim order) merged 2026-12-28; v1.6.1 vectors (schemaVersion 3): 156/167 on `dev` `8e8f3167`; [#538](https://github.com/MeshCore-One/MeshCoreOne/pull/538) (ADR 0008 separators, draft, opened 2026-12-28), then the trailing-whitespace fix with v1.6.1 vendored; can't send MECP (issue first) |
| REM (Rust) | ✅ decodes and encodes with the R3AKT `mecp` crate (git rev `4789a60`, [#443](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/443), merged 2026-12-28), which vendors v1.6.1 verbatim and runs all 167 cases in R3AKT CI; the TS decoder and its conformance test are gone | ✅ shared Rust crate with RCH; update is a rev bump (`Cargo.toml` + lock); ⚠️ `mecpCodes.ts` code table still hand-copied TS | B04 stays as REM's own code: #443's `mecp_events.rs` test requires it in `mecpCodes.ts`, so the B04-label drop is moot; [MECP#125](https://github.com/mecp-org/MECP/issues/125) declined 2026-12-28, so household status stays app-local under ADR 0006; **Suspended**: step 2 (send U04) waits on a REM release after 1.11.1 and on REM removing `mecpCodes.ts` |
| wadamesh (Lua) | ⚠️ `scripts/lua-harness/mecp-tests.json` is v1.6.0, vendored ([#1035](https://github.com/ALLFATHER-BV/wadamesh/pull/1035), merged 2026-12-28); one release behind; app 1.3 passes all 167 v1.6.1 cases; the repo has no CI | ❌ copied by hand; on-device Lua, no shared codec possible | [#1043](https://github.com/ALLFATHER-BV/wadamesh/pull/1043) (v1.6.1 vectors, opened 2026-12-28); CI would need an issue first |
| Meshcore-Solo (C++) | ⚠️ `test_mecp` runs v1.6.0 `tests.json`, vendored verbatim ([#91](https://github.com/MarekZegare4/MeshCore-Solo/pull/91), merged 2026-12-27), 162/162 in CI; one release behind: v1.6.1's 800-code oversize vector exceeds `kMaxCodes` (37) | ❌ vendored copy, no pin; own C++ `lib/mecp` | [#96](https://github.com/MarekZegare4/MeshCore-Solo/pull/96) (v1.6.1 vectors, caps the compared codes at `kMaxCodes`, opened 2026-12-28); [MECP#128](https://github.com/mecp-org/MECP/issues/128) closed 2026-12-28 by rinchen's [#130](https://github.com/mecp-org/MECP/pull/130) (unreleased), which drops that vector |
| Reticulum-Community-Hub (Rust, TypeScript UI) | ✅ decodes with the R3AKT `mecp` crate (git rev `4789a60`, [#448](https://github.com/FreeTAKTeam/Reticulum-Community-Hub/pull/448), merged 2026-12-28), which vendors v1.6.1 verbatim and runs all 167 cases in R3AKT CI; RCH's own harness was removed | ✅ shared Rust crate with REM; update is a rev bump (`Cargo.toml` + lock); ⚠️ UI fallback decoder and encoder still TS | [#447](https://github.com/FreeTAKTeam/Reticulum-Community-Hub/pull/447) closed 2026-12-28 (superseded by #448); UI decoder/encoder move to Rust next (owner's plan); idle |
| MeshCore Companion (JavaScript) | ⚠️ `tools/check-mecp.js` in CI, on a vendored pre-schemaVersion-3 `tests.json` (109 cases, matches no release) + `canonical.json` | ❌ manual copy; own JS decoder | [#8](https://github.com/edleeman17/meshcore-companion/pull/8) (opened 2026-12-28) adopts `@mecp/mecp` 1.6.1 for the PWA, as edleeman17 agreed; that meets goal 1, so dropping `check-mecp.js` from CI is fine; after it merges, a scheduled stale-vendor check (TODO) |
| SV8TTL LoRa Dash (JavaScript; Java for map marks) | ⚠️ `tests/mecp.cjs` in CI fetches `main` `75a8e3d`, and passes without running when offline | ⚠️ one-constant pin, but to `main`; own JS decoder | 148/162 at v1.6.0, all 14 failures ADR 0008 whitespace; [#83](https://github.com/Antonis512/SV8TTL-LoRa-Dash/pull/83) (opened 2026-12-28) adopts `@mecp/mecp`; Antonis512 2026-12-28: all 167 pass, but the package must load on WebViews older than Chrome 106 (`signDisplay: 'negative'`, regex `d` flag) before merging; [MECP#129](https://github.com/mecp-org/MECP/pull/129) merged 2026-12-28, unreleased; waits on a release; rebased onto `68eb513` after #84–#86 (`0c9d0fd`, 2026-12-29), draft, mergeable; after it merges, Dependabot for `@mecp/mecp` (TODO) |
| meshcore-open (Dart) | n/a: no MECP support | n/a | [#659](https://github.com/zjs81/meshcore-open/issues/659), no activity since 2026-11-13; a shared Dart package (MECP-dart) is the route |
| meshdeck (C, T-Deck firmware, MIT) | ❌ no vectors; `build.yml` only builds | ❌ own hand-written parser in `firmware/ui/SosAlerts.cpp` (severity, codes, position) | `main` `084f16c`: with Settings → SOS format set to MECP, the beacon sends `MECP/0/B01` (drill `MECP/3/D01 B01`), B02 to acknowledge, B03 for "I am OK"; the default is its own `SOS! …` text. `Sos::parse()` passes 164/167 of v1.6.1 (host harness, 2026-12-30), failing only on §6.6 whitespace after a code (ADR 0008); issue queued 2026-12-30 |
| Camillia (C++, Meshtastic firmware, not MeshCore, GPL-3.0) | ⚠️ `tests/mecp_vectors.h`, generated by `tools/gen_mecp_tables.py` from `main` `76bcc1b` (labelled 1.4.0, 70 cases, matches no release), runs in CI's host tests | ❌ own decoder `src/mecp.cpp`; `tools/gen_mecp_tables.py` fails on v1.5.0+ (UI strings moved to `web-ui/`, `appDesignator` key) | `main` `20b37d9`: decoder, translated display, composer and beacon ([#158](https://github.com/oumike/camillia-mt/issues/158), closed); 122/167 at v1.6.1 with the generator patched locally, 45 failures in 8 rules; issue queued 2026-12-30 (update to v1.6.1, one PR per rule) |
| MeshCrossway (Android, Meshtastic + MeshCore) | n/a: no MECP support | n/a | Roadmap [#229](https://github.com/Renbrant/MeshCrossway/issues/229) §3.4: evaluate MECP "only after compatibility testing"; `main` `4f21307` (2026-11-29) |
| MCLite (C, T-Deck Plus firmware, MIT) | n/a: no MECP support | n/a | `main` `31b80a7`: SOS sends a keyword (default `SOS`) plus ` @ <position>`; a message that starts with the keyword is an SOS. Outside PRs merge (jason-s13r: 14 of 22) |
| meshcore-cardputer (C++, Cardputer ADV firmware, no licence) | n/a: no MECP support | n/a | `main` `ff167c5`: SOS sends `SOS from <name> #<n>: <position>. Please help or relay.`; `Safety::isSos` takes any message starting with `SOS` followed by space, `!`, `:` or nothing |
| Squatch Mesh (BamBam1121/inw-mesh, C++, T-Deck and T-Lora Pager firmware, GPL-3.0) | n/a: no MECP support | n/a | `main` `a748399`: SOS beacon sends `SOS - <name> needs help. At <lat>,<lon>` (`src/fieldtools.cpp`) |

Cross-client: [`@mecp/mecp`](https://www.npmjs.com/package/@mecp/mecp) 1.6.1 (published 2026-12-28, [#123](https://github.com/mecp-org/MECP/pull/123), closes [#119](https://github.com/mecp-org/MECP/issues/119)) is the non-normative JS reference decoder and encoder, with TypeScript types, in `packages/mecp/` and versioned with `protocolVersion`. Antonis512 (SV8TTL) and edleeman17 (MeshCore Companion) said on 2026-12-28 they'd replace their own decoders with it. Its `encode()` refuses more than 200 bytes, as §6.1 requires; [#125](https://github.com/mecp-org/MECP/issues/125) (a larger limit where the transport carries it) was declined 2026-12-28: 200 stays as a LoRa limit, and REM's 215-byte household status stays app-local. [#127](https://github.com/mecp-org/MECP/pull/127) (CommonJS `require`) and [#129](https://github.com/mecp-org/MECP/pull/129) (WebViews older than Chrome 106, for SV8TTL) merged 2026-12-28, unreleased. The FreeTAKTeam R3AKT `mecp` crate ([R3AKT#30](https://github.com/FreeTAKTeam/R3AKT/pull/30), merged 2026-12-28) is the shared Rust codec: RCH ([#448](https://github.com/FreeTAKTeam/Reticulum-Community-Hub/pull/448)) and REM ([#443](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/443)) use it at rev `4789a60`. [#120](https://github.com/mecp-org/MECP/pull/120) (opened 2026-12-26) lets decoders read only some conventions; merged 2026-12-28, unreleased. [#128](https://github.com/mecp-org/MECP/issues/128) (800-code oversize vector) closed 2026-12-28 by rinchen's [#130](https://github.com/mecp-org/MECP/pull/130). [#121](https://github.com/mecp-org/MECP/pull/121) (claim-order and preprocessing vectors) merged 2026-12-27, unreleased. [#132](https://github.com/mecp-org/MECP/pull/132) (opened 2026-12-28) adds an emoji-before-claimed-timestamp vector (UTF-16 vs code-point claims, seen in SV8TTL); merged 2026-12-29 without its `eta 45min` vector, unreleased. [#133](https://github.com/mecp-org/MECP/issues/133) (rinchen, opened 2026-12-28): app designator `eta` swallows the duration after it; it re-adds that vector with `duration: 45`. Polyglot's codecs are on 1.4.0 and consumed by no client.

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
  wording that doesn't need editing at each release. Held 2026-12-29 (Blake) with the schemaVersion 2 drop below:
  rewording L30 removes the schemaVersion 2 note that clients still on it read, so the two ship together.
- [ ] **Drop schemaVersion 2 from `freetext/README.md`**: held until MeshCore Companion and MeshCore One are on
  schemaVersion 3 (2026-12-29: Companion vendors a 109-case suite plus `canonical.json`, waiting on
  [#8](https://github.com/edleeman17/meshcore-companion/pull/8); MeshCore One `dev` vendors v1.5.0). Then remove
  every schemaVersion 2 reference (`canonical.json`, the CI sketch's comments), and settle whether the sketch's
  `VER=vX.Y.Z` should fetch the latest tag
  (`curl -fsSL https://api.github.com/repos/mecp-org/MECP/releases/latest | jq -r .tag_name`) or stay a
  deliberate pin, since L28 and L69 ask for deliberate upgrades and a `meaningChanges` review.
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
- [x] **Reticulum-Community-Hub decodes MECP with the shared R3AKT `mecp` crate**: brothercorvo's
  [#448](https://github.com/FreeTAKTeam/Reticulum-Community-Hub/pull/448) (merged 2026-12-28) replaced
  `decode_mecp_message()` with [FreeTAKTeam/R3AKT#30](https://github.com/FreeTAKTeam/R3AKT/pull/30)'s crate (git rev
  `4789a60`), which vendors v1.6.1's `spec/` verbatim and runs all 167 cases in R3AKT's `cargo test --workspace` CI.
  #448 removed RCH's own `mecp_conformance.rs` and vendored vectors, so #439's harness and every fix listed here are
  obsolete; [#447](https://github.com/FreeTAKTeam/Reticulum-Community-Hub/pull/447) closed 2026-12-28 for that reason.
  Left: the UI fallback decoder (`ui/src/utils/mecp-display.ts`) and encoder (`mecp-compose.ts`), which #448 says
  move to Rust next (owner's plan, nothing to prepare).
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
- [ ] **SV8TTL: Dependabot for `@mecp/mecp`.** Held until [#83](https://github.com/Antonis512/SV8TTL-LoRa-Dash/pull/83)
  merges. A `.github/dependabot.yml` (npm, `/`, daily, `allow` only `@mecp/mecp`) bumps the exact pin in `package.json`.
  Its PRs fail `tests/mecp.cjs:24` until someone runs `node tools/build-mecp.cjs` on the branch. Say so in the PR body,
  and don't auto-commit the rebuild (that needs `pull_request_target` or a write token).
- [ ] **MeshCore Companion: flag a stale vendored `@mecp/mecp`.** Held until
  [#8](https://github.com/edleeman17/meshcore-companion/pull/8) merges. There's no `package.json`, so Dependabot can't
  see `pwa/static/vendor/mecp.js`. Proposal: a scheduled workflow that compares its `export const protocolVersion`
  with `npm view @mecp/mecp version` and opens or updates one issue when they differ. Adding a `package.json` just for
  Dependabot is the other option: the owner's call, since the repo has no Node tooling.
- [ ] **mecp-dart: ship the cap edit with the next release's vectors.** mecp-dart caps a person count and a duration
  at 2147483647, as [mecp-org/MECP#131](https://github.com/mecp-org/MECP/pull/131) requires (§6.1 rule 10, merged
  2026-12-29, `a3cd0de`, unreleased). v1.6.1 says a duration has no upper bound, so against the release it is out
  (`R03 4000000d` decodes as 2147483647, not 5760000000). Held uncommitted in `~/Projects/mecp-dart`: the comment on
  `_clampInt` cites rule 10 and `_intMax` is renamed `_cap`. When a release includes #131, re-vendor `tests.json`
  and `manifest.json`, set `mecpVersion`, commit the edit with them, and delete the local "clamps a number too large
  for 32 bits" tests, which the upstream vectors then cover. Then every decoder still on v1.6.1's unbounded rule is out.
- [ ] **mecp-dart: say how long a refused line is.** Past its buffer size (at most 200) `encode` throws
  `EncodeException(EncodeFailure.tooLong, ...)` with the length only in the message text. meshcore-open-tak needs it
  (`mecp-package` branch, uncommitted): past 200 bytes the compose screen has no line, so its send bar says "Pick a
  severity and at least one code." instead of the red `N / max bytes` count RobertMTalbot's own encoder gave
  (`mecp-compose` `d9267111`). Add the length to `EncodeException`, release, then show the count from it.
- [ ] **mecp-cpp: open points from the 2026-12-31 review** (`main` `de7c2a5`, `~/Projects/mecp-c`). Coordinates now
  name their unit (`de7c2a5`).
  - [x] A mismatched `MECP_CONVENTIONS` wrote past a smaller caller `Message`. It now fails to link: the level names
    an inline namespace, e.g. `mecp::through_gps` (`a1f1c64`).
  - [ ] The encoder moves conventions out of the tail: `set_tail("at 48.1,20.2")` encodes `48.1,20.2 at`, and `R03`
    with `set_tail("5 people")` encodes `5min people`. Consider refusing a tail that holds a convention.
  - [ ] Since `af67263` only tags compile under the board frameworks; build one board on each push.
  - [ ] The string setters refuse what the decoder folds: callsign `ab1cd`, language `DE`, reference `Base_Camp`.
    A tab or double space in the tail is `forbidden_character`, though the round trip would collapse it.
  - [ ] A setter's failure sticks with no reset, and wins over the "first field in canonical order" report.
  - [ ] `Message m = {};` doesn't compile: `explicit Message() = default` (`mecp.h` L136).
  - [ ] Decode only takes a NUL-terminated string; expose `MessageWriter::decode`'s pointer-and-length form.
    `mecp.h` L5-6 still says text is passed as a pointer and a byte length.
  - [ ] `Latitude::microdegrees(48.652)` compiles and cuts to 48 µdeg; a wider integer wraps into `int32_t`
    unchecked. Only `-Wconversion` warns, which the board builds don't use.
  - [ ] API shape: `Message::decode` is static with an out-parameter, `Builder::encode` a member, `is_message` free.
    `Code` has no `==` or to-text.
  - [ ] README `## Memory` (L77) gives no numbers: state `sizeof(Message)` and encode stack, or drop the claim.
  - [ ] `library.json` `"platforms": "*"` would list AVR, which likely lacks `<array>`/`<chrono>` (untested).
  - [ ] publish.yml checks the tag against `library.json` but not README L20's `#v0.0.1` pin.
  - [ ] Odd wrap in the `Builder` comment (`mecp.h` L262-267).
  - [ ] No differential vectors in the repo: the fuzz target checks encoder output only for self-consistency
    (`026a75e`). Check in a fixed set compared against `@mecp/mecp`.
  - [ ] `make test` stops at the first failing level (`|| exit 1`, Makefile L65).
- [ ] **Open an MECP issue on where and how emergency messages are sent**, as promised with RobertMTalbot in
  [tmacinc/MeshCore-TEAM#91](https://github.com/tmacinc/MeshCore-TEAM/issues/91) (closed 2026-12-30). tmacinc's
  position: MECP adds nothing to TEAM, whose users already know each other, unless MECP also says how SOS messages
  reach other apps and groups; they'd consider integrating if it does, and offered to join the discussion. Their
  questions, for the issue:
  - A common channel MECP apps join, e.g. a `#MECP` hashtag channel
    ([comment](https://github.com/tmacinc/MeshCore-TEAM/issues/91#issuecomment-8226101353)), or a well-known
    private key ([comment](https://github.com/tmacinc/MeshCore-TEAM/issues/91#issuecomment-8226889252));
    RobertMTalbot prefers the hashtag, since a key built into every app is effectively public.
  - Opt-in to that channel mandatory for apps that support MECP; other messages keep normal channel or DM choice
    ([comment](https://github.com/tmacinc/MeshCore-TEAM/issues/91#issuecomment-8228282304)).
  - Tracking one SOS over time: a tag from its creation, perhaps a sub-channel, so apps keep a status history.
  - A guide or library that handles this as a drop-in, covering sending only, not UI.
  RobertMTalbot's open points: airtime (repeated beacons crowding out replies) and how people opt in. Today MECP
  leaves when and where to send to clients: [ADR 0005 L76](https://github.com/mecp-org/MECP/blob/8aebc5095e9a31f60a6afa7d6e4316dbc3f32b85/docs/adr/0005-beacon-semantics-vs-client.md?plain=1#L76)
  suggests "dedicated or opt-in emergency channels where available".

## JS-oracle fuzzing

Plan agreed with Blake 2027-01-01. Generate MECP cases whose expected answers come from the `@mecp/mecp` reference,
for decode and encode, find where other implementations depart from it, and turn each departure into a proposal for
Blake. A loop works this section: each iteration takes the first unchecked step, checks its "done" with commands,
commits and pushes polyglot, then ticks the step with a one-line note of any blocker.

Fixed decisions:

- The reference is the answer. A departure is a client departure by default; it may be a JS bug, but a human
  reviewer decides that.
- Source is the latest official release only. `node oracle.mjs fetch` fills the suite folder (default
  `conformance/fuzz/.cache/freetext`) with `tests.json`, `patterns.json`, `schema.json` and `manifest.json` from
  `https://raw.githubusercontent.com/mecp-org/MECP/vX.Y.Z/freetext/` for the tag `releases/latest` names; every
  other command reads that folder (`--suite`) and makes no network call. The codec is the pinned dev dependency
  `@mecp/mecp`, which must equal the folder's `protocolVersion`: the tools refuse otherwise and name the
  `npm install` to run. ajv is pinned too; nothing runs npm or tar at run time. Never `main`, a local MECP
  checkout, or a client's vendored copy. Refuse unless `manifest.schemaVersion` is 3. Today: v1.6.1.
- Long term the tool moves into mecp-org/MECP (Blake, 2027-01-01): there the folder is the repo's own
  `freetext/` and `@mecp/mecp` resolves to the `packages/mecp` workspace, so the code moves unchanged. Reading
  that checkout conflicts with "never `main`"; the Upstream step settles it.
- No round-trip or idempotence checks: each case's expected value is the reference's output.
- Cases are chosen by coverage of the reference `mecp.js`, through Jazzer.js (libFuzzer in Node), never by a
  client's coverage. Generation and shrinking use fast-check. Both are dev dependencies pinned in
  `conformance/fuzz/package-lock.json` (Blake, 2027-01-01: don't reinvent what maintained npm packages do).
- Each output also keeps a fixed, seeded, labelled sample of boundary cases outside the merge (GPS latitude and
  longitude limits, GPS rounding ties, the pax and duration caps, the byte limit): coverage can't tell 90 from 45,
  and boundaries are where implementations part ways (Blake, 2027-01-01). GPS limit cases step in microdegrees:
  none is past a limit by less than half a microdegree, where a double or 6-decimal rounding reads the limit
  itself (Blake, 2027-01-02, instead of changing mecp-cpp).
- No vendoring into client repos before the tool is merged into mecp-org/MECP.
- Out of scope: the mecp-cpp Builder fuzz target, and bytes that aren't valid UTF-8.

Answered: Blake's question on [MECP#137](https://github.com/mecp-org/MECP/issues/137) (may an encoder emit
conventions typed into freetext?). rinchen (2027-01-01): yes; §6.1 Codes rule 6 refuses only a first post-code token
that is itself a code, so `MECP/0/T01 2pax I75 blocked` is legal and `I75 2pax` is refused. Deferred (don't act or
ask): where the tool lives upstream, decided at the last step.

The loop may, alone: create and edit `conformance/fuzz/oracle.mjs`, `conformance/fuzz/generators.mjs`,
`conformance/fuzz/target.mjs`, `conformance/fuzz/package.json`, `conformance/fuzz/package-lock.json`,
`conformance/fuzz/cpp-adapter/`, `conformance/fuzz/dart-adapter/`, `conformance/fuzz/fuzz.py` and
`conformance/fuzz/reports/`; delete `conformance/fuzz/mutators.mjs` once `generators.mjs` replaces it; add the
fuzz directory's cache and `node_modules/` to `.gitignore`; add or update npm dev dependencies for this work; edit
this section; commit and push polyglot with its own messages (`git commit` and `git push` as separate calls); use
`git archive` snapshots of clients in the session scratchpad and Docker builds. Anything else needs Blake: other
repos, any issue, PR or comment, or another file. Client findings go to contrib-cycle proposals, one open item per
target. Stop and ask Blake when a deferred decision blocks, the release's `schemaVersion` or case shape changes, a
step needs something outside this list, or the last step is reached.

Outputs, generated and not committed (reproducible from `--seed` and the release tag), as JSON Lines:

- `decode.jsonl`: each line a valid schemaVersion 3 case `{title, input, expect, message, canonical}`, from
  `decode(input)`'s `conventions`, `message` and `canonical` (all three `null` when not an MECP message); `title`
  starts with `generated:` and names the generator or corpus file.
- `encode.jsonl`: each line `{title, message, expect, canonical}`, where `canonical` is
  `encode({...message, ...expect})`'s `text` when `ok`, else `null`. An implementation passes on that exact text, or
  by refusing anywhere (setter, constructor or encode).

Steps:

- [x] **Fetch and annotate** (`oracle.mjs`): fetch the release and package into the cache, checking versions;
  annotate inputs (a directory of one file per input, or JSON Lines of strings) into `decode.jsonl` and fields into
  `encode.jsonl`. Done: every release `tests.json` case reproduces field for field through the decode path, the
  encode path gives each case's `canonical` wherever reference `encode()` accepts it, and `decode.jsonl` validates
  against the release `schema.json` with ajv in strict mode.
  2027-01-01: `node oracle.mjs check` on v1.6.1: all 167 decode as released; encode gives 149 canonical forms,
  1 differing only in the GPS token (the encode path formats `expect.gps` numbers, freetext/README.md), refuses 8.
- [x] **Decode generator** (`generators.mjs`, fast-check; replaces `mutators.mjs`, which is deleted): arbitraries
  built from the release: each convention's decode patterns through `fc.stringMatching`, boundary values from
  `patterns.json` `limits` (plus integer-width probes while a release has no pax or duration cap), and the bug
  classes: pax leading zeros and the cap (#69, #75, #131), callsign and reference separators (#68, #76, #84), language
  subtags (#110), a code-shaped first freetext token (#137), an emoji before a claim (#132), the `eta` designator
  (#133), long code runs (#128), input over 200 bytes, §6.6 whitespace, §6.1 rule 4 boundaries and other separators,
  trailing whitespace and line endings. Messages combine these with the release `tests.json` inputs; `--seed` makes a
  run reproducible. Done: every convention decodes in some cases and not in others, both valid and invalid messages
  occur, the output passes `schema.json`, and no input has a lone surrogate. The hand-written version it replaces
  (`550ca80`) had 17 mutators over the same classes.
  2027-01-01: `node generators.mjs decode --count 20000 --seed 1` (2 s): 13436 MECP messages, 6564 not; every kind
  (built, seeded, limit, long) gives both; each convention decodes in 397 (appDesignator) to 2918 (pax) of them;
  all 20000 pass `schema.json`, none with a surrogate. `mutators.mjs` deleted.
- [x] **Encode generator** (`generators.mjs`): a `{message, expect}` arbitrary from the release's values: seeds are
  each case's `message` and `expect`; field values come from `fc.stringMatching` over the encode patterns plus near
  misses, limits, severity, code count and shape, freetext with line breaks, U+FEFF, tabs, a leading or trailing
  space, a code-shaped first token and conventions typed into it, a duration without `R03`, a designator without a
  `U` code, and 199–201 UTF-8 bytes. Values keep their JSON type. Done: accepted and refused cases for every field.
  The hand-written version it replaces: `635ec88`.
  2027-01-01: `node generators.mjs encode --count 20000 --seed 1` (0.5 s): of cases changing one field, all 11
  fields plus the byte-limit change are accepted and refused, each mostly for its own reason; byte-limit cases land
  on 199–201 bytes (197–198 when a 3-byte fill can't hit it); no generated number serialises as `null`.
- [x] **Select with Jazzer.js** (`target.mjs`): fuzz functions `fuzzDecode` (bytes as UTF-8 text; invalid UTF-8 is
  ignored) and `fuzzEncode` (bytes to fields through `FuzzedDataProvider`, picking from value lists the encode
  generator draws with a fixed seed, so a corpus file maps back to its fields). Instrument only the release's
  `mecp.js` (`--includes`). Each reports its output signature through `exploreState` with `-use_value_profile=1`:
  valid or not and which conventions decoded; for encode, the conventions encoded and whether at the byte limit, or
  the refusal message. Seeds: the release cases plus generator output; a dictionary of tokens from the release's
  patterns. Run in fixed-length chunks until 3 chunks add no feature, then `-merge=1` into a minimal corpus and
  annotate it with `oracle.mjs`, then add 40 sampled cases per boundary class (titled `boundary: <class> #<n>`).
  Done: both files written, with seed, run time and feature counts in the report.
  Baseline from the hand-written selection (2027-01-01, not committed): decode kept 382 cases with 838 features from
  544k cases; encode 509 cases with 580 features after 26 rounds, stopped at the switch. Jazzer.js ran about 9,700
  decode cases/s against v1.6.1.
  2027-01-01, seed 1, v1.6.1: decode 8 chunks of 60 s (493 s), 265 edges, 1416 features, 505 cases beyond the release
  plus 231 boundary (736); encode 4 chunks (247 s), 114 edges, 993 features, 511 plus 235 boundary (746); decode
  output passes `schema.json`. Jazzer.js 4.0.0 `exploreState` is broken (jazzer.js#907: drops numbers, throws on
  strings), so `target.mjs` calls the tracer it wraps, `fuzzer.tracer.tracePcIndir`; `@jazzer.js/fuzzer` is pinned.
- [x] **Replay** (`fuzz.py` becomes the replayer): decode through the existing adapters (r3akt,
  mecp-dart, mesh-client, meshcore-tak-bridge, wadamesh, meshcore-one, meshcore-companion, lora-dash) plus a new
  mecp-cpp adapter; encode through encode modes of the mecp-cpp and mecp-dart adapters and any other client with an
  encoder. Compare with the expected values, normalised as `fuzz.py` does. Shrink each departure with fast-check
  (`fc.string({unit: 'binary'})` shrinks a corpus input without context; the encode arbitrary shrinks fields) while
  the implementation still departs, asking `oracle.mjs` for every candidate's answer. Remove `fuzz.py`'s Python
  generator and shrinker. Done: every departure grouped by (implementation, field or encode, how it departs).
  2027-01-01: `fuzz.py` replays both files and the release's vectors, shrinks each departure with
  `generators.mjs shrink` (fast-check) and groups them, encode by the fields the shrunk case still needs. Against
  snapshots of each client's upstream default branch (MeshCore One `dev`), seed 1: 9 decoders and 4 encoders
  (mecp-cpp, r3akt, mecp-dart, lora-dash), 850 departures (75 on release vectors), 26 shrink rounds, 34 groups, 21
  that no release vector shows. mesh-client needed `@mecp/mecp` installed in its snapshot, and the 1.6.1 package
  can't be required from CommonJS (#127, unreleased), so the scratch copy got #127's exports.
  Blake (2027-01-01) approved encode modes for the R3AKT crate (`r3akt-adapter/src/main.rs`) and LoRa Dash's
  `mecpEncode` (`adapters/ts/adapter.mts`), and deleting the unused `reference-adapter.mjs`; done. `mecpEncode` takes
  no app designator, so a case with one is skipped for LoRa Dash.
- [ ] **Report and propose**: `conformance/fuzz/reports/<date>.md` in the style of `reports/2026-12-28.md`. For
  each new group, a contrib-cycle proposal against the client with a minimal input and the reference's answer,
  framed as what the client decodes or encodes differently. Never name §6.6 collapse or canonical form as the cause
  (MECP#111, ADR 0008). Done: proposals queued and the report pushed.
  2027-01-01: [`reports/2027-01-01.md`](conformance/fuzz/reports/2027-01-01.md) puts the 21 new groups in six
  causes. No proposal queued: A to C are settled on MECP `main` (#131, #140, #120) and E by the open
  Antonis512/SV8TTL-LoRa-Dash#83. D settled 2027-01-02 by stepping the GPS limit cases in microdegrees. F: Blake
  chose trimming; the MECP `encode()` change (branch `trim-encode-freetext`) waits on Blake's approval of its text.
- [ ] **Upstream** (stop for Blake): Blake picks where the tool lives in mecp-org/MECP (`check-freetext.mjs
  --decode`, the [#58](https://github.com/mecp-org/MECP/pull/58) precedent, or a bin in `@mecp/mecp`). After it
  merges, clients vendor the files: seeds for mecp-cpp's libFuzzer, a replay test in mecp-dart.

On a new MECP release, rerun the steps from fetch through report against it.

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
  - [x] Claim order, 8 vectors ([#102](https://github.com/mecp-org/MECP/pull/102),
    [#121](https://github.com/mecp-org/MECP/pull/121)): a claimed timestamp, position or callsign still hides a
    following pax or duration (`@1430,4pax`, `@6:12:45min`, `~12:30pax`, `47.3769,8.5417,4pax`), and
    `@6:30.5,8.5` reads as 06:30. [MeshCoreOne#536](https://github.com/MeshCore-One/MeshCoreOne/pull/536) (merged 2026-12-28, `8e8f3167`):
    156/167 with it, the rest being the two whitespace items.
  - [ ] ADR 0008 separators, 5 vectors: a run of §6.6 whitespace (two spaces, tab, NBSP) after a code doesn't
    separate (`MECP/0/B01  help`, `MECP/0/B01\thelp`, `MECP/2/R03  45`, two spaces before R03).
    [MeshCoreOne#538](https://github.com/MeshCore-One/MeshCoreOne/pull/538) (draft, opened 2026-12-28).
  - [ ] ADR 0008 trailing whitespace, 6 vectors, plus vendoring v1.6.1 and schemaVersion 3. Fix drafted
    2026-12-28 on `fix/mecp-trailing-whitespace` (uncommitted). Once v1.6.1 is vendored, the same PR deletes the
    `MECPDecodeTests` cases copied from `tests.json` by #536, #538 and itself; tests the vectors don't cover stay.

- The one failure, `pax.after-decimal` (`1.5pax`: 5 under v1.4.1), is deliberate. MC1 follows `main`,
  where a decimal fraction is not a person count. The vector goes stale at the next release.

### reticulum-mobile (FreeTAKTeam/reticulum_mobile_emergency_management): 254/256

**Suspended** (2026-12-29) until both: a REM release after 1.11.1 (released 2026-12-29, includes #443), and REM
removes its other MECP JS implementation, the hand-copied TS code table `apps/mobile/src/utils/mecpCodes.ts`.
Step 2 below waits on that.

Suspension (2026-12-28, until REM used the R3AKT crate) lifted 2026-12-29: [#443](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/443) (merged 2026-12-28, `main` `7aeaf443`) removed `mecpFreetext.ts`, `mecp.ts` and `mecp.conformance.test.mjs`; REM now decodes and encodes with the crate at rev `4789a60`, like RCH. The polyglot harness adapter drove the TS decoder, so the 254/256 below is historical.

Re-run 2026-12-26 at `main` `ef271dbf` (includes #419–#423): 254/256, and all 120 codes plus B04. Its conformance
test downloads the v1.5.0 `tests.json` at test time, with no known failures
([#360](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/360),
[#420](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/420)).

- [x] **Shared codec**: [#437](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/437)
  (`@mecp/mecp` in TS) closed 2026-12-28 as not planned: brothercorvo keeps protocol work in Rust, and REM will use the
  R3AKT `mecp` crate ([R3AKT#30](https://github.com/FreeTAKTeam/R3AKT/pull/30)) through its native runtime. Done by the
  owner in #443 (merged 2026-12-28), with the 200-byte encoder cap.
- `env.no-prefix-compact`: `M01 P05 48.65,20.13` is read as `MECP/2/…` by `withPrefix()` in `mecp.ts`, a
  deliberate fallback. `pax.after-decimal` follows `main`, like MeshCore One's.
- [ ] **Community status sends `MECP/2/B04 REMCS1:…`**, which isn't an MECP code
  ([ADR 0006](https://github.com/mecp-org/MECP/blob/main/docs/adr/0006-private-use-and-b04.md)). brothercorvo
  [agreed](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/issues/417) on 2026-12-25 to
  `MECP/2/U04 rem #HH_… REMCS1:…`, in two steps because phones on 1.9.5 and older only accept B04:
  - [x] Step 1: read both `U04 rem` and `B04`, keep sending `B04`.
    [#423](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/423) (merged 2026-12-26; #417 closed).
  - [x] ~~Drop B04 from the code table~~: moot. #443 keeps `{ code: "B04", label: "Household / community status" }` in
    `mecpCodes.ts` as REM's own code, and its `mecp_events.rs` test requires it.
  - [ ] Step 2, a later release: send `U04 rem`, keep reading `B04`. #423 shipped in 1.10.0 (and 1.10.1, `main` `a129134f`);
    brothercorvo wants it "once phones have updated". Suspended (above) until a REM release after 1.11.1 and the removal
    of `mecpCodes.ts`.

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
| ALLFATHER-BV/wadamesh | [#1043](https://github.com/ALLFATHER-BV/wadamesh/pull/1043) | apps: the Lua harness runs MECP v1.6.1's test vectors |
| MeshCore-One/MeshCoreOne | [#538](https://github.com/MeshCore-One/MeshCoreOne/pull/538) | fix: accept mecp 1.6.1 whitespace separators (draft) |
| MarekZegare4/MeshCore-Solo | [#96](https://github.com/MarekZegare4/MeshCore-Solo/pull/96) | test(mecp): Run the MECP v1.6.1 tests.json |

## Open issues

| Repo | Issue | Title |
|---|---|---|
| mecp-org/MECP | [#133](https://github.com/mecp-org/MECP/issues/133) | [BUG] App designator `eta` swallows the duration after it |
| mecp-org/MECP | [#14](https://github.com/mecp-org/MECP/issues/14) | [Sug] Centralised Coordination Conversations |
| zjs81/meshcore-open | [#659](https://github.com/zjs81/meshcore-open/issues/659) | Feature Request: Add MECP Support |
