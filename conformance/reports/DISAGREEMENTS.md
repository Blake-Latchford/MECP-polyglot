# Cross-client disagreements

Cases where at least two clients return different values for the same field. These are the inconsistencies a user sees when the same message is read on different apps, whatever the spec says. `n/a` = field not exposed.

## 6.1 Message Format: valid (18 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `env.no-codes` | `MECP/0/` | valid | false | false | false | false | true | false | false | false |
| `env.leading-space` | ` MECP/0/M01` | valid | false | false | false | false | true | false | false | false |
| `env.channel-prefix` | `Alice: MECP/0/M01` | valid | false | false | false | false | true | false | false | false |
| `env.no-prefix-compact` | `M01 P05 48.65,20.13` | valid | false | false | false | true | false | false | false | false |
| `env.four-char-code` | `MECP/0/M011` | valid | false | false | false | false | true | false | false | false |
| `env.trailing-space` | `MECP/1/T05 ` | valid | false | false | false | false | true | false | false | false |
| `env.trailing-space-after-text` | `MECP/1/T05 help ` | valid | false | false | false | false | true | false | false | false |
| `env.double-space-before-freetext` | `MECP/0/M01  help` | valid | false | false | false | false | true | false | false | false |
| `env.double-space-between-codes` | `MECP/0/M01  M07` | valid | false | false | false | false | true | false | false | false |
| `env.tab-after-codes` | `MECP/0/M01\tM07` | valid | false | false | false | false | true | false | false | false |
| `env.embedded-lf` | `MECP/0/M01\nM07` | valid | false | false | false | false | true | false | false | false |
| `env.embedded-cr` | `MECP/3/L01 a\rb` | valid | false | false | false | false | true | false | false | false |
| `env.line-separator` | `MECP/3/L01 a\u2028b` | valid | false | false | false | false | true | false | false | false |
| `env.nel` | `MECP/3/L01 a\u0085b` | valid | false | false | false | false | true | false | false | false |
| `env.two-trailing-lf` | `MECP/2/B03\n\n` | valid | false | false | false | false | true | false | false | false |
| `env.lfcr` | `MECP/2/B03\n\r` | valid | false | false | false | false | true | false | false | false |
| `env.two-crlf` | `MECP/2/B03\r\n\r\n` | valid | false | false | false | false | true | false | false | false |
| `env.nbsp-after-codes` | `MECP/0/M01\u00a0help` | valid | false | false | false | false | true | false | false | false |

## 6.1 GPS coordinates: gps (10 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `gps.plus-and-space` | `MECP/0/M04 +48.8566, 2.3522` | gps | {"lat": 48.8566, "lon": 2.3522} | {"lat": 48.8566, "lon": 2.3522} | {"lat": 48.8566, "lon": 2.3522} | {"lat": 48.8566, "lon": 2.3522} | null | n/a | {"lat": 48.8566, "lon": 2.3522} | {"lat": 48.8566, "lon": 2.3522} |
| `gps.limits` | `MECP/0/M04 90.0,180.0` | gps | {"lat": 90.0, "lon": 180.0} | {"lat": 90.0, "lon": 180.0} | {"lat": 90, "lon": 180} | {"lat": 90, "lon": 180} | {"lat": 90.0, "lon": 180.0} | n/a | {"lat": 90, "lon": 180} | {"lat": 90, "lon": 180} |
| `gps.neg-limits` | `MECP/0/M04 -90.0,-180.0` | gps | {"lat": -90.0, "lon": -180.0} | {"lat": -90.0, "lon": -180.0} | {"lat": -90, "lon": -180} | {"lat": -90, "lon": -180} | {"lat": -90.0, "lon": -180.0} | n/a | {"lat": -90, "lon": -180} | {"lat": -90, "lon": -180} |
| `gps.lat-out-of-range` | `MECP/0/M04 90.0001,0.0` | gps | null | null | null | null | {"lat": 90.0001, "lon": 0.0} | n/a | null | null |
| `gps.integers` | `MECP/0/M04 48,20` | gps | null | null | null | null | {"lat": 48, "lon": 20} | n/a | null | null |
| `gps.zero-zero` | `MECP/0/M04 0,0` | gps | null | null | null | null | {"lat": 0, "lon": 0} | n/a | null | null |
| `gps.decimal-comma` | `MECP/3/L02 2,5 km` | gps | null | null | null | null | {"lat": 2, "lon": 5} | n/a | null | null |
| `gps.colon-left` | `MECP/0/M01 at:48.65,20.13` | gps | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} | null | n/a | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} |
| `gps.trailing-period` | `MECP/0/M01 48.65,20.13.` | gps | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} | null | n/a | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} |
| `gps.altitude-suffix` | `MECP/0/M01 48.65,20.13,1200` | gps | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} | null | n/a | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} |

## 6.1 Timestamp: timestamp (8 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `ts.three-digit` | `MECP/2/T01 @630` | timestamp | "06:30" | "06:30" | "06:30" | "06:30" | null | "06:30" | "06:30" | "06:30" |
| `ts.colon-one-digit` | `MECP/2/T01 @6:30` | timestamp | "06:30" | "06:30" | "06:30" | "06:30" | null | "06:30" | "06:30" | "06:30" |
| `ts.colon` | `MECP/2/T01 @06:30` | timestamp | "06:30" | "06:30" | "06:30" | "06:30" | null | "06:30" | "06:30" | "06:30" |
| `ts.hmm` | `MECP/3/L01 @123` | timestamp | "01:23" | "01:23" | "01:23" | "01:23" | null | "01:23" | "01:23" | "01:23" |
| `ts.skip-invalid` | `MECP/3/L06 @2460 @1400 @1530` | timestamp | "14:00" | "14:00" | "14:00" | "14:00" | "24:60" | "14:00" | "14:00" | "14:00" |
| `ts.2400` | `MECP/3/L06 @2400` | timestamp | null | null | null | null | "24:00" | null | null | null |
| `ts.9999` | `MECP/3/L06 @9999` | timestamp | null | null | null | null | "99:99" | null | null | null |
| `ts.trailing-comma` | `MECP/2/T05 @1430,` | timestamp | "14:30" | "14:30" | "14:30" | "14:30" | null | "14:30" | "14:30" | "14:30" |

## 6.1 Optional Freetext 4: pax (7 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `b.paren` | `MECP/1/S01 (4pax)` | pax | 4 | 4 | 4 | 4 | null | 4 | 4 | 4 |
| `b.period` | `MECP/1/S01 4Pax.` | pax | 4 | 4 | 4 | 4 | null | 4 | 4 | 4 |
| `b.comma-run` | `MECP/1/S01 4pax,3pax` | pax | 4 | 4 | 4 | 4 | null | 4 | 4 | 4 |
| `b.ideographic-comma` | `MECP/1/S01 4pax、水` | pax | 4 | 4 | 4 | 4 | null | 4 | 4 | 4 |
| `b.corner-brackets` | `MECP/1/S01 「4pax」` | pax | 4 | 4 | 4 | 4 | null | 4 | 4 | 4 |
| `b.nbsp` | `MECP/1/S01 4pax\u00a0water` | pax | 4 | 4 | 4 | 4 | null | 4 | 4 | 4 |
| `b.vt-not-b` | `MECP/1/S01 4pax\u000bwater` | pax | null | null | null | null | 4 | null | null | null |

## upstream: Message: valid (7 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `up.62` | `MECP/1/T05 ` | valid | false | false | false | false | true | false | false | false |
| `up.63` | `MECP/1/t05 x` | valid | false | false | false | false | true | false | false | false |
| `up.67` | `MECP/0/` | valid | false | false | false | false | true | false | false | false |
| `up.69` | `MECP/4/M01` | valid | false | false | false | false | true | false | false | false |
| `up.73` | `MECP/1/T05 foo\nbar` | valid | false | false | false | false | true | false | false | false |
| `up.74` | `MECP/1/T05 foo\u2028bar` | valid | false | false | false | false | true | false | false | false |
| `up.75` | `MECP/1/T05 foo\fbar` | valid | false | false | false | false | true | false | false | false |

## upstream: Pax: pax (5 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `up.17` | `MECP/1/S01 0pax 2pax` | pax | 2 | 2 | 2 | 2 | 0 | 2 | 2 | 2 |
| `up.19` | `MECP/1/S01 (4pax)` | pax | 4 | 4 | 4 | 4 | null | 4 | 4 | 4 |
| `up.20` | `MECP/1/S01 4Pax.` | pax | 4 | 4 | 4 | 4 | null | 4 | 4 | 4 |
| `up.21` | `MECP/1/S01 4pax\u00a0water` | pax | 4 | 4 | 4 | 4 | null | 4 | 4 | 4 |
| `up.22` | `MECP/1/S01 4pax\u000bwater` | pax | null | null | null | null | 4 | null | null | null |

## 6.1 Person count: pax (4 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `pax.space` | `MECP/1/S01 4 pax` | pax | 4 | 4 | 4 | 4 | null | 4 | 4 | 4 |
| `pax.upper` | `MECP/1/S01 4PAX` | pax | 4 | 4 | 4 | 4 | null | 4 | 4 | 4 |
| `pax.zero-skipped` | `MECP/1/S01 0pax 2pax` | pax | 2 | 2 | 2 | 2 | 0 | 2 | 2 | 2 |
| `pax.after-decimal` | `MECP/1/S01 1.5pax` | pax | 5 | 5 | 5 | null | null | null | null | null |

## upstream: GPS: gps (4 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `up.25` | `MECP/3/L06 95.0,200.0 47.3,8.5` | gps | {"lat": 47.3, "lon": 8.5} | {"lat": 47.3, "lon": 8.5} | {"lat": 47.3, "lon": 8.5} | {"lat": 47.3, "lon": 8.5} | {"lat": 95.0, "lon": 200.0} | n/a | {"lat": 47.3, "lon": 8.5} | {"lat": 47.3, "lon": 8.5} |
| `up.26` | `MECP/3/L02 2,5 km` | gps | null | null | null | null | {"lat": 2, "lon": 5} | n/a | null | null |
| `up.27` | `MECP/0/M04 +48.8566, 2.3522` | gps | {"lat": 48.8566, "lon": 2.3522} | {"lat": 48.8566, "lon": 2.3522} | {"lat": 48.8566, "lon": 2.3522} | {"lat": 48.8566, "lon": 2.3522} | null | n/a | {"lat": 48.8566, "lon": 2.3522} | {"lat": 48.8566, "lon": 2.3522} |
| `up.28` | `MECP/0/M04 90.0001,0.0` | gps | null | null | null | null | {"lat": 90.0001, "lon": 0.0} | n/a | null | null |

## upstream: Timestamp: timestamp (4 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `up.00` | `MECP/3/L06 @2460 @1400 @1530` | timestamp | "14:00" | "14:00" | "14:00" | "14:00" | "24:60" | "14:00" | "14:00" | "14:00" |
| `up.01` | `MECP/3/L06 @9999` | timestamp | null | null | null | null | "99:99" | null | null | null |
| `up.02` | `MECP/3/L01 @123` | timestamp | "01:23" | "01:23" | "01:23" | "01:23" | null | "01:23" | "01:23" | "01:23" |
| `up.03` | `MECP/2/T05 @1430,` | timestamp | "14:30" | "14:30" | "14:30" | "14:30" | null | "14:30" | "14:30" | "14:30" |

## 6.1 Reference: reference (2 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `ref.underscore` | `MECP/2/C08 #base_camp` | reference | "base-camp" | "base_camp" | "base_camp" | "base-camp" | n/a | n/a | "base-camp" | "base-camp" |
| `ref.upper` | `MECP/2/C08 #BaseCamp` | reference | "basecamp" | "BaseCamp" | "BaseCamp" | "basecamp" | n/a | n/a | "basecamp" | "basecamp" |

## 6.1 Severity: valid (2 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `env.sev4` | `MECP/4/M01` | valid | false | false | false | false | true | false | false | false |
| `env.sev9` | `MECP/9/M01` | valid | false | false | false | false | true | false | false | false |

## 6.1 Codes 3: valid (1 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `env.lowercase-first-code` | `MECP/1/t05 x` | valid | false | false | false | false | true | false | false | false |

## 6.1 Optional Freetext 10: duration (1 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `dur.huge` | `MECP/2/R03 99999999999999999999999min` | duration | (any) | null | 1e+23 | 1e+23 | n/a | null | 1e+23 | 1e+23 |

## 6.1 Optional Freetext 10: pax (1 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `pax.huge` | `MECP/1/S01 99999999999999999999999pax` | pax | (any) | null | 1e+23 | 1e+23 | 1e+23 | null | 1e+23 | 1e+23 |

## 6.1 Optional Freetext 4: gps (1 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `b.arabic-comma` | `MECP/0/M01 48.65,20.13،` | gps | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} | null | n/a | {"lat": 48.65, "lon": 20.13} | {"lat": 48.65, "lon": 20.13} |

## 6.1 Optional Freetext 6: gps (1 cases)

| Case | Input | Field | Spec | meshcore-tak-bridge | mesh-client | reticulum-mobile | wadamesh | meshcore-one | meshcore-companion | lora-dash |
|---|---|---|---|---|---|---|---|---|---|---|
| `gps.resume-after-invalid` | `MECP/3/L06 95.0,200.0 47.3,8.5` | gps | {"lat": 47.3, "lon": 8.5} | {"lat": 47.3, "lon": 8.5} | {"lat": 47.3, "lon": 8.5} | {"lat": 47.3, "lon": 8.5} | {"lat": 95.0, "lon": 200.0} | n/a | {"lat": 47.3, "lon": 8.5} | {"lat": 47.3, "lon": 8.5} |

