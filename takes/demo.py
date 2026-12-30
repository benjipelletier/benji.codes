"""Makes a pretend practice session where we know exactly what was played.

Two traditional tunes on a rough synthetic piano: a false start, four heads that
speed up, a solo, a second tune, comping, and scales. `truth` says what happened when.
"""
import numpy as np

SR = 22050
NOTE = {"C": 0, "C#": 1, "D": 2, "Eb": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "Bb": 10, "B": 11}
QUALITY = {"": (0, 4, 7), "m": (0, 3, 7), "7": (0, 4, 7, 10)}

# Each bar is a list of (midi note or None for a rest, beats), and a list of (chord, beats).
SAINTS = {
    "name": "When the Saints Go Marching In",
    "melody": [
        [(67, 4)], [(None, 1), (60, 1), (64, 1), (65, 1)], [(67, 4)], [(None, 1), (60, 1), (64, 1), (65, 1)],
        [(67, 2), (64, 2)], [(60, 2), (64, 2)], [(62, 4)], [(None, 1), (64, 1), (64, 1), (62, 1)],
        [(60, 3), (60, 1)], [(64, 2), (67, 2)], [(67, 1), (65, 3)], [(None, 2), (64, 1), (65, 1)],
        [(67, 2), (64, 2)], [(60, 2), (62, 2)], [(60, 4)], [(None, 1), (60, 1), (64, 1), (65, 1)],
    ],
    "chords": [[(c, 4)] for c in "C C C C C C G7 G7 C C7 F F C G7 C C".split()],
}
# The melody here is only roughly right; the chords are the usual ones.
ST_JAMES = {
    "name": "St. James Infirmary",
    "melody": [
        [(69, 1), (72, 1), (76, 1.5), (76, 0.5)], [(74, 1), (72, 1), (69, 2)],
        [(69, 1), (72, 1), (77, 1), (76, 1)], [(76, 3), (64, 1)],
        [(69, 1), (72, 1), (76, 1.5), (76, 0.5)], [(74, 1), (72, 1), (69, 2)],
        [(69, 1), (69, 1), (68, 1), (71, 1)], [(69, 4)],
    ],
    "chords": [[("Am", 2), ("E7", 2)], [("Am", 4)], [("Am", 2), ("F", 2)], [("E7", 4)],
               [("Am", 2), ("E7", 2)], [("Am", 4)], [("F", 2), ("E7", 2)], [("Am", 4)]],
}


def chord_notes(symbol, rng):
    root = symbol.rstrip("m7")
    notes = [48 + (NOTE[root] + i) % 12 for i in QUALITY[symbol[len(root):]]]
    bass = 36 + NOTE[root]
    return [bass] + [n + 12 * int(rng.random() < 0.2) for n in notes]


class Piano:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.audio = np.zeros(SR * 60)
        self.now = 0.0
        self.truth = []

    def note(self, at, midi, dur, loud):
        at = max(0, at + self.rng.normal(0, 0.012))
        t = np.arange(int(SR * (dur + 0.25))) / SR
        f = 440 * 2 ** ((midi - 69) / 12)
        wave = sum(np.sin(2 * np.pi * f * k * t) * 0.6 ** (k - 1) * np.exp(-t * (1.2 + 0.7 * k)) for k in range(1, 7))
        wave *= np.minimum(1, t / 0.005) * np.minimum(1, (t[-1] - t) / 0.08) * loud * self.rng.uniform(0.7, 1.2)
        i = int(at * SR)
        if i + len(wave) > len(self.audio):
            self.audio = np.concatenate([self.audio, np.zeros(max(SR * 60, len(wave)))])
        self.audio[i:i + len(wave)] += wave

    def rest(self, seconds):
        self.now += seconds

    def chorus(self, tune, kind, bpm, bars=None):
        """One time through `tune`. kind: head, solo or comping. Fewer `bars` is a false start."""
        beat, start = 60 / bpm, self.now
        total = len(tune["chords"])
        for b in range(bars or total):
            at = self.now
            for symbol, beats in tune["chords"][b]:
                hits = [0] if kind != "comping" else [0, 1.5] if beats > 2 else [0]
                for h in hits:
                    for n in chord_notes(symbol, self.rng):
                        self.note(at + h * beat, n, beats * beat * 0.8 / len(hits), 0.10)
                if kind == "solo":
                    pcs = [(NOTE[symbol.rstrip("m7")] + i) % 12 for i in (0, 2, 3 if "m" in symbol else 4, 7, 9)]
                    t = 0.0
                    while t < beats:
                        step = self.rng.choice([0.5, 0.5, 1])
                        if self.rng.random() < 0.8:
                            self.note(at + t * beat, 60 + self.rng.choice(pcs) + 12 * self.rng.integers(0, 2), step * beat, 0.22)
                        t += step
                at += beats * beat
            if kind == "head":
                at = self.now
                for n, beats in tune["melody"][b]:
                    if n is not None:
                        if self.rng.random() < 0.12:  # a grace note, so no two heads are the same
                            self.note(at - 0.07, n - 1, 0.07, 0.15)
                        self.note(at, n, beats * beat * 0.95, 0.28)
                    at += beats * beat
            self.now += 4 * beat
        self.truth.append(dict(tune=tune["name"], type=kind, start=start, end=self.now, bpm=bpm,
                               complete=bars is None or bars == total))

    def scales(self, times, bpm):
        start = self.now
        up = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83]
        for _ in range(times):
            for n in up + [84] + up[:0:-1]:
                self.note(self.now, n, 30 / bpm, 0.25)
                self.now += 30 / bpm
        self.truth.append(dict(tune=None, type="exercise", start=start, end=self.now, bpm=bpm, complete=True))


def session(seed=1, noise=0.004):
    p = Piano(seed)
    p.rest(2)
    p.chorus(SAINTS, "head", 122, bars=7)
    p.rest(1.5)
    for bpm in (120, 126, 132, 138):
        p.chorus(SAINTS, "head", bpm)
    p.chorus(SAINTS, "solo", 136)
    p.rest(6)
    for bpm in (88, 92):
        p.chorus(ST_JAMES, "head", bpm)
    for bpm in (92, 94, 96):
        p.chorus(ST_JAMES, "comping", bpm)
    p.rest(5)
    p.scales(3, 110)
    p.rest(2)
    audio = p.audio[:int(p.now * SR)]
    # A small room and a hissy phone microphone.
    for delay, gain in ((0.031, 0.3), (0.053, 0.2), (0.089, 0.12)):
        d = int(delay * SR)
        audio[d:] += gain * audio[:-d].copy()
    audio = audio + p.rng.normal(0, noise, len(audio))
    return (audio / np.abs(audio).max() * 0.8).astype(np.float32), p.truth
