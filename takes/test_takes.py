"""uv run --with pytest --with-requirements takes.py pytest"""
import json
from types import SimpleNamespace

import numpy as np
import pytest

import demo
import listen
import notes
import takes


@pytest.fixture(scope="module")
def head():
    """Two times through a 16-bar tune at 120, after a second of silence."""
    p = demo.Piano(3)
    p.rest(1)
    for _ in range(2):
        p.chorus(demo.SAINTS, "head", 120)
    p.rest(3)
    y = p.audio[:int(p.now * demo.SR)]
    return (y / np.abs(y).max() * 0.8).astype("float32"), p.truth


def test_rows_line_up_with_the_form(head):
    y, truth = head
    [s] = notes.read(y)
    assert s["start"] == pytest.approx(1, abs=0.3)
    assert takes.speed(s["beats"], s["start"], s["end"], 120) == pytest.approx(120, abs=1)
    first, second = truth
    count = sum(first["start"] - 0.1 <= t < second["start"] - 0.1 for t in s["beats"])
    assert abs(count - 64) <= 1


def test_the_right_notes_are_found(head):
    y, _ = head
    [s] = notes.read(y)
    # Saints in C: almost everything belongs to C major, plus the B flat and A flat it passes through.
    share = np.mean([n[2] % 12 in (0, 2, 4, 5, 7, 8, 9, 10, 11) for n in s["notes"]])
    assert len(s["notes"]) > 100 and share > 0.9


def test_a_change_of_tempo_is_followed():
    y = np.zeros(notes.SR * 80, "float32")
    t, clicks = 0.5, []
    while t < 79:
        clicks.append(t)
        i = int(t * notes.SR)
        y[i:i + 400] += np.hanning(400) * np.sin(np.arange(400) * 0.4)
        t += 60 / (100 if t < 40 else 150)
    found = notes.beats(y, 0, 80)
    assert takes.speed(found, 2, 28, None) == pytest.approx(100, abs=1.5)
    assert takes.speed(found, 52, 78, None) == pytest.approx(150, abs=1.5)


def test_silence_is_empty():
    assert notes.read(np.zeros(notes.SR * 5, "float32")) == []


def test_a_sheet_row():
    found = [(0.0, 2.0, 36), (0.5, 1.0, 64), (1.0, 2.0, 67)]
    assert notes.sheet(found, [0, 0.5, 1, 1.5, 2]) == "1 0:00.0 bass C2 . . . notes C G E top - | E4 | G4 | -"


def test_long_sessions_are_cut_in_silences():
    regions = [(0, 600), (640, 1000), (1003, 2000), (2100, 3000)]
    parts = listen.clips(regions, 3000)
    assert parts[0] == (0, 620) and parts[-1][1] == 3000
    assert all(b - a <= listen.LONGEST for a, b in parts)
    assert all(a[1] == b[0] for a, b in zip(parts, parts[1:]))


def block(**kw):
    return dict(start=0, end=0, type="head", tune="Stella", maybe=[], sure=True, instrument="piano", key="Bb",
                bpm=None, beats_in_bar=4, form=None, bars=None, chords=None, passes=[], tags=[]) | kw


def stretch(start, end, bpm):
    return dict(start=start, end=end, notes=[], beats=list(np.arange(start, end, 60 / bpm)))


def test_join_measures_each_pass():
    passes = [dict(start=t, complete=t < 70) for t in (11.0, 40.0, 70.0)]
    blocks, got = takes.join([stretch(10, 80, 64)], [block(start=11, end=79, bpm=128, bars=16, passes=passes)])
    assert (blocks[0]["start"], blocks[0]["end"]) == (10, 80)
    assert (blocks[0]["counted"], blocks[0]["partial"], blocks[0]["check"]) == (2, 1, [])
    assert [p["bpm"] for p in got] == pytest.approx([128] * 3, abs=0.2)
    assert [p["end"] for p in got] == [40, 70, 80]


def test_join_flags_half_a_form_counted_as_one():
    passes = [dict(start=t, complete=True) for t in (10.0, 40.0)]
    blocks, _ = takes.join([stretch(10, 70, 128)], [block(start=10, end=70, bpm=128, bars=32, passes=passes)])
    assert blocks[0]["check"] == ["2 of the 2 times through are the wrong length for 32 bars"]


HEARD = listen.Heard(blocks=[listen.Block(**block(start="0:02", end="0:15", passes=[dict(start="0:03", complete=True)]))])


def test_later_clips_get_their_own_times(tmp_path, monkeypatch):
    import imageio_ffmpeg
    import soundfile
    monkeypatch.setattr(listen, "LONGEST", 20)
    soundfile.write(tmp_path / "a.wav", np.random.default_rng(0).normal(0, 0.1, notes.SR * 30), notes.SR)
    asked = []
    out = listen.listen(tmp_path / "a.wav", [stretch(1, 14, 120), stretch(16, 30, 120)], 30, imageio_ffmpeg.get_ffmpeg_exe(),
                        lambda prompt, mp3: asked.append(prompt) or HEARD)
    assert [(b["start"], b["passes"][0]["start"]) for b in out] == [(2, 3), (17, 18)]
    assert "Stella" not in asked[0] and "Stella" in asked[1]
    assert "=== 0:01.0 to 0:15.0" in asked[1]


def test_openai_request():
    """The request's shape, against a stand-in for the API. Not a test of the model."""
    sent = {}
    client = SimpleNamespace(responses=SimpleNamespace(
        parse=lambda **kw: sent.update(kw) or SimpleNamespace(output_parsed=HEARD)))
    assert listen.ask_openai("hello", b"mp3", client) == HEARD
    assert sent["input"][0]["content"][1]["audio_url"].startswith("data:audio/mpeg;base64,")
    json.dumps(sent["input"])
