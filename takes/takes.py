# /// script
# requires-python = ">=3.11"
# dependencies = ["librosa>=1.0", "numpy", "numba", "google-genai>=3.12", "openai>=3.76", "pydantic>=2", "imageio-ffmpeg", "soundfile"]
# ///
"""Takes: turns a recording of a practice session into a timeline of what was practised.

    uv run takes.py session.m4a              measure and listen (needs GEMINI_API_KEY)
    uv run takes.py session.m4a --no-listen  measure only: free, and nothing leaves this computer
    uv run takes.py --demo                   a made-up session, measured only
"""
import argparse
import json
import os
import subprocess
import sys
from dataclasses import asdict
from pathlib import Path

HERE = Path(__file__).parent


def clock(t):
    return f"{int(t) // 60}:{int(t) % 60:02d}"


def load(path, ffmpeg):
    """Any audio or video file, as mono samples."""
    import numpy as np
    from measure import SR
    done = subprocess.run([ffmpeg, "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                          capture_output=True)
    if done.returncode or not done.stdout:
        sys.exit(f"Couldn't read any sound from {path}: {done.stderr.decode()[-300:].strip()}")
    return np.frombuffer(done.stdout, np.float32).copy()


def measured_blocks(regions, passes):
    """Blocks from measuring alone: runs of the same part, and whatever is left over."""
    out = []
    for p in passes:
        last = out[-1] if out else None
        if last and last["part"] == p["part"] and p["start"] - last["end"] < 10:
            last["end"] = p["end"]
        else:
            out.append(dict(start=p["start"], end=p["end"], part=p["part"], type="repeated"))
    for a, b in regions:
        at = a
        for p in [p for p in passes if p["end"] > a and p["start"] < b] + [dict(start=b, end=b)]:
            if p["start"] - at > 5:
                out.append(dict(start=at, end=p["start"], part=None, type="other"))
            at = max(at, p["end"])
    blank = dict(tune=None, maybe=[], sure=True, instrument=None, times_through=None, bpm=None, tags=[])
    return sorted(({**blank, **b} for b in out), key=lambda b: b["start"])


def merge(regions, passes, heard):
    """Joins what was measured to what was heard. Without `heard`, blocks are only measured."""
    blocks = [dict(b) for b in heard] if heard is not None else measured_blocks(regions, passes)
    # Measured edges are closer than the model's clock.
    edges = [t for p in passes for t in (p["start"], p["end"])] + [t for r in regions for t in r]
    for b in blocks:
        for side in ("start", "end"):
            near = min(edges, key=lambda t: abs(t - b[side]), default=b[side])
            if abs(near - b[side]) <= 3:
                b[side] = near
    blocks = [b for b in blocks if b["end"] > b["start"]]
    for p in passes:
        mid = (p["start"] + p["end"]) / 2
        p["block"] = next((i for i, b in enumerate(blocks) if b["start"] <= mid < b["end"]), None)
    for i, b in enumerate(blocks):
        mine = [p for p in passes if p["block"] == i]
        whole = [p for p in mine if p["complete"]]
        b["counted"], b["partial"] = len(whole), len(mine) - len(whole)
        b["check"] = []
        if not b["sure"]:
            b["check"].append("the model wasn't sure")
        if b["times_through"] and whole and b["times_through"] != len(whole):
            b["check"].append(f"heard {b['times_through']} times through, measured {len(whole)}")
        # A beat tracker can count the wrong level (half, double, or in threes); the model's
        # tempo says which.
        if b["bpm"] and whole:
            typical = sorted(p["bpm"] for p in whole)[len(whole) // 2]
            times = min((0.5, 2 / 3, 0.75, 1, 4 / 3, 1.5, 2), key=lambda k: abs(typical * k / b["bpm"] - 1))
            for p in whole:
                p["bpm"] = round(p["bpm"] * times, 1)
    return blocks


def title(b):
    if b.get("part") is not None:
        return f"Repeated part {chr(65 + b['part'])}"
    if b["type"] == "other" and "part" in b:
        return "Played once, or not matched"
    name = b["tune"] or (f"Unknown tune (maybe {' or '.join(b['maybe'])})" if b["maybe"] else "")
    return ", ".join(x for x in (name, b["type"]) if x) or b["type"]


def describe(b, passes, i):
    mine = [p for p in passes if p["block"] == i]
    whole = [p for p in mine if p["complete"]]
    bits = []
    if whole:
        bits.append(f"{len(whole)} time{'s' * (len(whole) > 1)} through")
    if b["partial"]:
        bits.append(f"{b['partial']} partial")
    speeds = [round(p["bpm"]) for p in whole if p["bpm"]]
    if speeds:
        bits.append("bpm " + ", ".join(map(str, speeds)))
    elif b["bpm"]:
        bits.append(f"about {b['bpm']} bpm")
    if b["instrument"]:
        bits.append(b["instrument"])
    return bits + b["tags"]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("recording", nargs="?", type=Path)
    ap.add_argument("--no-listen", action="store_true", help="measure only; send nothing anywhere")
    ap.add_argument("--demo", action="store_true", help="use a made-up session")
    ap.add_argument("-o", "--out", type=Path, help="folder for the result (default: beside the recording)")
    args = ap.parse_args()
    if bool(args.recording) == args.demo:
        ap.error("give a recording, or --demo")
    if args.recording and not args.recording.is_file():
        sys.exit(f"No such file: {args.recording}")
    hear = not (args.no_listen or args.demo)
    if hear:
        import listen
        if not os.environ.get(listen.KEY):
            sys.exit(f"Set {listen.KEY} to have {listen.MODEL} name the tunes, or add --no-listen to only measure.")

    import imageio_ffmpeg
    import measure
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    source = args.recording or Path("demo.wav")
    out = args.out or source.with_name(source.stem + ".takes")
    out.mkdir(parents=True, exist_ok=True)
    if args.demo:
        import soundfile
        from demo import session
        y, _ = session()
        source = out / "demo.wav"
        soundfile.write(source, y, measure.SR)
    else:
        y = load(source, ffmpeg)
    length = len(y) / measure.SR
    print(f"Measuring {clock(length)} of sound...", file=sys.stderr)
    regions, found = measure.measure(y)
    regions = [(float(a), float(b)) for a, b in regions]
    passes = [asdict(p) for p in found]
    subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(source), "-vn", "-ac", "1", "-b:a", "96k", str(out / "audio.mp3")], check=True)

    heard = None
    if hear:
        n = len(listen.clips(regions, length))
        print(f"Sending {n} clip{'s' * (n > 1)} to {listen.MODEL}...", file=sys.stderr)
        heard = listen.listen(out / "audio.mp3", regions, length, ffmpeg)
        (out / "heard.json").write_text(json.dumps(heard, indent=2))
    blocks = merge(regions, passes, heard)
    for i, b in enumerate(blocks):
        b["title"], b["details"] = title(b), describe(b, passes, i)
    result = dict(name=source.stem, length=length, listened=hear, regions=regions, blocks=blocks, passes=passes)
    (out / "result.json").write_text(json.dumps(result, indent=2))
    page = (HERE / "timeline.html").read_text().replace("/*RESULT*/null", json.dumps(result).replace("<", "\\u003c"))
    (out / "timeline.html").write_text(page)

    for b in blocks:
        print(f"{clock(b['start']):>6} - {clock(b['end']):<6} {b['title']}")
        if b["details"]:
            print(" " * 16 + "; ".join(b["details"]))
        if b["check"]:
            print(" " * 16 + "CHECK: " + "; ".join(b["check"]))
    print(f"\nTimeline: {out / 'timeline.html'}")


if __name__ == "__main__":
    main()
