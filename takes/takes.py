# /// script
# requires-python = ">=3.11"
# dependencies = ["librosa>=0.11", "numpy", "openai>=3.76", "pydantic>=2", "imageio-ffmpeg", "soundfile",
#   "basic-pitch==0.4.0", "onnxruntime", "setuptools<81"]
#
# [tool.uv]
# # Basic Pitch asks for TensorFlow or Core ML, but runs on onnxruntime alone.
# override-dependencies = ["tensorflow; python_version < '3'", "tensorflow-macos; python_version < '3'",
#   "tflite-runtime; python_version < '3'", "coremltools; python_version < '3'"]
# ///
"""Takes: turns a recording of a practice session into a timeline of what was practised.

    OPENAI_API_KEY=... uv run takes.py session.m4a
"""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent


def clock(t):
    return f"{int(t) // 60}:{int(t) % 60:02d}"


def load(path, ffmpeg):
    """Any audio or video file, as mono samples."""
    import numpy as np
    from notes import SR
    done = subprocess.run([ffmpeg, "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                          capture_output=True)
    if done.returncode or not done.stdout:
        sys.exit(f"Couldn't read any sound from {path}: {done.stderr.decode()[-300:].strip()}")
    return np.frombuffer(done.stdout, np.float32).copy()


def speed(pulse, start, end, about):
    """The measured tempo between two moments, counted at the level the model counts it."""
    inside = [t for t in pulse if start <= t < end]
    if len(inside) < 9:
        return None
    gaps = sorted(b - a for a, b in zip(inside, inside[1:]))
    middle = gaps[len(gaps) // 4: -(len(gaps) // 4)]  # leaves out beats either side of a break
    bpm = 60 * len(middle) / sum(middle)
    if about:
        bpm *= min((0.5, 2 / 3, 0.75, 1, 4 / 3, 1.5, 2), key=lambda k: abs(bpm * k / about - 1))
        if abs(bpm / about - 1) > 0.15:
            return None
    return round(bpm, 1)


def join(stretches, heard):
    """Puts measured times and tempos on what the model said, and flags what doesn't add up."""
    pulse = [t for s in stretches for t in s["beats"]]
    edges = [t for s in stretches for t in (s["start"], s["end"])]
    blocks, passes = [], []
    for b in (dict(b) for b in heard):
        mine = sorted((p for p in b.pop("passes") if b["start"] - 3 <= p["start"] < b["end"]), key=lambda p: p["start"])
        for side in ("start", "end"):
            near = min(edges, key=lambda t: abs(t - b[side]), default=b[side])
            if abs(near - b[side]) <= 3:
                b[side] = near
        if b["end"] <= b["start"]:
            continue
        ends = [p["start"] for p in mine[1:]] + [b["end"]]
        mine = [dict(p, start=max(p["start"], b["start"]), end=e, block=len(blocks)) for p, e in zip(mine, ends)]
        mine = [p for p in mine if p["end"] > p["start"]]
        for p in mine:
            p["bpm"] = speed(pulse, p["start"], p["end"], b["bpm"])
        whole = [p for p in mine if p["complete"]]
        b["counted"], b["partial"] = len(whole), len(mine) - len(whole)
        b["check"] = []
        if not b["sure"]:
            b["check"].append("the model wasn't sure")
        if b["bars"] and b["bpm"]:
            odd = 0
            for p in whole:
                want = b["bars"] * (b["beats_in_bar"] or 4) * 60 / (p["bpm"] or b["bpm"])
                odd += abs((p["end"] - p["start"]) / want - 1) > 0.15
            if odd:
                b["check"].append(f"{odd} of the {len(whole)} times through {'is' if odd == 1 else 'are'} the wrong length for {b['bars']} bars")
        blocks.append(b)
        passes += mine
    return blocks, passes


def title(b):
    name = b["tune"] or (f"Unknown tune (maybe {' or '.join(b['maybe'])})" if b["maybe"] else "")
    return ", ".join(x for x in (name, b["type"]) if x)


def describe(b, mine):
    bits = []
    if b["counted"]:
        bits.append(f"{b['counted']} time{'s' * (b['counted'] > 1)} through")
    if b["partial"]:
        bits.append(f"{b['partial']} partial")
    speeds = [round(p["bpm"]) for p in mine if p["complete"] and p["bpm"]]
    if speeds:
        low, high = min(speeds), max(speeds)
        bits.append(f"{low} bpm" if high - low < 3 else "bpm " + ", ".join(map(str, speeds)))
    elif b["bpm"]:
        bits.append(f"about {b['bpm']} bpm")
    if b["key"]:
        bits.append(b["key"])
    if b["bars"]:
        bits.append(f"{b['bars']} bars" + (f" {b['form']}" if b["form"] else ""))
    if b["instrument"]:
        bits.append(b["instrument"])
    return bits + b["tags"]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("recording", type=Path)
    ap.add_argument("-o", "--out", type=Path, help="folder for the result (default: beside the recording)")
    args = ap.parse_args()
    source = args.recording
    if not source.is_file():
        sys.exit(f"No such file: {source}")
    import listen
    if not os.environ.get(listen.KEY):
        sys.exit(f"Set {listen.KEY} first: {listen.MODEL} works out what was played.")

    import imageio_ffmpeg
    import openai
    import notes
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    out = args.out or source.with_name(source.stem + ".takes")
    out.mkdir(parents=True, exist_ok=True)
    y = load(source, ffmpeg)
    length = len(y) / notes.SR
    print(f"Finding the notes in {clock(length)} of sound...", file=sys.stderr)
    stretches = notes.read(y)
    subprocess.run([ffmpeg, "-v", "error", "-y", "-i", str(source), "-vn", "-ac", "1", "-b:a", "96k", str(out / "audio.mp3")], check=True)
    (out / "notes.txt").write_text(listen.written(stretches, 0, length))

    n = len(listen.clips([(s["start"], s["end"]) for s in stretches], length))
    print(f"Sending {n} clip{'s' * (n > 1)} to {listen.MODEL}...", file=sys.stderr)
    try:
        heard = listen.listen(out / "audio.mp3", stretches, length, ffmpeg)
    except openai.APIStatusError as e:
        sys.exit(f"OpenAI refused: {e.message}")
    (out / "heard.json").write_text(json.dumps(heard, indent=2))
    blocks, passes = join(stretches, heard)
    for i, b in enumerate(blocks):
        b["title"], b["details"] = title(b), describe(b, [p for p in passes if p["block"] == i])
    result = dict(name=source.stem, length=length, blocks=blocks, passes=passes)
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
