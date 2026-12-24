# MECP work tracker

Open work across MECP clients and the spec. Last updated 2026-12-23.

**MECP [v1.5.0](https://github.com/mecp-org/MECP/releases/tag/v1.5.0) (`83f4a52`) was released
2026-12-05.** It ships everything listed as unreleased below, plus #65, #69/#75, #68/#72/#73/#84 and
#79–#83. Polyglot and the harness are still on v1.4.1 and need a `tools/mecp_sync.py` sync before any
client result below can be compared with 1.5.0.

**Hold ended 2026-12-12:** [#96](https://github.com/mecp-org/MECP/pull/96) and
[#97](https://github.com/mecp-org/MECP/pull/97) merged. schemaVersion 3 `tests.json` is on `main` but not
released; v1.5.0 ships schemaVersion 2.

Polyglot and the harness follow MECP [v1.4.1](https://github.com/mecp-org/MECP/releases/tag/v1.4.1)
(`eab9510`, 2026-11-20). Its only decode change is that R03 durations are not read from a decimal
fraction (`R03 1.5h`). Unreleased on `main`: rule 5 claim order
([mecp-org/MECP#53](https://github.com/mecp-org/MECP/pull/53), 2026-11-21), the app designator,
11 new codes M17–M20, S07, D05, T18–T20, W07–W08 (109 → 120,
[#54](https://github.com/mecp-org/MECP/pull/54), 2026-11-21), and the SPEC.md split
([#56](https://github.com/mecp-org/MECP/pull/56), 2026-11-22). MeshCore One `dev` already applies
#53 (see below); nothing else depends on them yet.

## TODO

- [ ] **M16 is missing from three clients' code tables.** M16 "Medical supply drop needed" was added
  in MECP 1.2.0 (brief §7). M16 messages still decode, but these apps can't label the code.
  Found by the code-table check in [conformance/](conformance/README.md#code-table). No issue or PR
  exists yet in any of the three repos (checked 2026-11-20).
  - [x] MeshCore One ([MeshCore-One/MeshCoreOne](https://github.com/MeshCore-One/MeshCoreOne)): the owner synced
    the packs to 1.4.1 on `dev` (`28a771d0`, 2026-11-22); all 109 codes present.
  - [x] reticulum-mobile
    ([FreeTAKTeam/reticulum_mobile_emergency_management](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management)):
    [#375](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/375) (merged 2026-11-23).
  - [x] wadamesh ([ALLFATHER-BV/wadamesh](https://github.com/ALLFATHER-BV/wadamesh)): missing
    from `CODES` in `deploy/apps/mecp/1.1/mecp.lua`; shown as a bare "M16" and can't be picked when
    composing. R03 is also stale ("ETA [minutes]"; 1.4.0 has "ETA [time]"). Fixed in
    [#992](https://github.com/ALLFATHER-BV/wadamesh/pull/992) (merged 2026-12-14, in beta_113). A released app
    version is never edited: changes go in a new `deploy/apps/mecp/<ver>/` copy plus an `apps.json`
    bump. `scripts/lua-harness` now has MECP scenarios (`mecp_encode`).
- [ ] **§6.6 canonical form can change a message.** Codes half filed as [#111](https://github.com/mecp-org/MECP/issues/111) (2026-12-23), with how the eight clients split. Collapsing runs of spaces can create a code or a value:
  `MECP/1/M01 T05  x` (code M01, freetext `T05  x`) becomes `M01 T05 x` (codes M01 and T05), and
  `8.5,   47.3` (no position) becomes `8.5, 47.3` (a position). §6.1 is also unclear on the first input: the
  pattern gives T05 back to the freetext, while Codes rule 3 read literally makes T05 a code and the message
  invalid. No vector covers it; left out of [#103](https://github.com/mecp-org/MECP/pull/103) on 2026-12-13 for a follow-up once
  [#102](https://github.com/mecp-org/MECP/pull/102) is settled (merged 2026-12-13). `check-freetext` misses it because its canonical
  check compares only convention values; the fix should also compare codes and freetext (the other 126
  valid vectors already pass that).
- [ ] **More mistakes the MECP vectors miss** (checked 2026-12-13 with broken copies of `check-freetext`, incl.
  the [#103](https://github.com/mecp-org/MECP/pull/103) vectors):
  - GPS range checked with 32-bit floats: `90.000001,0.0` is out of range but rounds to 90.0.
  - §6.1 rule 4 boundaries with no vector: ASCII `; ! ? ' " [ ] { }`, and U+1680, U+2000–U+200A, U+202F,
    U+205F, U+061B, U+061F, U+06D4, U+00AB, U+00BB, U+2013, U+2014, U+2026, U+3002, U+300C–U+300F, U+3010,
    U+3011, U+FF01, U+FF08, U+FF09, U+FF0E, U+FF1A, U+FF1B, U+FF1F.
- [ ] **Review feedback on MECP #101 and #102** (read 2026-12-13). Nothing deferred blocks either PR.
  - [x] #101, [rinchen](https://github.com/mecp-org/MECP/pull/101#issuecomment-7677300441) and [RobertMTalbot](https://github.com/mecp-org/MECP/pull/101#issuecomment-7677759997): `--decode` must not need `manifest.json`. Pushed as
    `3dafc18`; RobertMTalbot will approve with it.
  - [x] #102, rinchen: state the rule in the person count and duration bullets, add `R03 @6:12:45min`,
    `@14:30,4pax` and `~12:30pax`, untick "No existing code meanings have been changed". Pushed as `fe4148f`;
    merged 2026-12-13.
  - [x] #102, [RobertMTalbot](https://github.com/mecp-org/MECP/pull/102#issuecomment-7677796615): add `47.3769,8.5417,4pax`, and say in the changelog how far the change
    reaches. Pushed as `fe4148f`. The claim that it can only add values isn't right: `@1430,4pax 5pax` goes from
    5 people to 4. The changelog and PR body say so; RobertMTalbot hasn't been told directly.
  - [ ] #101, [rinchen](https://github.com/mecp-org/MECP/pull/101#issuecomment-7677300441), seconded by RobertMTalbot: `detectSchemaVersion` uses `some`, not `every`. One case
    with `canonical` makes a file version 3, one with `convention` makes it version 1, and a future shape that
    keeps `title` and `canonical` still detects as 3. Fix: every case must have exactly the fields of one
    version, else throw. rinchen raised it again on 2026-12-13 after `3dafc18`, so it's now prepared as a
    follow-up on #101 (queued 2026-12-13).
  - [ ] #101, rinchen (2026-12-13): a wrong manifest `schemaVersion` is reported only after the full decode and
    encode pass. Same queued follow-up.
  - [ ] #101, [RobertMTalbot](https://github.com/mecp-org/MECP/pull/101#issuecomment-7677759997): a `freetext/README.md` line that `main`'s manifest describes unreleased
    content. It will say `protocolVersion` 1.5.0 with `schemaVersion` 3, which no release has, so a sync script
    keyed on `protocolVersion` alone sees no change. After #101 merges.
- [ ] **Clients need #102's rule once it's released** (merged 2026-12-13, not in v1.5.0). The decimal and clock checks must read claimed characters as
  spaces. wadamesh [#992](https://github.com/ALLFATHER-BV/wadamesh/pull/992) (merged 2026-12-14) follows v1.5.0 and has a test for
  `@1430,4pax` that will change. RobertMTalbot noted the same for meshcore-kotlin, when it adopts claiming.
- [ ] **MeshCore One leaves S07's `[N]` slot unfilled.** Not a compliance item: MECP#59 closed
  2026-11-29 ruling that bracket slots are display hints and MECP doesn't say whether clients fill them;
  interoperable filling would need named slots under #57. Don't propose. Original note: S07 "Need shelter / space for [N]pax" (on
  MECP `main`, unreleased) has the same person-count slot as H07, but `MECPCatalog.fillingSlots`
  only fills it for H07 (`shelterCode`), so `MECP/2/S07 3pax` shows a literal `[N]pax`. Fix: fill it
  for S07 too, with a test like `H07 replaces the N slot with the person count`. Follows the pack
  update in [#503](https://github.com/MeshCore-One/MeshCoreOne/pull/503) (merged 2026-11-24). **Blocked on
  [MECP#59](https://github.com/mecp-org/MECP/issues/59)** (what bracket slots mean); don't propose
  until it's resolved. rinchen 2026-11-27 on #59: bracket slots are not wire vocabulary, what to display
  without a count is unspecified, and filled slots need a pack schema change (named slots, CLDR) under #57. Avi0n's [#57 comment](https://github.com/mecp-org/MECP/issues/57) names this gap. Catalog tests with a pax count
  crash on Linux (Foundation `localizedString`), so check on macOS CI or call `phrase(for:)` directly.
- [x] **Meshcore-Solo sends MECP, and reads C08 as a waypoint**
  ([#63](https://github.com/MarekZegare4/MeshCore-Solo/issues/63)). Done by the maintainers in `b133d843`
  (2026-11-23), released in v2.4.0: sends SOS (`MECP/0/B01 P05`), SOS over (`MECP/3/B03`), one-off positions
  (`MECP/3/P05`) and waypoints (`MECP/3/C08`), and reads C08 with its label. Live share stays `[LOC]`.
- [x] **Meshcore-Solo lacks the 11 codes added in 1.5.0** (109 of 120 at `dev` `54df85da`, 2026-12-09); they
  show as sent, e.g. `M17`. [#78](https://github.com/MarekZegare4/MeshCore-Solo/pull/78) (opened 2026-12-12, merged 2026-12-13). Its CI `test` fails at "Translations up to date" (`tools/i18n.py check`), as does upstream `dev` itself since `54df85da` (2026-12-12); #78 adds no translatable strings (checked 2026-12-13).
- [ ] **Meshcore-Solo decodes messages that break §6.1's single-line rules.** At `dev` `7cdb845d` (2026-12-13) it
  passes 116/120 of the v1.5.0 vectors, comparing validity, severity, codes and GPS (the fields it decodes).
  - [x] Line breaks inside the message and a trailing space or tab are accepted, and a line ending right after the
    codes (`MECP/0/B01\n`) makes the message invalid. [#87](https://github.com/MarekZegare4/MeshCore-Solo/pull/87)
    (opened 2026-12-23, merged 2026-12-23 as `2bb70164`): 120/120, and 144/144 of `main`'s with the trailing-tab vector from
    [mecp-org/MECP#108](https://github.com/mecp-org/MECP/pull/108).
  - [ ] Two spaces or a tab after the codes are accepted (`MECP/1/T05  x`). Left out: with several codes it
    depends on the open §6.1 question in "§6.6 canonical form can change a message" above.
- [ ] **Reticulum-Community-Hub (was Reticulum-Telemetry-Hub) has its own pre-1.2 MECP code**
  ([FreeTAKTeam/Reticulum-Community-Hub](https://github.com/FreeTAKTeam/Reticulum-Community-Hub),
  `70a70f6`, 2026-11-23). It's the hub REM reports to, with the same maintainer (brothercorvo), who
  merges outside PRs. It has two separate decoders and one encoder:
  `crates/r3akt-profile-rch/src/mecp.rs` (Rust), `ui/src/utils/mecp-display.ts` and
  `ui/src/utils/mecp-compose.ts`. Wait until the REM work in flight has cleared, then follow the REM
  playbook:
  - [ ] Add a Rust adapter (`decode_mecp_message`) to `conformance/` and run the harness.
  - [ ] Open a PR that runs the upstream vectors as a test, like REM's #360.
  - [ ] Small fixes, one root cause each. From reading the Rust decoder, not yet run: codes are
    uppercased; input is trimmed and split on whitespace; an unknown category invalidates the message
    (so every `U` code will be rejected); M16 and the 1.4.x labels are missing; the last match wins;
    values match only as whole tokens; the timestamp has no range check; the language hint only takes
    2–3 letters; R03's bare number is read from any position. The encoder uppercases codes and
    doesn't check severity.
- [ ] **meshcore-tak-bridge can't send MECP** (`main` `28e9276`, meshcore-kotlin `fcc7c93`, checked 2026-12-23).
  The README says "Sending MECP from ATAK is not built yet". `Mecp.kt` has no encoder, and `BridgeService`
  only turns received MECP into ATAK chat, markers and alerts. No issue exists. A feature, not a conformance fix:
  ask the maintainer in an issue before any PR. Until then the harness can't check its encoding (schemaVersion 3).
- [ ] **MeshCore One can't send MECP** (`dev` `ddcfdfb3`, checked 2026-12-23). `MC1Services/MECP/` only decodes and
  displays; there's no composer, code picker or encoder. No issue exists. A feature, not a conformance fix: ask
  the maintainer in an issue before any PR. Until then the harness can't check its encoding (schemaVersion 3).
- [ ] **MECP tests.json misses rules that `check-freetext.mjs` and patterns.json enforce**
  ([#57](https://github.com/mecp-org/MECP/issues/57)). rinchen 2026-11-27: merged #58 (`--decode`), holds #60
  until the harness checks `canonical.json` ([#60](https://github.com/mecp-org/MECP/pull/60) merged 2026-11-29 with the reference encoder), then proposes a JSON Schema for `expect` and moving the
  harness-only limits into `patterns.json` or a sibling file. Step 1, README schemaVersion 2 docs, is
  [#61](https://github.com/mecp-org/MECP/pull/61) (merged 2026-12-02), with
  [#64](https://github.com/mecp-org/MECP/pull/64) rejecting unknown fields and expect keys (merged 2026-12-02).
  **2026-12-05:** rinchen merged #65, #72, #73 and #75, fixed the rest of #68 himself in
  [#84](https://github.com/mecp-org/MECP/pull/84) (empty callsign segments, edge reference
  separators), closed #57, #63, #68 and #69, and released v1.5.0. #57's leftovers became #79–#83, all
  merged (JSON Schema, `limits` in patterns.json, meaning-change signal, packs in the zip, web-ui split).
  [#74](https://github.com/mecp-org/MECP/issues/74) closed 2026-12-12. Blake opened [#96](https://github.com/mecp-org/MECP/pull/96) for #74 and [#97](https://github.com/mecp-org/MECP/pull/97) (stacked on #96: encode vectors with severity, codes and leftover free text, asks RobertMTalbot whether it covers a meshcore-kotlin encoder), both 2026-12-05; both merged 2026-12-12. [#101](https://github.com/mecp-org/MECP/pull/101) sets the manifest `schemaVersion` #96 missed. The vector list below was
  measured at `29c6cb4` and needs re-checking against v1.5.0.
  Earlier: [#65](https://github.com/mecp-org/MECP/pull/65) (check released code meanings) was open; rebased onto main 2026-12-03, plus commits that skip the check locally without release tags and print a skip notice (RobertMTalbot's pre-commit point and nit). RobertMTalbot 2026-12-03: fine to approve as-is; suggests a `languages/relabels.json` escape hatch for deliberate relabels like R03 as a follow-up. rinchen's 2026-12-02 audit merged [#67](https://github.com/mecp-org/MECP/pull/67) and opened #68–#71; [#69](https://github.com/mecp-org/MECP/issues/69) (leading zeros bypass the pax guard: `1.05pax`, `14:05 pax`) touches the colon-clock item below, so check it before proposing vectors there. RobertMTalbot's #61 follow-up
  (value shapes in the README, `#Base_Camp` vector) is [#72](https://github.com/mecp-org/MECP/pull/72): the harness now decodes references lowercase with `_` as `-` (Blake's ruling 2026-12-03). RobertMTalbot approved 2026-12-03 but notes #72 doesn't resolve [#68](https://github.com/mecp-org/MECP/issues/68): empty segments (`#base__camp`, `#_hut`, `#a-_b`) and `~/OK1ABC` still fail the encode patterns. [#73](https://github.com/mecp-org/MECP/pull/73) (opened 2026-12-03) normalises separator runs to one `-`; [#75](https://github.com/mecp-org/MECP/pull/75) (opened 2026-12-03) fixes #69. [#74](https://github.com/mecp-org/MECP/issues/74) proposes merging `tests.json` and `canonical.json`, held until in-flight PRs land. Open question for Blake: SPEC §6.1 states decode normalisation for language and callsign but not reference, and §6.6's table repeats all three. Found 2026-11-24 by turning off one rule at a
  time in the harness or patterns.json at `main` `29c6cb4` and running the 109 vectors; no vector
  failed for these. Each vector below passes the reference harness and catches its rule.
  - [ ] Envelope: `\t` is a boundary (`S01 note\t4pax` → pax 4); only one trailing line ending is
    stripped (`T05 damaged\n\n` → null); trailing space rejected (`T05 damaged ` → null).
  - [ ] GPS: longitude ≤ 180 (`0.0,180.0001` → none); bounds inclusive (`-90.0,180.0`); decode
    takes more than 6 decimals (`48.85661234,2.35221234`, SPEC's own "Also decoded" example).
  - [ ] Timestamp: hour and minute ranges tested apart (`@2400`, `@1460` → null). `@2460` fails both,
    so it covers neither.
  - [ ] Language: primary tag 2–3 letters (`@engl` → null), subtags 2–8 (`@de-abcdefghi` → null).
  - [ ] Callsign: case-insensitive decode, uppercase output (`~dl1abc` → `DL1ABC`).
  - [ ] Reference: `_` and uppercase allowed (`#Base_Camp`).
  - [ ] Duration: the `ETA` prefix is untested (`R03 ETA45min`, `R03 eta45min`, `R03 ETA 45` → 45);
    units are case-insensitive (`2H`, `45MIN`, `2D`). Still uncaught with these: `ETA ` on the `min`
    pattern, and case on the `XhYmin` units; each of the 5 patterns needs its own vector.
  - [ ] Colon-clock rule (pax and duration): the hour must be valid (`R03 99:30h` → 1800), must not
    end a longer number (`S01 123:30 pax` → 30), and the minutes must be exactly `[0-5][0-9]`
    (`S01 6:75 pax` → 75, `S01 6:300 pax` → 300).
  - [ ] App designator: at most 32 characters (33-character first token after `U04` → null).
  - Redundant pairs, so no vector can catch one alone: appDesignator's `^` and the harness's
    index-0 check; bare duration's "group 2 absent" and "no `.`/`,` + digit after group 1".
  - Out of reach of the current `expect` shape: encode patterns (only checked to appear in
    SPEC.md), and token extent/rendering (rule 7), e.g. whether `ETA` is part of the token.

## Fixes by client

Everything below is a failing vector from the [conformance harness](conformance/reports/SUMMARY.md)
run on 2026-11-21 (each client at its upstream default branch), grouped by root cause the way
[MeshCoreOne#494](https://github.com/MeshCore-One/MeshCoreOne/issues/494) is. Each top-level checkbox
is meant to be one small PR. The spec links are pinned to the commit #494 uses; the lines they
cite read the same in v1.4.1. Every item is something the 1.4.1 brief decides. Nothing here depends on the proposed
`spec-clarifications` changes.

### MeshCore One (MeshCore-One/MeshCoreOne): 255/256, see [#494](https://github.com/MeshCore-One/MeshCoreOne/issues/494)

Every section of #494 is fixed on `dev`, released in v1.8.0; #494 closed 2026-11-23.
Tested at `dev` `28a771d0e7` on 2026-11-22, with all 109 codes; `dev` `25bd4e5f` (2026-11-23) has no
MECP changes since. `dev` `9317523d` (2026-11-24) only adds the 11 unreleased codes to the packs
(#503), so the decode results are unchanged and the code table has 11 codes beyond 1.4.1. `dev` `6658fa03` (2026-11-24) changes only `MECPNotificationTests.swift`; `dev` `43bbd422` (2026-11-27) has no MECP changes since, and none through `cd0f5d80` (2026-12-01) or since (checked 2026-12-03). `c3056998` (2026-12-05) only adds a message-search helper to `MECPCatalog`; no decode changes. Re-run 2026-12-12 at `dev` `dd013b15` (tip 2026-12-13; `ddcfdfb3` on 2026-12-14 has no MECP changes since, and is still the `dev` tip on 2026-12-23; `main` has v1.9.0, 2026-12-13): 255/256, and 120/120 of the v1.5.0 `tests.json` (validity, pax, timestamp and duration only). Released in v1.8.0 (2026-11-30). Build the adapter from a `dev` checkout; it needs `MECPDecode+Duration.swift`.

- [x] Messages that aren't MECP are accepted: [#495](https://github.com/MeshCore-One/MeshCoreOne/pull/495) (merged 2026-11-19)
- [x] Trailing line endings: #495
- [x] Free text is changed: #495
- [x] Person count has no boundaries: [#496](https://github.com/MeshCore-One/MeshCoreOne/pull/496) (merged 2026-11-20)
- [x] Timestamp accepts only `@HHMM` followed by a space: [#497](https://github.com/MeshCore-One/MeshCoreOne/pull/497)
  (merged 2026-11-22). MC1 uses the unreleased #53 claim order, so `@6:30 pax` gives 06:30 only.
- [x] R03 duration, language packs (M16, `ETA [time]`) and the hard-coded " UTC": fixed by the owner
  in `28a771d0` (2026-11-22).
- The one failure, `pax.after-decimal` (`1.5pax`: 5 under v1.4.1), is deliberate. MC1 follows `main`,
  where a decimal fraction is not a person count. The vector goes stale at the next release.

### reticulum-mobile (FreeTAKTeam/reticulum_mobile_emergency_management): 157/256

Re-run 2026-12-22 at `main` `eaf831bc` (v1.9.4, includes #403 and #410): 157/256. brothercorvo said on
[#403](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/403#issuecomment-7735001016) he will
himself stop reading R03 durations under `U04` and move the conformance test from v1.4.0 to v1.5.0; a decode PR
touching `KNOWN_FAILURES` before that would conflict.

Re-run 2026-12-12 at `main` `f026cff6` (v1.9.2, includes #385 and #399): 154/256, and 69/120 of the
v1.5.0 `tests.json`. The 11 codes added in 1.5.0 are missing.

Tested at `main` `a40ece09` (re-run 2026-11-24), with all 109 codes; `main` `d10801df` (2026-11-26) has no MECP changes since. Re-run at `main` `8bcfdd3d` (2026-11-28, with #385): still 150/256, since no vector covers the callsign fix. `082d5aab` (2026-11-28) has no MECP changes since. All fields are compared. [#360](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/360)
(merged 2026-11-21) adds the upstream vectors as a test, with the current failures in `KNOWN_FAILURES`.

- [x] **Unknown codes make the message invalid.** [#403](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/403)
  (opened 2026-12-12, merged 2026-12-19; 157/256, and 77/120 of the v1.5.0 vectors). The review's follow-up, category
  from the first known code, was done by brothercorvo in #410 (merged 2026-12-20). `MECP/3/Z99 hello` and `MECP/1/Q42` are rejected
  because the category isn't known. [A well-formed unknown code is still a code](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L331).
- [ ] **Messages that aren't MECP are accepted** ([message pattern](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L296-L303),
  [single line](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L305), [one trailing line ending](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L307)):
  - a leading space ` MECP/0/M01`, or no prefix at all: `M01 P05 48.65,20.13`
  - a lowercase first code: `MECP/1/t05 x`
  - a trailing space: `MECP/1/T05 `, `MECP/1/T05 help `
  - two spaces, a tab or an NBSP after the codes: `MECP/0/M01  M07`, `MECP/0/M01\tM07`
  - a line break inside: `\n`, `\r`, `\f`, U+0085, U+2028
  - more than one trailing line ending: `MECP/2/B03\n\n`, `\n\r`, `\r\n\r\n`
- [x] **Lowercase codes are uppercased.** [#399](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/399) (opened 2026-11-29, merged 2026-12-06). `MECP/3/L01 l06 late` gives codes `L01 L06` and free text
  `late`. [Codes are case-sensitive](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L329), so `l06` starts the free text.
- [ ] **Free text is changed.** Runs of spaces are collapsed, and tab, VT and NBSP become a space
  (`see  you   there` → `see you there`). [Free text is group 3, verbatim](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L299-L303).
- [ ] **Conventions are matched as whole tokens, not with the [boundary class B](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L337).**
  - Not decoded: `(4pax)`, `4Pax.`, `4pax,3pax`, `「4pax」`, `48.65,20.13،`, `at:48.65,20.13`,
    `48.65,20.13.`, `48.65,20.13,1200`, `@en.`, `~OK1ABC, ok`, `#base-camp,`, `(#tag)`, `1.5pax` (5).
  - Decoded but shouldn't be: `4pax\vwater` (VT is not in B).
- [x] **The last match wins, and invalid matches aren't skipped.** Fixed for the timestamp
  ([#368](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/368), merged 2026-11-22),
  person count ([#372](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/372), merged 2026-11-22),
  GPS and language hint ([#373](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/373), merged 2026-11-23).
  and callsign ([#385](https://github.com/FreeTAKTeam/reticulum_mobile_emergency_management/pull/385), merged 2026-11-27). [The first match by position wins, and a failed
  match is skipped](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L338-L339).
- [ ] **Person count:** `4 pax` isn't decoded ([pattern](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L344-L351)).
- [ ] **GPS needs decimal points:** `48,20`, `0,0` and `2,5 km` are decoded as positions;
  `+48.8566, 2.3522` isn't ([pattern](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L353-L362)).
- [ ] **Timestamp:** `@630`, `@6:30`, `@06:30`, `@123` and `@1430,` aren't decoded
  ([pattern](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L364-L371)).
- [ ] **Language hint:** `@zh_CN`, `@zh-TW`, `@zh-Hans-CN` and `@sr-Latn-RS` aren't decoded
  ([pattern](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L373-L380)).
- [ ] **Callsign:**
  - Not decoded: `~VK2/OK1ABC/P`, `~vk2/ok1abc/p`, `~DL/OK1ABC`.
  - Decoded but shouldn't be: `~OK1ABC-7`, `~W1AW-9` ([an SSID is not a callsign](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L382-L390)).
- [ ] **R03 duration** ([patterns](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L401-L418)):
  - Not decoded: `2h`, `1d`, `2d`, `48h`, `7d`, `1h30min`, `ETA45min`, `hut.2h`, and `2h` after `4pax`.
  - Wrong value: `1h 30min` gives 30 (should be 90), `2 h` gives 2 (120), `25h 3h` gives nothing (1500).
  - A bare number counts only as the first token, but `R03 1pax 45`, `R03 @1430 45` and `in 5 days`
    are read as minutes.
  - Zero isn't a duration: `0min` gives 0, and `0min 5min` gives 0 (should be 5).
- [ ] **Code table:** M16 added in #375. B04 isn't an MECP code:
  [mecp-org/MECP#50](https://github.com/mecp-org/MECP/issues/50) closed 2026-11-20, rejected in ADR 0006.
- [ ] **Open a REM issue: community status still sends `MECP/2/B04 REMCS1:…`**
  (`COMMUNITY_PREFIX` in `crates/reticulum_mobile/src/node/community.rs`). Propose moving it to Private
  Use, e.g. `MECP/2/U04 rem REMCS1:…`, per
  [ADR 0006](https://github.com/mecp-org/MECP/blob/main/docs/adr/0006-private-use-and-b04.md). Wait
  until the REM work in flight has cleared and MECP has released `U` and the app designator (released
  in v1.5.0, 2026-12-05; #399, the last REM work in flight, merged 2026-12-06). No REM issue mentions B04 yet (checked 2026-12-22,
  `main` `eaf831bc` still sends it). Issue text queued 2026-12-22.

### wadamesh (ALLFATHER-BV/wadamesh): 187/256

Tested at `main` `3411a8fb3b`, before [#894](https://github.com/ALLFATHER-BV/wadamesh/pull/894)
(merged 2026-11-25, shipped as MECP app 1.1). `main` `cafbe1e8` (2026-11-25): app 1.1 changes
only the encoder, and re-running 2026-11-26 gives the same 187/256. `main` `90dc8596` (2026-11-28) has no MECP changes since, and none through `8eca2676` (2026-12-05).
The app only returns rendered text, so only validity, severity, pax, GPS and timestamp could be checked.

**[#992](https://github.com/ALLFATHER-BV/wadamesh/pull/992) (opened 2026-12-13, merged 2026-12-14, in beta_113)** is app 1.2: the 12 missing
codes plus every fix below, from branch `mecp-1.2`. It passes all 130 `main` (`3095e1f`) vectors for the
fields the app decodes. Known gap: `@0612:12pax` doesn't show the 12 people. Every app change ships as a full
copy in a new `deploy/apps/mecp/<ver>/` folder. The older `mecp-message-pattern` work is superseded and
stashed in `~/Projects/wadamesh`. The harness adapter only drives app 1.0 (`mecp.lua:211` errors on 1.2), so
re-running needs a 1.2 adapter. `main` `9f365185` (2026-12-22) has no MECP changes since #992. What's left (`@0612:12pax`, #102's rule) depends on unreleased MECP `main`.

- [x] (#992) **Messages that aren't MECP are accepted** ([message pattern](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L296-L303),
  [single line](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L305), [one trailing line ending](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L307)):
  - `MECP/` is found anywhere in the line: ` MECP/0/M01`, `Alice: MECP/0/M01`
  - no codes `MECP/0/`; severity 4–9 `MECP/4/M01`; bad codes `MECP/1/t05 x`, `MECP/0/M011`
  - trailing spaces, two spaces, a tab or an NBSP after the codes
  - a line break inside (`\n`, `\r`, `\f`, U+0085, U+2028), or more than one trailing line ending
- [x] (#992) **No [boundary class B](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L337).** Values must be whole space-separated tokens.
  - Not decoded: `(4pax)`, `4Pax.`, `4pax,3pax`, `4pax、水`, `「4pax」`, `4pax` followed by an NBSP,
    `48.65,20.13،`, `at:48.65,20.13`, `48.65,20.13.`, `48.65,20.13,1200`.
  - Decoded but shouldn't be: `4pax\vwater` (VT is not in B).
- [x] (#992) **Person count** ([pattern](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L344-L351)): `4 pax`, `4PAX` and `1.5pax` (5) aren't decoded.
  `0pax 2pax` gives 0 (should be 2: [skip invalid matches](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L339)).
- [x] (#992) **GPS** ([pattern](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L353-L362)):
  - No range check: `90.0001,0.0` is shown, and `95.0,200.0 47.3,8.5` gives the first pair.
  - No decimal point needed: `48,20`, `0,0` and `2,5 km` are shown as positions.
  - `+48.8566, 2.3522` isn't decoded.
- [x] (#992) **Timestamp** ([pattern](https://github.com/mecp-org/MECP/blob/76bcc1b6cbb442cd3c0dc6c60e60e8549d4028ba/MECP_Comprehensive_Brief.md?plain=1#L364-L371)):
  - No range check: `@2400` and `@9999` are shown, and `@2460 @1400` gives 24:60 (should be 14:00).
  - `@630`, `@6:30`, `@06:30`, `@123` and `@1430,` aren't decoded.
- [x] (#992) **Code table:** M16 was missing (TODO above).

### Nothing to fix

- **mesh-client** (Colorado-Mesh/mesh-client, `6d8f329d8c`, re-run 2026-11-23): 256/256, and all 109 codes; `48e85239` (v6.11.1, 2026-11-25) has no MECP changes since. `3303cd62` (2026-11-26) deletes
  unused MECP engine exports (#1570); re-run there 2026-11-26: still 256/256 and 109/109. `1274794e` (v6.12.0, 2026-11-26) and `e5632711` (2026-11-28) have no MECP changes since. `dd5698a9` (2026-11-29) syncs the engine to MECP `main` (#1597); re-run there 2026-11-29: 255/256 and 109/109 (+11 unreleased codes). The one failure, `pax.after-decimal`, is the same deliberate `main` behaviour as MeshCore One's. `69af94a8` and `20f9b153` (2026-11-30) have no MECP changes since. Through `1dde31b2` (2026-12-02) only `canonical.json` and `docs/development/mecp.md` were added; no engine changes, and none through `30e88d35` (v6.14.0, 2026-12-03) or `975fb77b` (2026-12-04). `d33b696a` (2026-12-05, #1658) re-vendors MECP 1.5.0 and updates the decoder (reference normalisation, pax leading zeros, callsign segments); not re-run until the harness is on 1.5.0. Through `2b96843f` (2026-12-23) only alert, rebroadcast and inbound-routing changes in `lib/mecp` (#1696 and later).
- **meshcore-tak-bridge** (Colorado-Mesh/meshcore-tak-bridge `08a3a4d`, meshcore-kotlin `0207e42`,
  re-run 2026-11-21): 256/256, and all 109 codes. The maintainer moved `Mecp.kt` to MECP 1.4.1
  (meshcore-kotlin#17), which fixed all 18 earlier failures. meshcore-kotlin #19–#21 (2026-12-04) change MECP sender and alert handling in `tak/`, not decoding. `28e9276` (#39, 2026-12-05) points meshcore-kotlin at MECP 1.5.0; not re-run until the harness is on 1.5.0.
- **Meshcore-Solo:** the decoder and encoder are your own PRs
  [#64](https://github.com/MarekZegare4/MeshCore-Solo/pull/64) (merged 2026-11-20) and
  [#66](https://github.com/MarekZegare4/MeshCore-Solo/pull/66) (merged 2026-11-23); they aren't in the harness.
- **meshcore-open:** has no MECP support yet; see [#659](https://github.com/zjs81/meshcore-open/issues/659) (no activity since 2026-11-13).

## Open pull requests

| Repo | PR | Title |
|---|---|---|
| mecp-org/MECP | [#101](https://github.com/mecp-org/MECP/pull/101) | fix: set manifest schemaVersion to 3 and check it against tests.json |
| mecp-org/MECP | [#108](https://github.com/mecp-org/MECP/pull/108) | test: add a vector for a trailing tab |

## Open issues

| Repo | Issue | Title |
|---|---|---|
| mecp-org/MECP | [#111](https://github.com/mecp-org/MECP/issues/111) | [BUG] Whitespace after a code: canonical form adds a code, and clients disagree |
| mecp-org/MECP | [#98](https://github.com/mecp-org/MECP/issues/98) | [CODE] MECP Action Vocabulary |
| mecp-org/MECP | [#14](https://github.com/mecp-org/MECP/issues/14) | [Sug] Centralised Coordination Conversations |
| MarekZegare4/MeshCore-Solo | [#63](https://github.com/MarekZegare4/MeshCore-Solo/issues/63) | [Feature Request] MECP Support |
| zjs81/meshcore-open | [#659](https://github.com/zjs81/meshcore-open/issues/659) | Feature Request: Add MECP Support |
