//! Harness adapter for the R3AKT `mecp` crate (the decoder REM and RCH use).
//! stdin: `<id>\t<hex utf-8 input>`; stdout: one JSON record per line.
use std::io::{self, BufRead, Write};

use serde_json::{Value, json};

fn record(input: &str) -> Value {
    let Some(m) = mecp::decode(input) else {
        return json!({ "valid": false });
    };
    let c = m.conventions;
    json!({
        "valid": true, "severity": m.severity, "codes": m.codes, "freetext": m.freetext,
        "appDesignator": c.app_designator, "gps": c.gps.map(|g| json!({ "lat": g.lat, "lon": g.lon })),
        "timestamp": c.timestamp, "language": c.language, "callsign": c.callsign,
        "reference": c.reference, "pax": c.pax, "duration": c.duration,
    })
}

fn main() {
    let mut out = io::BufWriter::new(io::stdout().lock());
    for line in io::stdin().lock().lines() {
        let line = line.expect("stdin");
        let Some((id, hex)) = line.split_once('\t') else { continue };
        let bytes: Vec<u8> = (0..hex.len())
            .step_by(2)
            .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).expect("hex"))
            .collect();
        let rec = match String::from_utf8(bytes) {
            Ok(s) => json!({ "id": id, "result": record(&s) }),
            Err(e) => json!({ "id": id, "error": e.to_string() }),
        };
        writeln!(out, "{rec}").expect("stdout");
    }
}
