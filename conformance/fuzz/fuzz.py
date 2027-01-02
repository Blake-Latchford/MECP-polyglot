#!/usr/bin/env python3
"""Replays JS-oracle cases through MECP implementations and groups where they depart.

decode.jsonl and encode.jsonl come from target.mjs: each case carries the answer of the
@mecp/mecp reference from the latest MECP release, which is taken as right. A decoder
departs when its record differs from the case's expect and message; an encoder departs when
its text differs from the case's canonical, or it refuses what the reference encodes, or
the reverse.

  python3 fuzz.py --decode decode.jsonl [--encode encode.jsonl] --clients DIR --build DIR --out results.json
                  [--suite DIR]

--clients holds one snapshot per client; --build holds the compiled adapters. An adapter
that isn't built is skipped and listed as such. --suite is the suite folder the cases came
from (see oracle.mjs), for the reference's answers to shrunk cases and for its own vectors:
those are replayed and shrunk the same way, and a group one of them also shows is marked
known. Departures are grouped by implementation, field and kind, and clustered within a
group by the shape of the shrunk input; a cluster a vector shows with the same shape is known.

Encode adapters read one case per line: <id>, then \\t<field>=<value> for each field given,
with severity, pax and duration as JSON numbers, gps as <lat>,<lon>, codes as
comma-separated hex UTF-8 and other strings as hex UTF-8. They write
{"id": ..., "result": {"canonical": text or null}}.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
ADAPTERS = HERE.parent / "adapters"
COMPARED = ["valid", "severity", "codes", "appDesignator", "pax", "gps", "timestamp",
            "language", "callsign", "reference", "duration"]
CLIENT_FIELDS = ["valid", "severity", "codes", "pax", "gps", "timestamp", "language",
                 "callsign", "reference", "duration"]
STRING_FIELDS = ["freetext", "appDesignator", "timestamp", "language", "callsign", "reference"]
# §6.6 whitespace other than the space, which shape() keeps as written.
OTHER_SPACES = set("\t\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u202f\u205f\u3000")


def decoders(clients: Path, build: Path) -> dict[str, dict]:
    tsx = str(ADAPTERS / "ts/node_modules/.bin/tsx")
    ts = lambda name, rel: [tsx, str(ADAPTERS / "ts/adapter.mts"), name, str(clients / rel)]
    return {
        # Stores positions in microdegrees.
        "mecp-cpp": {"cmd": [str(build / "cpp/mecp-adapter-cpp"), "decode"], "fields": COMPARED, "gps_digits": 6},
        "r3akt": {"cmd": [str(build / "r3akt/target/release/mecp-adapter-r3akt")], "fields": COMPARED},
        "mecp-dart": {"cmd": [str(build / "dart/mecp-adapter-dart")], "fields": COMPARED},
        "mesh-client": {"cmd": ts("mesh-client", "mesh-client"), "fields": CLIENT_FIELDS},
        "meshcore-tak-bridge": {
            "cmd": [str(build / "tak/build/install/mecp-adapter-tak-bridge/bin/mecp-adapter-tak-bridge")],
            "fields": CLIENT_FIELDS},
        "wadamesh": {"cmd": ["lua5.4", str(HERE / "wadamesh-adapter.lua"),
                             str(clients / "wadamesh/deploy/apps/mecp/1.3/mecp.lua")],
                     "fields": ["valid", "severity", "codes", "pax", "gps", "timestamp"]},
        "meshcore-one": {"cmd": [str(build / "mc1/build/mc1-adapter")],
                         "fields": ["valid", "severity", "codes", "pax", "timestamp", "duration"]},
        "meshcore-companion": {"cmd": ts("meshcore-companion", "meshcore-companion"), "fields": CLIENT_FIELDS},
        "lora-dash": {"cmd": ts("lora-dash", "SV8TTL-LoRa-Dash"), "fields": CLIENT_FIELDS},
    }


def encoders(clients: Path, build: Path) -> dict[str, dict]:
    tsx = str(ADAPTERS / "ts/node_modules/.bin/tsx")
    return {
        "mecp-cpp": {"cmd": [str(build / "cpp/mecp-adapter-cpp"), "encode"]},
        "r3akt": {"cmd": [str(build / "r3akt/target/release/mecp-adapter-r3akt"), "encode"]},
        "mecp-dart": {"cmd": [str(build / "dart/mecp-adapter-dart"), "encode"]},
        "lora-dash": {"cmd": [tsx, str(ADAPTERS / "ts/adapter.mts"), "lora-dash", str(clients / "SV8TTL-LoRa-Dash"),
                              "--encode"]},
    }


def runnable(adapter: dict) -> bool:
    return all(Path(part).exists() for part in adapter["cmd"] if "/" in part)


def _number(v):
    if v is None:
        return None
    if isinstance(v, str):
        try:
            v = float(v)
        except ValueError:
            return v
    if isinstance(v, float) and v.is_integer() and abs(v) < 1e300:
        return int(v)
    return v


def normalise(rec: dict | None, fields: list[str], gps_digits: int = 9) -> dict:
    """The common record: only the fields the decoder exposes, in one representation."""
    if rec is None or "error" in rec:
        return {"error": (rec or {}).get("error", "no output")}
    if "skip" in rec:
        return {"skip": rec["skip"]}
    if not rec.get("valid"):
        return {"valid": False}
    out: dict = {"truncated": True} if rec.get("truncated") else {}
    for f in fields:
        v = rec.get(f)
        if f == "codes" and v is not None:
            v = [c.upper() for c in v]
        elif f == "gps" and v:
            v = [round(float(v["lat"]), gps_digits), round(float(v["lon"]), gps_digits)]
        elif f in ("pax", "duration", "severity"):
            v = _number(v)
        elif f == "timestamp" and v:
            v = v if ":" in v else f"{v[:2]}:{v[2:]}"
        elif f in ("language", "reference") and v:
            v = v.lower().replace("_", "-")
        elif f == "callsign" and v:
            v = v.upper()
        out[f] = v if v not in ("", []) or f == "codes" else None
    return out


# The §6.6 GPS token in a canonical string: what a decoder keeping microdegrees should hold.
CANONICAL_GPS = re.compile(r"(?:^| )(-?[0-9]+\.[0-9]{1,6}),(-?[0-9]+\.[0-9]{1,6})(?= |\Z)")


def expected_decode(case: dict, decoder: dict) -> dict:
    if case["expect"] is None:
        return {"valid": False}
    rec = {"valid": True, "severity": case["message"]["severity"], "codes": case["message"]["codes"], **case["expect"]}
    digits = decoder.get("gps_digits", 9)
    if digits < 9 and rec.get("gps"):
        match = CANONICAL_GPS.search(case["canonical"])
        rec["gps"] = {"lat": float(match[1]), "lon": float(match[2])} if match else rec["gps"]
    return normalise(rec, decoder["fields"], digits)


def run_adapter(cmd: list[str], lines: list[str]) -> list[dict | None]:
    stdin = "".join(f"{i}\t{line}\n" for i, line in enumerate(lines))
    p = subprocess.run(cmd, input=stdin, capture_output=True, text=True, encoding="utf-8",
                       errors="replace", timeout=1800)
    got: dict[int, dict] = {}
    for line in filter(None, p.stdout.split("\n")):
        try:
            o = json.loads(line)
        except json.JSONDecodeError:
            raise SystemExit(f"{cmd[0]} wrote invalid JSON: {line}")
        got[int(o["id"])] = o.get("result") or {"error": o.get("error")}
    return [got.get(i) for i in range(len(lines))]


def decode_line(case: dict) -> str:
    return case["input"].encode("utf-8", "surrogatepass").hex()


def encode_line(case: dict) -> str:
    fields = {**case["message"], **case["expect"]}
    parts = []
    for name, value in fields.items():
        if value is None or value == "":
            continue
        if name == "codes":
            parts.append(f"codes={','.join(code.encode().hex() for code in value)}")
        elif name == "gps":
            parts.append(f"gps={json.dumps(value['lat'])},{json.dumps(value['lon'])}")
        elif name in STRING_FIELDS:
            parts.append(f"{name}={str(value).encode().hex()}")
        else:
            parts.append(f"{name}={json.dumps(value)}")
    return "\t".join(parts)


def decode_departures(want: dict, got: dict, fields: list[str]) -> list[tuple[str, str]]:
    """(field, kind) for each way a decoder's record departs from the expected one."""
    if "skip" in got:
        return []
    if "error" in got:
        return [("valid", "error")]
    if want.get("valid") is False or got.get("valid") is False:
        if want.get("valid") == got.get("valid"):
            return []
        return [("valid", "rejects" if got.get("valid") is False else "accepts")]
    if got.get("truncated"):
        # §6.1: an oversize parse need not keep more codes or freetext than the decoder stores.
        codes = got.get("codes") or []
        prefix = codes == (want.get("codes") or [])[:len(codes)]
        return [] if got.get("severity") == want.get("severity") and prefix else [("codes", "differs")]
    out = []
    for f in fields:
        if f == "valid" or want.get(f) == got.get(f):
            continue
        kind = "misses" if got.get(f) is None else "invents" if want.get(f) is None else "differs"
        out.append((f, kind))
    return out


def encode_departure(want: str | None, got: dict | None) -> str | None:
    """How an encoder's answer departs from the reference's canonical text, or None."""
    if got is None or "error" in got:
        return "error"
    if "skip" in got:
        return None
    text = got.get("canonical")
    if text == want:
        return None
    return "refuses" if text is None else "accepts" if want is None else "differs"


def run_all(adapters: dict[str, dict], batches: dict[str, list[str]]) -> dict[str, list]:
    with ThreadPoolExecutor(len(batches) or 1) as pool:
        names = list(batches)
        return dict(zip(names, pool.map(lambda name: run_adapter(adapters[name]["cmd"], batches[name]), names)))


def find_departures(mode: str, cases: list[dict], adapters: dict[str, dict]) -> list[dict]:
    """One job per (case, implementation, field, kind) that departs from the reference."""
    line = decode_line if mode == "decode" else encode_line
    outputs = run_all(adapters, {name: [line(case) for case in cases] for name in adapters})
    jobs = []
    for name, records in outputs.items():
        for case, rec in zip(cases, records):
            for field, kind in departures_of(mode, adapters[name], case, rec):
                jobs.append({"implementation": name, "mode": mode, "field": field, "kind": kind,
                             "case": case, "origin": case["title"], "got": rec})
    return jobs


def departures_of(mode: str, adapter: dict, case: dict, rec: dict | None) -> list[tuple[str, str]]:
    if mode == "decode":
        got = normalise(rec, adapter["fields"], adapter.get("gps_digits", 9))
        return decode_departures(expected_decode(case, adapter), got, adapter["fields"])
    kind = encode_departure(case["canonical"], rec)
    return [("encode", kind)] if kind else []


class Shrinker:
    """generators.mjs's shrink server: fast-check candidates with the reference's answers."""

    def __init__(self, suite: Path | None) -> None:
        self.process = subprocess.Popen(["node", str(HERE / "generators.mjs"), "shrink",
                                         *(["--suite", str(suite)] if suite else [])], stdin=subprocess.PIPE,
                                        stdout=subprocess.PIPE, text=True, encoding="utf-8")

    def candidates(self, jobs: list[dict]) -> list[list[dict]]:
        value = lambda job: job["case"]["input"] if job["mode"] == "decode" else \
            {"message": job["case"]["message"], "expect": job["case"]["expect"]}
        self.process.stdin.write(json.dumps([{"mode": job["mode"], "value": value(job)} for job in jobs]) + "\n")
        self.process.stdin.flush()
        return json.loads(self.process.stdout.readline())

    def close(self) -> None:
        self.process.stdin.close()
        self.process.wait()


def shrink(jobs: list[dict], adapters: dict[str, dict[str, dict]], max_rounds: int, suite: Path | None) -> int:
    """Replace each job's case with fast-check's first candidate that still departs the same way,
    until none does. Returns the number of rounds."""
    shrinker = Shrinker(suite)
    active = list(jobs)
    rounds = 0
    try:
        while active and rounds < max_rounds:
            rounds += 1
            offered = shrinker.candidates(active)
            batches: dict[tuple, list] = {}
            for job, candidates in zip(active, offered):
                batches.setdefault((job["mode"], job["implementation"]), []).extend(
                    (job, order, candidate) for order, candidate in enumerate(candidates))
            best: dict[int, tuple] = {}
            for (mode, name), items in batches.items():
                adapter = adapters[mode][name]
                line = decode_line if mode == "decode" else encode_line
                records = run_adapter(adapter["cmd"], [line(candidate) for _, _, candidate in items])
                for (job, order, candidate), rec in zip(items, records):
                    if (job["field"], job["kind"]) in departures_of(mode, adapter, candidate, rec) and \
                            (id(job) not in best or order < best[id(job)][0]):
                        best[id(job)] = (order, candidate, rec)
            for job in active:
                if id(job) in best:
                    _, job["case"], job["got"] = best[id(job)]
            active = [job for job in active if id(job) in best]
    finally:
        shrinker.close()
    return rounds


def group_key(job: dict) -> tuple:
    if job["mode"] == "decode":
        return (job["implementation"], "decode", job["field"], job["kind"])
    case = job["case"]
    needed = [name for name, value in case["expect"].items() if value not in (None, "")]
    if case["message"]["freetext"]:
        needed.append("freetext")
    return (job["implementation"], "encode", "+".join(sorted(needed)) or "severity and codes", job["kind"])


def shape(text: str) -> str:
    """The shrunk input with each digit run, ASCII letter run and run of other §6.6 whitespace
    collapsed, so variants of one cause (`@0:00:01min`, `@0:00:05min`) share a cluster."""
    classes = ["9" if c.isdigit() else "a" if c.isascii() and c.isalpha() else "_" if c in OTHER_SPACES else c
               for c in text]
    return "".join(c for i, c in enumerate(classes) if i == 0 or c not in "9a_" or c != classes[i - 1])


def cluster_key(job: dict) -> str:
    return shape(job["case"]["input"]) if job["mode"] == "decode" else ""


def example(job: dict) -> dict:
    case = job["case"]
    if job["mode"] == "decode":
        return {"input": case["input"], "expect": case["expect"], "message": case["message"],
                "got": job["got"], "origin": job["origin"]}
    return {"message": case["message"], "expect": case["expect"], "expected": case["canonical"],
            "got": (job["got"] or {}).get("canonical"), "origin": job["origin"]}


def groups_of(jobs: list[dict], vector_jobs: list[dict]) -> list[dict]:
    """Groups with their clusters, each marked known when a release vector shows it too."""
    known_groups = {group_key(job) for job in vector_jobs}
    known = {group_key(job) + (cluster_key(job),) for job in vector_jobs}
    size = lambda e: len(json.dumps(e.get("input") or [e.get("message"), e.get("expect")], ensure_ascii=False))
    groups: dict[tuple, dict] = {}
    for job in jobs:
        key = group_key(job)
        group = groups.setdefault(key, {"implementation": key[0], "mode": key[1], "field": key[2], "kind": key[3],
                                        "count": 0, "clusters": {}})
        group["count"] += 1
        cluster = group["clusters"].setdefault(cluster_key(job), {"shape": cluster_key(job), "count": 0,
                                                                  "known": key + (cluster_key(job),) in known,
                                                                  "example": example(job)})
        cluster["count"] += 1
        if size(example(job)) < size(cluster["example"]):
            cluster["example"] = example(job)
    out = []
    for _, group in sorted(groups.items()):
        clusters = sorted(group["clusters"].values(), key=lambda c: -c["count"])
        out.append({**group, "known": group_key_of(group) in known_groups, "clusters": clusters})
    return out


def group_key_of(group: dict) -> tuple:
    return (group["implementation"], group["mode"], group["field"], group["kind"])


def read_jsonl(path: Path) -> list[dict]:
    # split("\n"): the files keep U+2028 and U+0085 raw inside strings, which splitlines() breaks on.
    return [json.loads(line) for line in path.read_text(encoding="utf-8").split("\n") if line]


def vector_cases(suite: Path) -> dict[str, list[dict]]:
    """The suite's own tests.json as decode cases, and as encode cases with the reference's answer."""
    tests = json.loads((suite / "tests.json").read_text(encoding="utf-8"))
    with tempfile.TemporaryDirectory() as scratch:
        fields, encoded = Path(scratch, "fields.jsonl"), Path(scratch, "encode.jsonl")
        fields.write_text("".join(json.dumps({"title": t["title"], "message": t["message"], "expect": t["expect"]},
                                             ensure_ascii=False) + "\n" for t in tests if t["message"]), encoding="utf-8")
        subprocess.run(["node", str(HERE / "oracle.mjs"), "encode", str(fields), "--suite", str(suite),
                        "--out", str(encoded)], check=True, capture_output=True)
        return {"decode": tests, "encode": read_jsonl(encoded)}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--decode", type=Path, required=True)
    ap.add_argument("--encode", type=Path)
    ap.add_argument("--clients", type=Path, required=True)
    ap.add_argument("--build", type=Path, required=True)
    ap.add_argument("--max-rounds", type=int, default=300)
    ap.add_argument("--suite", type=Path, default=HERE / ".cache/freetext")
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args()

    build, clients, suite = args.build.resolve(), args.clients.resolve(), args.suite.resolve()
    adapters = {"decode": decoders(clients, build), "encode": encoders(clients, build)}
    vectors = vector_cases(suite)
    jobs, vector_jobs, skipped, ran = [], [], [], {}
    for mode, path in (("decode", args.decode), ("encode", args.encode)):
        if path is None:
            continue
        cases = read_jsonl(path)
        ready = {name: adapter for name, adapter in adapters[mode].items() if runnable(adapter)}
        skipped += [f"{name} ({mode})" for name in adapters[mode] if name not in ready]
        ran[mode] = {"cases": len(cases), "vectors": len(vectors[mode]), "implementations": sorted(ready)}
        jobs += find_departures(mode, cases, ready)
        vector_jobs += find_departures(mode, vectors[mode], ready)
    rounds = shrink(jobs + vector_jobs, adapters, args.max_rounds, suite)
    groups = groups_of(jobs, vector_jobs)
    result = {"ran": ran, "skipped_not_built": skipped, "departures": len(jobs),
              "vector_departures": len(vector_jobs), "shrink_rounds": rounds, "groups": groups}
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for mode, info in ran.items():
        print(f"{mode}: {info['cases']} cases and {info['vectors']} release vectors through "
              f"{', '.join(info['implementations']) or 'nothing'}")
    if skipped:
        print(f"not built, skipped: {', '.join(skipped)}")
    new = sum(not g["known"] for g in groups)
    print(f"{len(jobs)} departures ({len(vector_jobs)} on release vectors), shrunk in {rounds} rounds: "
          f"{len(groups)} groups, {new} that no release vector shows")
    for g in groups:
        print(f"  {g['implementation']:20} {g['mode']:6} {g['field']:28} {g['kind']:8} {g['count']:5}  "
              f"{'known' if g['known'] else 'new':5}  {len(g['clusters'])} clusters")


if __name__ == "__main__":
    main()
