//! Harness adapter for the R3AKT `mecp` crate (the codec REM and RCH use).
//!
//!   mecp-adapter-r3akt [decode]  stdin: `<id>\t<hex utf-8 input>`
//!   mecp-adapter-r3akt encode    stdin: `<id>`, then `\t<field>=<value>` per field (see fuzz.py)
//!   stdout: one JSON record per line.
//!
//! A value the typed fields can't hold (a fractional or negative number, a severity past 255)
//! is a refusal, as refusing before `encode()` counts the same.
use std::io::{self, BufRead, Write};

use mecp::{Conventions, Gps, Message};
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

fn from_hex(hex: &str) -> Result<String, String> {
    let bytes: Vec<u8> = (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).expect("hex"))
        .collect();
    String::from_utf8(bytes).map_err(|e| e.to_string())
}

/// The integer a JSON number stands for, if it is whole and fits `T`.
fn whole<T: TryFrom<u64>>(text: &str) -> Option<T> {
    let number: f64 = serde_json::from_str(text).ok()?;
    if number.fract() != 0.0 || !(0.0..u64::MAX as f64).contains(&number) {
        return None;
    }
    T::try_from(number as u64).ok()
}

/// `None` when a value can't be given to the crate's fields.
fn fields(given: &[&str]) -> Result<Option<Message>, String> {
    let mut message = Message::default();
    let mut values = Conventions::default();
    for field in given {
        let (name, value) = field.split_once('=').expect("field");
        match name {
            "severity" => match whole(value) {
                Some(severity) => message.severity = severity,
                None => return Ok(None),
            },
            "codes" => {
                message.codes = value
                    .split(',')
                    .filter(|code| !code.is_empty())
                    .map(from_hex)
                    .collect::<Result<_, _>>()?;
            }
            "freetext" => message.freetext = from_hex(value)?,
            "appDesignator" => values.app_designator = Some(from_hex(value)?),
            "gps" => {
                let (lat, lon) = value.split_once(',').expect("lat,lon");
                let degrees = |text| serde_json::from_str::<f64>(text).map_err(|e| e.to_string());
                values.gps = Some(Gps { lat: degrees(lat)?, lon: degrees(lon)? });
            }
            "timestamp" => values.timestamp = Some(from_hex(value)?),
            "language" => values.language = Some(from_hex(value)?),
            "callsign" => values.callsign = Some(from_hex(value)?),
            "reference" => values.reference = Some(from_hex(value)?),
            "pax" => match whole(value) {
                Some(pax) => values.pax = Some(pax),
                None => return Ok(None),
            },
            "duration" => match whole(value) {
                Some(minutes) => values.duration = Some(minutes),
                None => return Ok(None),
            },
            _ => return Err(format!("unknown field {name}")),
        }
    }
    message.conventions = values;
    Ok(Some(message))
}

fn encode_record(given: &[&str]) -> Result<Value, String> {
    let canonical = fields(given)?.and_then(|message| message.encode().ok());
    Ok(json!({ "canonical": canonical }))
}

fn main() {
    let encode = std::env::args().nth(1).as_deref() == Some("encode");
    let mut out = io::BufWriter::new(io::stdout().lock());
    for line in io::stdin().lock().lines() {
        let line = line.expect("stdin");
        if line.is_empty() {
            continue;
        }
        let mut parts = line.split('\t');
        let id = parts.next().expect("id");
        let result = if encode {
            encode_record(&parts.collect::<Vec<_>>())
        } else {
            from_hex(parts.next().unwrap_or("")).map(|input| record(&input))
        };
        let rec = match result {
            Ok(result) => json!({ "id": id, "result": result }),
            Err(e) => json!({ "id": id, "error": e }),
        };
        writeln!(out, "{rec}").expect("stdout");
    }
}
