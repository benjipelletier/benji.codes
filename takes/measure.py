"""Works out when things happen: playing and silence, repeated passes, and tempo. No AI.

Repeats are found the way "audio thumbnailing" does it (Müller et al.): describe the
sound by which of the 12 notes are ringing, compare the session with itself, and look
for the stretch that best explains the rest of the session as copies of it. Copies may
run at half to double the speed, so a head that speeds up is still the same head.
"""
from dataclasses import dataclass

import librosa
import numpy as np
from numba import njit, prange

SR = 22050
HOP = 512
FPS = 2.0            # how finely repeats are compared, in frames a second
MIN_PASS = 9.0       # seconds; anything shorter is a lick, not a pass
MAX_PASS = 150.0
MIN_GAP = 2.5        # a silence this long separates two stretches of playing
MIN_MATCH = 0.40     # how well a copy must match, 0 to 1
ANCHOR = 0.25        # how much starting after a pause counts for a part
ALIKE = 0.07         # a part that matches itself, shifted, within this of its copies is really several
STRETCH = 0.25       # what each half second of speeding up or slowing down costs a copy
MIN_PARTIAL = 0.25   # a false start covers at least this much of the part


@dataclass
class Pass:
    part: int        # which repeated part this is a copy of
    start: float
    end: float
    complete: bool
    match: float
    bpm: float | None = None


def playing(y, gap=MIN_GAP):
    """Stretches of sound, as (start, end) seconds, split by silences of `gap` or more."""
    rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=HOP)[0]
    db = librosa.amplitude_to_db(rms, ref=np.max)
    floor, loud = np.percentile(db, 3), np.percentile(db, 90)
    if loud - floor < 10:  # no quiet anywhere: one long stretch
        return [(0.0, len(y) / SR)]
    on = db > floor + 0.3 * (loud - floor)
    times = np.flatnonzero(on) * HOP / SR
    out = []
    for t in times:
        if out and t - out[-1][1] < gap:
            out[-1][1] = t
        else:
            out.append([t, t])
    return [(a, b + HOP / SR) for a, b in out if b - a > 1.0]


def similarity(y, regions):
    """How alike every half second is to every other: 0 to 1 for a match, negative for not."""
    chroma = librosa.feature.chroma_cqt(y=y, sr=SR, hop_length=HOP, bins_per_octave=36)
    n = int(len(y) / SR * FPS)
    frame = np.minimum((np.arange(chroma.shape[1]) * HOP / SR * FPS).astype(int), n - 1)
    x = np.stack([np.bincount(frame, weights=c, minlength=n) for c in chroma])
    kernel = np.hanning(5)[1:-1]
    x = np.stack([np.convolve(row, kernel, "same") for row in x])
    x = np.sqrt(x / (x.sum(0) + 1e-9))
    t = (np.arange(n) + 0.5) / FPS
    on = np.zeros(n, bool)
    for a, b in regions:
        on |= (t >= a) & (t <= b)
    x = x - x[:, on].mean(1, keepdims=True)  # what every tune shares says nothing
    x /= np.linalg.norm(x, axis=0) + 1e-9
    s = (x.T @ x).astype(np.float32)
    s = np.where(s > 0.35, (s - 0.35) / 0.65, (s - 0.35) * 1.5).astype(np.float32)
    s[~on] = s[:, ~on] = -1
    return s, on


@njit(cache=True)
def _copies(s, a, m, free, back):
    """Best way to lay copies of s[:, a:a+m] end to end, gaps allowed. Returns the score;
    with `back`, also each copy's (start, end, score)."""
    n = s.shape[0]
    d = np.full((n + 1, m), -1e9)
    began = np.zeros((n + 1, m), np.int64)
    idle = np.zeros(n + 2)
    from_ = np.full(n + 2, -1, np.int64)
    for i in range(1, n + 1):
        idle[i] = idle[i - 1]
        if i > 1 and d[i - 1, m - 1] > idle[i]:
            idle[i] = d[i - 1, m - 1]
            from_[i] = began[i - 1, m - 1]
        if not free[i - 1]:
            continue
        d[i, 0] = idle[i] + s[i - 1, a]
        began[i, 0] = i - 1
        for j in range(1, m):
            v, b = d[i - 1, j - 1], began[i - 1, j - 1]
            if j > 1 and d[i - 1, j - 2] - STRETCH > v:
                v, b = d[i - 1, j - 2] - STRETCH, began[i - 1, j - 2]
            if i > 1 and d[i - 2, j - 1] - STRETCH > v:
                v, b = d[i - 2, j - 1] - STRETCH, began[i - 2, j - 1]
            if v > -1e8:
                d[i, j] = v + s[i - 1, a + j]
                began[i, j] = b
    last = idle[n]
    end = n + 1
    if d[n, m - 1] > last:
        last = d[n, m - 1]
        from_[n + 1] = began[n, m - 1]
    else:
        end = n
    found = []
    if back:
        i = end
        while i > 0:
            if from_[i] >= 0:
                b = from_[i]
                found.append((b, i - 1, (d[i - 1, m - 1] - idle[b + 1]) / m))
                i = b + 1
                if from_[i] >= 0:
                    continue
            i -= 1
    return last, found


@njit(parallel=True, cache=True)
def _search(s, starts, lengths, free, onset):
    """How good a choice each stretch is as the part: do copies of it match, and cover a lot?"""
    n_free = free.sum()
    fit = np.zeros(len(starts))
    for k in prange(len(starts)):
        a, m = starts[k], lengths[k]
        if a + m > len(free) or not free[a:a + m].all():
            continue
        total, found = _copies(s, a, m, free, True)
        cover, anchored = 0, 0
        for f in found:
            cover += f[1] - f[0]
            anchored += onset[f[0]]
        if len(found) < 2 or total <= m or cover <= m:
            continue
        match = (total - m) / (cover - m)           # leave out the copy matching itself
        # Matching well counts most. A loop can be cut anywhere, so prefer the cut where
        # playing started up after a pause.
        fit[k] = match ** 2 * (cover - m) / n_free * (1 + ANCHOR * min(anchored, 2))
    return fit


@njit(cache=True)
def _prefix(s, a, m, lo, hi):
    """Best match in frames lo..hi for the beginning of the part: a false start."""
    best = (0.0, lo, lo, 0)
    d = np.full((hi - lo + 1, m), -1e9)
    began = np.zeros((hi - lo + 1, m), np.int64)
    for i in range(1, hi - lo + 1):
        for j in range(m):
            if j == 0:
                v, b = 0.0, i - 1
            else:
                v, b = d[i - 1, j - 1], began[i - 1, j - 1]
                if j > 1 and d[i - 1, j - 2] - STRETCH > v:
                    v, b = d[i - 1, j - 2] - STRETCH, began[i - 1, j - 2]
                if i > 1 and d[i - 2, j - 1] - STRETCH > v:
                    v, b = d[i - 2, j - 1] - STRETCH, began[i - 2, j - 1]
            if v > -1e8:
                d[i, j] = v + s[lo + i - 1, a + j]
                began[i, j] = b
                if d[i, j] > best[0]:
                    best = (d[i, j], lo + b, lo + i, j + 1)
    return best


def passes(s, on, onset):
    """Every repeated part in the session, and each time it was played."""
    free = on.copy()
    n = len(free)
    lengths = np.unique(np.geomspace(MIN_PASS * FPS, MAX_PASS * FPS, 28).astype(int))
    out = []
    for part in range(20):
        if free.sum() < 2 * lengths[0]:
            break
        # The best part of each length, then the choice between lengths.
        grid = [(a, m) for m in lengths for a in range(0, n - m, max(2, int(FPS)))]
        if not grid:
            break
        fit = _search(s, *map(np.array, zip(*grid)), free, onset)
        best = {}
        for k, (_, m) in enumerate(grid):
            if fit[k] > 0 and (m not in best or fit[k] > fit[best[m]]):
                best[m] = k
        options = [_closer(s, grid[k], free, onset, lengths[0]) for k in best.values()]
        options = [o for o in options if o.cover > 0 and not _loops(s, o)]
        if not options:
            break
        top = max(options, key=lambda o: o.match ** 2 * o.cover)
        # Which level is "once through"? Two choruses back to back also repeat, and so do
        # the two halves of an AA' tune. Once through is the longest part that explains the
        # session about as well as any without starting over inside itself.
        good = [o for o in options if o.match >= top.match - 0.1 and o.cover >= 0.8 * top.cover]
        longest = max(o.length for o in good)
        chosen = max((o for o in good if o.length >= 0.8 * longest), key=lambda o: o.fit)
        a, m = chosen.start, chosen.length
        _, found = _copies(s, a, m, free, True)
        found = [f for f in found if f[2] >= MIN_MATCH]
        if len(found) < 2:
            break
        for i, j, match in found:
            out.append(Pass(part, i / FPS, j / FPS, True, float(match)))
            free[i:j] = False
        for lo, hi in _runs(free):
            score, i, j, reached = _prefix(s, a, m, lo, hi)
            if reached >= max(MIN_PARTIAL * m, 5 * FPS) and score / reached >= MIN_MATCH:
                out.append(Pass(part, i / FPS, j / FPS, False, float(score / reached)))
                free[i:j] = False
    out.sort(key=lambda p: p.start)
    names = {}
    for p in out:
        p.part = names.setdefault(p.part, len(names))
    return out


@dataclass
class Option:
    start: int       # in frames, as is length
    length: int
    match: float     # how well its copies match it
    cover: int       # frames explained by it and its copies
    fit: float       # the search's overall score


def _closer(s, around, free, onset, shortest):
    """The best part within a few frames of one that did well."""
    a, m = around
    near = [(x, z) for x in range(max(0, a - 3), a + 4) for z in range(max(shortest, m - 6), m + 7)]
    fit = _search(s, *map(np.array, zip(*near)), free, onset)
    k = int(fit.argmax())
    _, found = _copies(s, *near[k], free, True)
    found = [f for f in found if f[2] >= MIN_MATCH]
    others = sorted(f[2] for f in found)[:-1]  # the best match is the part itself
    if not others:
        return Option(*near[k], 0.0, 0, 0.0)
    return Option(*near[k], float(np.median(others)), sum(j - i for i, j, _ in found), float(fit[k]))


def _loops(s, o):
    """Does this part start over partway through? Then it's more than one time through.
    The overlap has to be over 30% of it: an AABA tune ends with its own first quarter."""
    a, m = o.start, o.length
    for lag in range(m // 5, int(m * 0.7) + 1):
        rest = m - lag
        for speed in (0.88, 1.0, 1.14):
            size = min(int(rest * speed), m)
            if size < 6:
                continue
            _, found = _copies(s[a + lag:a + m, a:a + size], 0, size, np.ones(rest, np.bool_), True)
            if found and found[0][1] - found[0][0] > 0.8 * rest and found[0][2] >= o.match - ALIKE:
                return True
    return False


def _runs(mask):
    edges = np.flatnonzero(np.diff(np.concatenate([[0], mask.astype(int), [0]])))
    return [(a, b) for a, b in zip(edges[::2], edges[1::2])]


def tempos(y, found):
    """Gives each pass a tempo. The beat tracker sets it once per part, and how long each
    pass took says roughly how much faster or slower it was; the pass's own pulse near
    there settles it."""
    onset = librosa.onset.onset_strength(y=y, sr=SR, hop_length=HOP)
    for part in {p.part for p in found}:
        whole = [p for p in found if p.part == part and p.complete]
        envs = [onset[int(p.start * SR / HOP):int(p.end * SR / HOP)] for p in whole]
        guesses = [float(np.atleast_1d(librosa.feature.tempo(onset_envelope=e, sr=SR, hop_length=HOP))[0])
                   * (p.end - p.start) for p, e in zip(whole, envs)]  # beats in a pass, times 60
        beats = float(np.median(guesses))
        # The tracker can lock on to threes, so see which level the sound really repeats at.
        level = max((1, 2 / 3, 3 / 4, 4 / 3, 3 / 2), key=lambda k: np.median(
            [_pulse(e, k * beats / (p.end - p.start))[1] for p, e in zip(whole, envs)]))
        for p, env in zip(whole, envs):
            p.bpm = round(_pulse(env, level * beats / (p.end - p.start))[0], 1)


def _pulse(env, bpm):
    """The tempo within 8% of `bpm` that this stretch best repeats at, one beat and four
    beats later, and how strongly it does."""
    env = env - env.mean()
    size = 2 * len(env)
    echo = np.fft.irfft(np.abs(np.fft.rfft(env, size)) ** 2)[:len(env)]
    tries = bpm * np.linspace(0.92, 1.08, 65)
    beat = 60 / tries * SR / HOP
    if 4 * beat.max() >= len(echo) - 1:
        return bpm, 0.0
    at = np.arange(len(echo))
    strength = (np.interp(beat, at, echo) + np.interp(4 * beat, at, echo)) / (echo[0] + 1e-9)
    k = int(strength.argmax())
    return float(tries[k]), float(strength[k])


def measure(y):
    regions = playing(y)
    if not regions:
        return [], []
    s, on = similarity(y, regions)
    onset = np.zeros(len(on), np.int64)
    for a, _ in playing(y, 0.8):
        i = int(a * FPS)
        onset[max(0, i - 1):i + 2] = 1
    found = passes(s, on, onset)
    tempos(y, found)
    return regions, found
