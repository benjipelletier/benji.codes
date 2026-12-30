"""Asks a model what was played, giving it the recording and the notes together."""
import base64
import os
import subprocess
import tempfile
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

import notes

MODEL = os.environ.get("TAKES_MODEL", "gpt-6.3-astra")
KEY = "OPENAI_API_KEY"
LONGEST = 18 * 60  # OpenAI takes up to 20 minutes of audio at once

PROMPT = """This is part of a musician's practice session, recorded on a phone, possibly with a \
backing track. You get the recording, and notes that software took from it. Divide it into \
blocks, in order, so they can find their way back to things.

Use the recording for what kind of playing it is, the instrument, and talking or singing. Use \
the notes for the harmony: work out the chords bar by bar, find where they repeat, and identify \
the tune, key and form from that. Then check the two against each other.

How to read the notes: each row is about one bar of 4 beats. It has the row number, the time, \
the lowest note on each beat, the pitch classes that ring longest, and the highest notes on \
each beat. There are mistakes in them, octaves can be wrong, rows may start on a beat other \
than the first, and the tempo may be half or double. A backing track is mixed in with the playing.

Block types:
- head: playing the tune's melody, embellished or not
- solo: improvising over the tune's changes
- comping: playing the chords, with no melody
- exercise: scales, patterns, technique
- talking: speech, or noise that isn't playing
- other: anything else, such as singing; say what it is in the tags

Rules:
- Start a new block when the tune or the type changes, or when they stop and start again. \
Playing the same thing several times in a row is ONE block.
- passes has one entry for each time through the form in that block, with the time it starts. \
complete is false for one that is cut short or is a false start. Many tunes have two halves \
that begin alike: once through means the whole form. Leave it empty for talking.
- tune is the title if you recognise it from the melody or the changes. If you don't, use \
null and put any guesses in maybe. A wrong title is worse than null.
- If one part of the session tells you the tune, use that title wherever it is played.
- form is such as "AABA", bars is the length of the whole form, and chords is what was played \
once through it, one bar between each |, with a line break every 4 bars.
- bpm is the tempo you'd count it in at.
- tags are up to four short labels useful to someone looking back at their practice, such as \
"working on the bridge", "speeding up", "stopped after a slip". No praise and no criticism.
- Skip silence. Times are from the start of this clip, as minutes:seconds."""


class Pass(BaseModel):
    start: str = Field(description="minutes:seconds, such as 3:07")
    complete: bool


class Block(BaseModel):
    start: str = Field(description="minutes:seconds, such as 3:07")
    end: str
    type: Literal["head", "solo", "comping", "exercise", "talking", "other"]
    tune: str | None
    maybe: list[str]
    sure: bool = Field(description="false if the type or the tune is a guess")
    instrument: str | None
    key: str | None
    bpm: int | None
    beats_in_bar: int | None
    form: str | None
    bars: int | None
    chords: str | None
    passes: list[Pass]
    tags: list[str]


class Heard(BaseModel):
    blocks: list[Block]


def seconds(clock: str) -> float:
    total = 0.0
    for part in clock.strip().split(":"):
        total = total * 60 + float(part)
    return total


def clips(regions, length):
    """Cuts the session into clips the model can take, in the longest silence available."""
    gaps = [(a[1], b[0]) for a, b in zip(regions, regions[1:])]
    out, start = [], 0.0
    while length - start > LONGEST:
        usable = [g for g in gaps if start + LONGEST / 3 < (g[0] + g[1]) / 2 < start + LONGEST]
        cut = sum(max(usable, key=lambda g: g[1] - g[0])) / 2 if usable else start + LONGEST
        out.append((start, cut))
        start = cut
    return out + [(start, length)]


def ask_openai(prompt, mp3, client=None):
    from openai import OpenAI
    client = client or OpenAI()
    data = base64.b64encode(mp3).decode()
    response = client.responses.parse(
        model=MODEL,
        input=[{"role": "user", "content": [
            {"type": "input_text", "text": prompt},
            {"type": "input_audio", "audio_url": f"data:audio/mpeg;base64,{data}", "format": {"type": "audio/mpeg"}},
        ]}],
        text_format=Heard,
        store=False,
    )
    return response.output_parsed


def written(stretches, start, end):
    """The notes that fall inside a clip, with times counted from its start."""
    out = []
    for s in stretches:
        text = notes.sheet(s["notes"], [t for t in s["beats"] if start <= t < end], start)
        if text:
            out.append(f"=== {notes.clock(max(0, s['start'] - start))} to {notes.clock(min(s['end'], end) - start)}\n{text}")
    return "\n\n".join(out)


def listen(audio: Path, stretches, length, ffmpeg, ask=None):
    """What was played, as a list of dicts with times from the start of the session."""
    ask = ask or ask_openai
    out = []
    parts = clips([(s["start"], s["end"]) for s in stretches], length)
    for n, (start, end) in enumerate(parts):
        with tempfile.TemporaryDirectory() as tmp:
            clip = Path(tmp) / "clip.mp3"
            subprocess.run([ffmpeg, "-v", "error", "-ss", str(start), "-t", str(end - start), "-i", str(audio),
                            "-ac", "1", "-b:a", "64k", str(clip)], check=True)
            mp3 = clip.read_bytes()
        prompt = PROMPT
        known = sorted({b["tune"] for b in out if b["tune"]})
        if known:
            prompt += "\n\nTunes played earlier in this session: " + ", ".join(known) + "."
        prompt += "\n\nThe notes:\n\n" + (written(stretches, start, end) or "(none found)")
        heard = ask(prompt, mp3)
        if heard is None:
            raise RuntimeError(f"{MODEL} gave no usable answer for clip {n + 1} of {len(parts)}")
        for b in heard.blocks:
            a, z = start + seconds(b.start), min(start + seconds(b.end), end)
            if z > a:
                passes = [dict(start=start + seconds(p.start), complete=p.complete) for p in b.passes]
                out.append({**b.model_dump(), "start": a, "end": z, "passes": passes})
    return sorted(out, key=lambda b: b["start"])
