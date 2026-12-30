"""Turns the sound into notes, as text a model can read. No AI service: it runs here.

Models that take audio hear what kind of playing it is, but not reliably which notes, so
they can't name a tune from its chords. Given these notes as well, they can.
"""
import contextlib
import io
import logging
import warnings

import librosa
import numpy as np

SR = 22050
HOP = 128            # fine enough that a bar line doesn't drift over a chorus
MIN_GAP = 2.5        # a silence this long separates two stretches of playing
SHORTEST = 8.0       # seconds; there's no harmony to read in less
WINDOW = 24.0        # seconds of sound behind each tempo reading
NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"]


def playing(y, gap=MIN_GAP):
    """Stretches of sound, as (start, end) seconds, split by silences of `gap` or more."""
    hop = 512
    rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=hop)[0]
    db = librosa.amplitude_to_db(rms, ref=np.max)
    floor, loud = np.percentile(db, 3), np.percentile(db, 90)
    if loud - floor < 10:  # no quiet anywhere: one long stretch, or nothing at all
        return [(0.0, len(y) / SR)] if np.max(np.abs(y), initial=0) > 1e-4 else []
    out = []
    for t in np.flatnonzero(db > floor + 0.3 * (loud - floor)) * hop / SR:
        if out and t - out[-1][1] < gap:
            out[-1][1] = t
        else:
            out.append([t, t])
    return [(float(a), float(b + hop / SR)) for a, b in out if b - a > 1.0]


def _pulse(env, tries):
    """How strongly the sound pulses at each of these tempos."""
    at = np.arange(len(env)) * HOP / SR
    return np.abs(np.exp(-2j * np.pi * np.outer(tries / 60, at)) @ (env - env.mean()))


def _speeds(env, marks, size):
    """The tempo around each mark. One odd passage doesn't count as a change; staying at a
    new speed does."""
    tries = np.arange(90, 180, 0.5)  # one octave, so half and double can't compete
    usual = np.exp(-0.5 * np.log2(tries / 125) ** 2)
    score = np.stack([_pulse(env[m:m + size], tries) * usual for m in marks])
    score /= score.max(1, keepdims=True) + 1e-9
    jump = np.abs(np.log(tries[:, None] / tries[None]))
    cost = np.minimum(jump * 10, 1.5)
    best, back = score[0], []
    for row in score[1:]:
        reach = best[None] - cost
        back.append(reach.argmax(1))
        best = reach.max(1) + row
    path = [int(best.argmax())]
    for step in reversed(back):
        path.append(int(step[path[-1]]))
    return [float(tries[i]) for i in reversed(path)]


def beats(y, start, end):
    """Times of the beats between two moments. Follows a change of tempo."""
    env = librosa.onset.onset_strength(y=y[int(start * SR):int(end * SR)], sr=SR, hop_length=HOP)
    size, step = int(WINDOW * SR / HOP), int(WINDOW * SR / HOP / 2)
    marks = list(range(0, max(1, len(env) - size + 1), step))
    runs = []
    for m, s in zip(marks, _speeds(env, marks, size)):
        if runs and abs(s / runs[-1][1][-1] - 1) < 0.05:
            runs[-1][1].append(s)
        else:
            runs.append((m, [s]))
    out = []
    for i, (m, run) in enumerate(runs):
        a = 0 if i == 0 else m + step // 2
        z = runs[i + 1][0] + step // 2 if i + 1 < len(runs) else len(env)
        bpm = float(np.median(run))
        if max(run) - min(run) <= 2:  # steady, so all of it together gives a finer reading
            near = np.arange(bpm - 2, bpm + 2, 0.05)
            bpm = float(near[_pulse(env[a:z], near).argmax()])
        found = librosa.beat.beat_track(onset_envelope=env[a:z], sr=SR, hop_length=HOP, bpm=bpm,
                                        tightness=1000, trim=False, units="time")[1]
        out += [float(start + a * HOP / SR + t) for t in found]
    return out


def transcribe(y, start, end):
    """Notes between two moments, as (start, end, MIDI number), by Spotify's Basic Pitch."""
    import os
    import tempfile
    from pathlib import Path

    import soundfile
    logging.disable(logging.WARNING)  # it lists every runtime it can't find
    warnings.filterwarnings("ignore")
    import basic_pitch
    from basic_pitch.inference import Model, predict
    model = Model(Path(basic_pitch.__file__).parent / "saved_models/icassp_2022/nmp.onnx")
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "part.wav")
        soundfile.write(path, y[int(start * SR):int(end * SR)], SR)
        with contextlib.redirect_stdout(io.StringIO()):  # it prints as it goes
            found = predict(path, model, onset_threshold=0.5, frame_threshold=0.3, minimum_note_length=70)[2]
    logging.disable(logging.NOTSET)
    return sorted((start + float(n[0]), start + float(n[1]), int(n[2])) for n in found)


def name(p):
    return NAMES[p % 12] + str(p // 12 - 1)


def clock(t):
    return f"{int(t) // 60}:{t % 60:04.1f}"


def sheet(found, pulse, offset=0.0):
    """One row for every four beats: time, bass, the notes that ring longest, and the top line."""
    rows = []
    for i in range(0, len(pulse) - 4, 4):
        edge = [t - 0.06 for t in pulse[i:i + 5]]
        bar = [n for n in found if edge[0] <= n[0] < edge[4]]
        bass, top = [], []
        for a, b in zip(edge, edge[1:]):
            beat = [n for n in bar if a <= n[0] < b]
            low = [n[2] for n in beat if n[2] < 53]
            bass.append(name(min(low)) if low else ".")
            high = {}
            for n in beat:
                if n[2] >= 57:
                    slot = round(n[0] / 0.07)
                    high[slot] = max(high.get(slot, 0), n[2])
            top.append(" ".join(name(p) for _, p in sorted(high.items())) or "-")
        ring = np.zeros(12)
        for n in bar:
            ring[n[2] % 12] += min(n[1], edge[4]) - n[0]
        most = " ".join(NAMES[p] for p in np.argsort(-ring, kind="stable")[:5] if ring[p] > 0) or "-"
        rows.append(f"{i // 4 + 1} {clock(max(0, pulse[i] - offset))} bass {' '.join(bass)} notes {most} top {' | '.join(top)}")
    return "\n".join(rows)


def read(y):
    """Every stretch of playing, with its beats and notes."""
    out = []
    for a, b in playing(y):
        long = b - a >= SHORTEST
        out.append(dict(start=a, end=b, beats=beats(y, a, b) if long else [], notes=transcribe(y, a, b) if long else []))
    return out
