#!/usr/bin/env python3
"""Differential fuzzing of MECP decoders through the conformance adapters.

Mutates the inputs of MECP's freetext/tests.json, decodes each mutant with every
decoder, and records where a decoder departs from the @mecp/mecp reference. Each
departure is shrunk to a smallest input that still shows it; departures that an
existing vector already shows are dropped. Rounds repeat with derived seeds until
a round finds no new minimal input.

  python3 fuzz.py --mecp DIR --clients DIR --build DIR --seed N --out results.json

--mecp is an mecp-org/MECP checkout (the reference decoder and seed vectors);
--clients holds one snapshot per client; --build holds the compiled adapters.
"""

from __future__ import annotations

import argparse
import json
import random
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
ADAPTERS = HERE.parent / "adapters"
COMPARED = ["valid", "severity", "codes", "appDesignator", "pax", "gps", "timestamp",
            "language", "callsign", "reference", "duration"]
CLIENT_FIELDS = ["valid", "severity", "codes", "pax", "gps", "timestamp", "language",
                 "callsign", "reference", "duration"]
REFERENCE = "reference"


def decoders(mecp: Path, clients: Path, build: Path) -> dict[str, dict]:
    tsx = str(ADAPTERS / "ts/node_modules/.bin/tsx")
    ts = lambda name, rel: [tsx, str(ADAPTERS / "ts/adapter.mts"), name, str(clients / rel)]
    return {
        REFERENCE: {"cmd": ["node", str(HERE / "reference-adapter.mjs"), str(mecp)], "fields": COMPARED},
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


# ---- normalisation ---------------------------------------------------------------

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


def normalise(rec: dict | None, fields: list[str]) -> dict:
    """The common record: only the fields the decoder exposes, in one representation."""
    if rec is None or "error" in rec:
        return {"error": (rec or {}).get("error", "no output")}
    if not rec.get("valid"):
        return {"valid": False}
    out = {}
    for f in fields:
        v = rec.get(f)
        if f == "codes" and v is not None:
            v = [c.upper() for c in v]
        elif f == "gps" and v:
            v = [round(float(v["lat"]), 9), round(float(v["lon"]), 9)]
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


def run_decoder(dec: dict, inputs: list[str]) -> list[dict]:
    stdin = "".join(f"{i}\t{s.encode('utf-8', 'surrogatepass').hex()}\n" for i, s in enumerate(inputs))
    p = subprocess.run(dec["cmd"], input=stdin, capture_output=True, text=True, encoding="utf-8",
                       errors="replace", timeout=1800)
    got: dict[int, dict] = {}
    for line in filter(None, p.stdout.splitlines()):
        try:
            o = json.loads(line)
        except json.JSONDecodeError:
            raise SystemExit(f"{dec['cmd'][0]} wrote invalid JSON: {line}")
        got[int(o["id"])] = o.get("result") or {"error": o.get("error")}
    return [normalise(got.get(i), dec["fields"]) for i in range(len(inputs))]


def run_all(decs: dict[str, dict], inputs: list[str], only: set[str] | None = None) -> dict[str, list[dict]]:
    names = [n for n in decs if only is None or n in only]
    if not inputs:
        return {n: [] for n in names}
    with ThreadPoolExecutor(len(names)) as pool:
        outs = list(pool.map(lambda n: run_decoder(decs[n], inputs), names))
    return dict(zip(names, outs))


# ---- departures ------------------------------------------------------------------

def departures(ref: dict, got: dict, fields: list[str]) -> list[tuple[str, str]]:
    """(field, kind) for each way a decoder's record departs from the reference's."""
    if "error" in got:
        return [("valid", "error")]
    if "error" in ref:
        return []
    if ref.get("valid") is False or got.get("valid") is False:
        if ref.get("valid") == got.get("valid"):
            return []
        return [("valid", "rejects" if got.get("valid") is False else "accepts")]
    out = []
    for f in fields:
        if f == "valid":
            continue
        r, g = ref.get(f), got.get(f)
        if r == g:
            continue
        kind = "misses" if g is None else "invents" if r is None else "differs"
        out.append((f, kind))
    return out


def shows(decs, name, field, kind, ref, got) -> bool:
    return (field, kind) in departures(ref, got, decs[name]["fields"])


# ---- generator -------------------------------------------------------------------

# §6.6 whitespace, rule 4 boundaries, and characters that are neither.
WHITESPACE = ["\t", " ", "\u00a0", "\u1680", "\u2000", "\u2005", "\u200a", "\u202f", "\u205f", "\u3000"]
BOUNDARY = list(",.;:!?'\"()[]{}") + ["\n", "\f", "\r", "\u060c", "\u061b", "\u00ab", "\u2013", "\u2014",
                                      "\u2018", "\u201d", "\u2026", "\u3001", "\u3002", "\uff0c", "\uff1f"]
NEITHER = ["\u000b", "\ufeff", "\u200b", "\u2028", "\u2029", "\u0085", "\u180e", "/", "+", "-", "_", "#",
           "@", "~", "\u00b7", "\u2022"]
TRAILERS = [" ", "\t", "\r", "\n", "\r\n", "\n\r", "\n\n", "\r\r", " \n", "\n ", "\t\r\n", "\u00a0",
            "\u3000", "\u2028", "\ufeff", "\u000b", "\f", "  ", " \t ", "\u0085"]
ENVELOPE = re.compile(r"(MECP/[0-9]/)([A-Za-z][0-9]{2}(?:[ \t][A-Za-z][0-9]{2})*)(?:([ \t])(.*))?\Z", re.S)


def split(s: str):
    m = ENVELOPE.match(s)
    if not m:
        return None
    return m.group(1), m.group(2).split(), m.group(4) or ""


def join(head, codes, text):
    return head + " ".join(codes) + (" " + text if text else "")


def with_token(rng, s, token):
    parts = split(s)
    if not parts:
        return s + " " + token
    head, codes, text = parts
    words = text.split(" ") if text else []
    words.insert(rng.randint(0, len(words)), token)
    return join(head, codes, " ".join(words))


def m_separator(rng, s):
    spots = [i for i, c in enumerate(s) if c == " "] or [len(s)]
    i = rng.choice(spots)
    pool = rng.choice([WHITESPACE, BOUNDARY, NEITHER])
    rep = rng.choice(pool) * rng.choice([1, 1, 1, 2, 3])
    return s[:i] + rep + s[i + 1:] if rng.random() < 0.7 else s[:i] + rep + s[i:]


def m_trailing(rng, s):
    return s.rstrip(" ") + "".join(rng.choice(TRAILERS) for _ in range(rng.choice([1, 1, 2])))


def m_order(rng, s, seeds):
    parts = split(s)
    if not parts:
        return s
    head, codes, text = parts
    words = text.split(" ") if text else []
    donor = split(rng.choice(seeds))
    if donor and donor[2] and rng.random() < 0.5:
        words.insert(rng.randint(0, len(words)), rng.choice(donor[2].split(" ")))
    rng.shuffle(words)
    if rng.random() < 0.3:
        rng.shuffle(codes)
    return join(head, codes, " ".join(words))


def _coord(rng, limit):
    whole = rng.choice([0, 1, limit - 1, limit, limit + 1, rng.randint(0, limit)])
    decimals = rng.choice([0, 1, 4, 5, 6, 7, 8, 9, 12, 17, 20])
    frac = "".join(rng.choice("0000059999") for _ in range(decimals))
    sign = rng.choice(["", "", "-", "+", "\u2212"])
    num = f"{sign}{rng.choice(['', '0', '00']) if rng.random() < 0.1 else ''}{whole}"
    return num + (("." + frac) if decimals else rng.choice(["", "."]))


def m_gps(rng, s):
    sep = rng.choice([",", ",", ", ", ",  ", ";", " ,", ",\u00a0", "\uff0c"])
    return with_token(rng, s, f"{_coord(rng, 90)}{sep}{_coord(rng, 180)}")


def m_timestamp(rng, s):
    h, m = rng.choice([rng.randint(0, 23), 0, 23, 24, 25, 29, 99]), rng.choice([0, 59, 60, 99, rng.randint(0, 59)])
    form = rng.choice(["@{h:02}{m:02}", "@{h}:{m:02}", "@{h:02}:{m:02}", "@{h}{m:02}", "@{h:02}{m:02}0",
                       "@{h:02}:{m}", "@{h:02}{m:02}Z", "@{h:02}.{m:02}", "@@{h:02}{m:02}", "@{h:03}{m:02}"])
    return with_token(rng, s, form.format(h=h, m=m))


def m_duration(rng, s):
    parts = split(s)
    if parts and "R03" not in parts[1] and rng.random() < 0.8:
        parts[1].insert(rng.randint(0, len(parts[1])), rng.choice(["R03", "R03", "r03"]))
        s = join(*parts)
    n = rng.choice([0, 1, 2, 5, 15, 30, 45, 59, 60, 90, 120, 1440, 99999, 10 ** 12, 10 ** 22])
    unit = rng.choice(["min", "MIN", "Min", "m", "M", "h", "H", "hr", "hrs", "hour", "hours", "d", "D",
                       "day", "days", "s", "", " min", " h"])
    form = rng.choice(["{n}{u}", "{n}{u}", "ETA {n}{u}", "eta {n}{u}", "ETA{n}{u}", "ETA  {n}{u}",
                       "{h}h{mm}min", "{h}h{mm}", "{h}H{mm}MIN", "{h}:{mm:02}h", "{h}:{mm:02}", "{n}.5{u}",
                       "{n},5{u}", "0{n}{u}", "{h}h {mm}min", "{n}-{u}"])
    h, mm = rng.choice([0, 1, 2, 23, 24, 99]), rng.choice([0, 5, 30, 59, 60, 75])
    return with_token(rng, s, form.format(n=n, u=unit, h=h, mm=mm))


def m_user_code(rng, s):
    parts = split(s) or ("MECP/1/", ["A01"], "")
    head, codes, text = parts
    code = rng.choice(["U01", "U04", "U99", "U00", "u04", "U4", "U100", "U0A"])
    codes = list(codes)
    if rng.random() < 0.7:
        codes.insert(rng.randint(0, len(codes)), code)
    else:
        codes = [code]
    n = rng.choice([1, 2, 8, 31, 32, 33, 40])
    alphabet = rng.choice(["abcxyz", "ABC019", "a-_.b", "a/b:c", "\u00e9\u00fc", "app"])
    designator = "".join(rng.choice(alphabet) for _ in range(n))
    if rng.random() < 0.8:
        text = designator + (" " + text if text else "")
    return head + " ".join(codes) + (" " + text if text else "")


def m_length(rng, s):
    target = rng.choice([199, 200, 201, 202, 203, 256])
    fill = rng.choice(["a", "x ", "\u00e9", "\u20ac", "\U0001f600", "\u3000", " ", "4pax "])
    parts = split(s)
    if parts and not parts[2]:
        s = s + " "
    out = s
    while len(out.encode("utf-8")) < target:
        out += fill
    out = out.encode("utf-8")[:target].decode("utf-8", "ignore")
    if rng.random() < 0.5 and parts and parts[2]:
        # Push the original freetext to the end so its conventions straddle the limit.
        pad = out[len(s):]
        out = join(parts[0], parts[1], pad + parts[2])
    return out


MUTATORS = {"separator": m_separator, "trailing": m_trailing, "order": m_order, "gps": m_gps,
            "timestamp": m_timestamp, "duration": m_duration, "user-code": m_user_code, "length": m_length}


def generate(seed: int, count: int, seeds: list[str]) -> list[dict]:
    rng = random.Random(seed)
    out = []
    for i in range(count):
        parent = rng.randrange(len(seeds))
        s, chain = seeds[parent], []
        for _ in range(rng.choice([1, 1, 2, 2, 3])):
            name = rng.choice(list(MUTATORS))
            fn = MUTATORS[name]
            s = fn(rng, s, seeds) if name == "order" else fn(rng, s)
            chain.append(name)
        out.append({"input": s, "parent": parent, "chain": chain, "seed": seed, "index": i})
    return out


# ---- shrinking -------------------------------------------------------------------

SIMPLER = [" ", "0", "1", "A", "a"]


def deletions(s: str) -> list[str]:
    out, size = set(), max(1, len(s) // 2)
    while True:
        out.update(s[:i] + s[i + size:] for i in range(0, len(s), size))
        if size == 1:
            break
        size //= 2
    return sorted(out - {s}, key=rank)


def substitutions(s: str) -> list[str]:
    out = {s[:i] + r + s[i + 1:] for i, c in enumerate(s) for r in SIMPLER if r < c}
    return sorted(out - {s}, key=rank)


def rank(s: str):
    return (len(s.encode("utf-8")), sum(not c.isascii() for c in s), s)


def shrink(decs, jobs: list[dict]) -> None:
    """Shrink each job's input in place while its decoder keeps showing (field, kind)."""
    active = list(jobs)
    for j in active:
        j["phase"] = 0
    while active:
        batch, owners = [], []
        for j in active:
            for c in (deletions, substitutions)[j["phase"]](j["input"]):
                if rank(c) < rank(j["input"]):
                    owners.append(j)
                    batch.append(c)
        names = {REFERENCE} | {j["decoder"] for j in active}
        res = run_all(decs, batch, names)
        best: dict[int, str] = {}
        for k, (j, c) in enumerate(zip(owners, batch)):
            if shows(decs, j["decoder"], j["field"], j["kind"], res[REFERENCE][k], res[j["decoder"]][k]):
                cur = best.get(id(j))
                if cur is None or rank(c) < rank(cur):
                    best[id(j)] = c
        nxt = []
        for j in active:
            if id(j) in best:
                j["input"], j["phase"] = best[id(j)], 0
                nxt.append(j)
            elif j["phase"] == 0:
                j["phase"] = 1
                nxt.append(j)
        active = nxt
    for j in jobs:
        del j["phase"]


# ---- loop ------------------------------------------------------------------------

def shape(s: str) -> str:
    """A shrunk input with each digit run, letter run and §6.6 non-space whitespace run collapsed,
    so variants of one root cause (`@0:00:01min`, `@0:00:05min`) share a cluster."""
    classes = ["9" if c.isdigit() else "a" if c.isascii() and c.isalpha()
               else "_" if c in WHITESPACE and c != " " else c for c in s]
    return "".join(c for i, c in enumerate(classes) if i == 0 or c not in "9a_" or c != classes[i - 1])

def find(decs, inputs: list[str]):
    res = run_all(decs, inputs)
    hits = []
    for k in range(len(inputs)):
        ref = res[REFERENCE][k]
        for name in decs:
            if name == REFERENCE:
                continue
            for field, kind in departures(ref, res[name][k], decs[name]["fields"]):
                hits.append((k, name, field, kind))
    return res, hits


def pick_jobs(cases, hits, per_key: int, rng) -> list[dict]:
    """Up to per_key departures for each (decoder, field, kind, first mutator), from distinct parents."""
    groups: dict[tuple, list] = {}
    for k, name, field, kind in hits:
        key = (name, field, kind, cases[k].get("chain", ["vector"])[0])
        groups.setdefault(key, []).append(k)
    jobs = []
    for (name, field, kind, _), ks in sorted(groups.items()):
        rng.shuffle(ks)
        seen = set()
        for k in ks:
            if cases[k].get("parent") in seen:
                continue
            seen.add(cases[k].get("parent"))
            jobs.append({"decoder": name, "field": field, "kind": kind, "input": cases[k]["input"],
                         "origin": cases[k]})
            if len(seen) == per_key:
                break
    return jobs


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mecp", type=Path, required=True)
    ap.add_argument("--clients", type=Path, required=True)
    ap.add_argument("--build", type=Path, required=True)
    ap.add_argument("--seed", type=int, required=True)
    ap.add_argument("--per-round", type=int, default=3000)
    ap.add_argument("--per-key", type=int, default=3)
    ap.add_argument("--max-rounds", type=int, default=20)
    ap.add_argument("--known", type=Path, action="append", default=[],
                    help="more vector files (tests.json lists, or harness files with 'cases')")
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args()

    decs = decoders(args.mecp.resolve(), args.clients.resolve(), args.build.resolve())
    seeds = [t["input"] for t in json.loads((args.mecp / "freetext/tests.json").read_text())]
    known: list[str] = list(seeds)
    for path in args.known:
        data = json.loads(path.read_text())
        known += [c["input"] for c in (data["cases"] if isinstance(data, dict) else data)]
    known = list(dict.fromkeys(known))
    rng = random.Random(args.seed)

    # Departures that existing vectors already show, shrunk the same way.
    _, hits = find(decs, known)
    vector_jobs = pick_jobs([{"input": s, "parent": i} for i, s in enumerate(known)], hits, 10 ** 6, rng)
    shrink(decs, vector_jobs)
    covered = {(j["decoder"], j["field"], j["kind"], shape(j["input"])): j["origin"]["input"]
               for j in vector_jobs}

    clusters: dict[tuple, dict] = {}
    rounds = []
    for r in range(args.max_rounds):
        seed = args.seed * 1000 + r
        cases = generate(seed, args.per_round, seeds)
        _, hits = find(decs, [c["input"] for c in cases])
        jobs = pick_jobs(cases, hits, args.per_key, rng)
        shrink(decs, jobs)
        new = 0
        for j in jobs:
            key = (j["decoder"], j["field"], j["kind"], shape(j["input"]))
            if key in clusters:
                c = clusters[key]
                c["variants"] = sorted(set(c["variants"]) | {j["input"]}, key=rank)
                continue
            covered_by = covered.get(key) or (j["input"] if j["input"] in known else None)
            clusters[key] = {"decoder": key[0], "field": key[1], "kind": key[2], "shape": key[3],
                             "variants": [j["input"]], "origin": j["origin"], "round": r,
                             "covered_by": covered_by}
            new += covered_by is None
        rounds.append({"round": r, "seed": seed, "mutants": len(cases), "departures": len(hits),
                       "shrunk": len(jobs), "new_clusters": new})
        print(json.dumps(rounds[-1]), flush=True)
        write_result(args, decs, rounds, covered, clusters, outputs=False)
        if new == 0:
            break
    write_result(args, decs, rounds, covered, clusters, outputs=True)


def write_result(args, decs, rounds, covered, clusters, outputs: bool) -> None:
    result = {
        "seed": args.seed, "rounds": rounds, "decoders": {n: d["fields"] for n, d in decs.items()},
        "covered_by_vectors": [{"decoder": d, "field": f, "kind": k, "shape": sh, "vector": v}
                               for (d, f, k, sh), v in covered.items()],
        "clusters": list(clusters.values()),
    }
    if outputs:
        minimal = sorted({c["variants"][0] for c in clusters.values()}, key=rank)
        res = run_all(decs, minimal)
        result["outputs"] = {m: {n: res[n][i] for n in decs} for i, m in enumerate(minimal)}
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n")

if __name__ == "__main__":
    main()
