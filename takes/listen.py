"""Asks an audio model what is being played: which tune, head or solo, on what instrument.

It isn't told what measure.py counted, so where the two agree means something.
"""
import base64
import os
import subprocess
import tempfile
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

MODEL = os.environ.get("TAKES_MODEL", "gemini-4-helium")  # or gpt-6.3-astra
KEY = "GEMINI_API_KEY" if MODEL.startswith("gemini") else "OPENAI_API_KEY"
LONGEST = 18 * 60  # OpenAI takes up to 20 minutes of audio at once; Gemini takes more

TYPES = ("head", "solo", "comping", "exercise", "talking", "other")

PROMPT = """This is part of a musician's practice session, recorded on a phone. Divide it into \
blocks, in order, so they can find their way back to things.

Block types:
- head: playing the tune's melody, embellished or not
- solo: improvising over the tune's changes
- comping: playing the chords, with no melody
- exercise: scales, patterns, technique
- talking: speech, or noise that isn't playing
- other: playing that fits none of these; say what it is in the tags

Rules:
- Start a new block when the tune or the type changes. Playing the same thing several times \
in a row is ONE block; say how many times in times_through, counting only complete times \
through the form. Mention false starts in the tags.
- tune is the title if you recognise it from the melody or the changes. If you don't, use \
null and put any guesses in maybe. A wrong title is worse than null.
- If a tune's head tells you what it is, use that title for its solos and comping too.
- bpm is the tempo you'd count it in at.
- tags are up to four short labels useful to someone looking back at their practice, such as \
"working on the bridge", "speeding up", "walking bass". No praise and no criticism.
- Skip silence. Times are from the start of this clip, as minutes:seconds."""


class Block(BaseModel):
    start: str = Field(description="minutes:seconds, such as 3:07")
    end: str
    type: Literal["head", "solo", "comping", "exercise", "talking", "other"]
    tune: str | None
    maybe: list[str]
    sure: bool = Field(description="false if the type or the tune is a guess")
    instrument: str | None
    times_through: int | None
    bpm: int | None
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


def ask_gemini(prompt, mp3, client=None):
    """Through Google's OpenAI-compatible endpoint, which takes the key as a bearer token."""
    from openai import OpenAI
    client = client or OpenAI(api_key=os.environ[KEY], base_url="https://generativelanguage.googleapis.com/v1beta/openai/")
    response = client.chat.completions.parse(
        model=MODEL,
        messages=[{"role": "user", "content": [
            {"type": "input_audio", "input_audio": {"data": base64.b64encode(mp3).decode(), "format": "mp3"}},
            {"type": "text", "text": prompt},
        ]}],
        response_format=Heard,
    )
    return response.choices[0].message.parsed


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


def listen(audio: Path, regions, length, ffmpeg, ask=None):
    """What the model heard, as a list of dicts with times from the start of the session."""
    ask = ask or (ask_gemini if MODEL.startswith("gemini") else ask_openai)
    out = []
    parts = clips(regions, length)
    for n, (start, end) in enumerate(parts):
        with tempfile.TemporaryDirectory() as tmp:
            clip = Path(tmp) / "clip.mp3"
            subprocess.run([ffmpeg, "-v", "error", "-ss", str(start), "-t", str(end - start), "-i", str(audio),
                            "-ac", "1", "-b:a", "64k", str(clip)], check=True)
            mp3 = clip.read_bytes()
        prompt = PROMPT
        known = sorted({b["tune"] for b in out if b["tune"]})
        if known:
            prompt += "\n\nTunes heard earlier in this session: " + ", ".join(known) + "."
        heard = ask(prompt, mp3)
        if heard is None:
            raise RuntimeError(f"{MODEL} gave no usable answer for clip {n + 1} of {len(parts)}")
        for b in heard.blocks:
            a, z = start + seconds(b.start), min(start + seconds(b.end), end)
            if z > a:
                out.append({**b.model_dump(), "start": a, "end": z})
    return sorted(out, key=lambda b: b["start"])
