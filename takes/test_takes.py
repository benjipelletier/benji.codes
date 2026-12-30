"""uv run --with pytest --with librosa --with google-genai --with openai --with imageio-ffmpeg --with soundfile pytest"""
import json
from types import SimpleNamespace

import pytest

import demo
import listen
import measure
import takes


@pytest.fixture(scope="module")
def session():
    y, truth = demo.session()
    regions, found = measure.measure(y)
    return y, truth, regions, found


def test_counts_every_time_through(session):
    _, truth, _, found = session
    # The solo is a loose copy of the form, so it may or may not match; it isn't checked.
    want = [t for t in truth if t["type"] not in ("solo", "exercise") and t["complete"]]
    solo = next(t for t in truth if t["type"] == "solo")
    got = [p for p in found if p.complete and p.end < 278 and not solo["start"] - 2 < p.start < solo["end"]]
    assert len(got) == len(want)
    for p, t in zip(got, want):
        assert abs(p.start - t["start"]) < 3 and abs(p.end - t["end"]) < 3
    assert len({p.part for p in got[:4]}) == 1 and got[0].part != got[4].part


def test_false_start_is_partial(session):
    *_, found = session
    assert not found[0].complete and found[0].start < 17 and all(p.complete for p in found[1:])


def test_speeding_up_shows(session):
    *_, found = session
    heads = [p.bpm for p in found if p.complete][:4]
    assert heads == sorted(heads)
    assert heads[3] / heads[0] == pytest.approx(138 / 120, abs=0.05)


def test_tempo_of_a_slow_tune(session):
    *_, found = session
    slow = [p.bpm for p in found if p.complete and 170 < p.start < 275]
    # Whether to count it at 88 or 176 can't be told from the sound; merge() settles it
    # with the model's tempo.
    if slow[0] > 130:
        slow = [b / 2 for b in slow]
    assert slow == pytest.approx([88, 92, 92, 94, 96], abs=2)


def test_nothing_repeats_in_tunes_played_once():
    p = demo.Piano(1)
    p.rest(1)
    p.chorus(demo.SAINTS, "head", 120)
    p.rest(1)
    assert [x for x in measure.measure((p.audio[:int(p.now * demo.SR)] / 2).astype("float32"))[1] if x.complete] == []


def test_silence_is_empty():
    import numpy as np
    regions, found = measure.measure(np.zeros(demo.SR * 5, "float32"))
    assert found == [] and takes.merge(regions, [], None) is not None


def test_long_sessions_are_cut_in_silences():
    regions = [(0, 600), (640, 1000), (1003, 2000), (2100, 3000)]
    parts = listen.clips(regions, 3000)
    assert parts[0] == (0, 620) and parts[-1][1] == 3000
    assert all(b - a <= listen.LONGEST for a, b in parts)
    assert all(a[1] == b[0] for a, b in zip(parts, parts[1:]))


def block(**kw):
    return dict(start=0, end=0, type="head", tune="Stella", maybe=[], sure=True, instrument="piano",
                times_through=None, bpm=None, tags=[]) | kw


def test_merge_flags_a_different_count_and_fixes_double_speed():
    passes = [dict(part=0, start=s, end=s + 30.0, complete=True, match=1, bpm=66.0) for s in (10.0, 40.0, 70.0)]
    blocks = takes.merge([(10, 100)], passes, [block(start=11, end=98, times_through=4, bpm=130)])
    assert (blocks[0]["start"], blocks[0]["end"]) == (10, 100)
    assert blocks[0]["check"] == ["heard 4 times through, measured 3"]
    assert [p["bpm"] for p in passes] == [132, 132, 132]


HEARD = listen.Heard(blocks=[listen.Block(**block(start="0:02", end="0:15"))])


def test_listen_reads_times(tmp_path):
    import imageio_ffmpeg
    import soundfile
    y, _ = demo.session()
    soundfile.write(tmp_path / "a.wav", y[:demo.SR * 20], demo.SR)
    out = listen.listen(tmp_path / "a.wav", [(2, 20)], 20, imageio_ffmpeg.get_ffmpeg_exe(), lambda prompt, mp3: HEARD)
    assert (out[0]["start"], out[0]["end"]) == (2, 15)


# The requests' shape, against stand-ins for the APIs. Not a test of the models.

def test_openai_request():
    sent = {}
    client = SimpleNamespace(responses=SimpleNamespace(
        parse=lambda **kw: sent.update(kw) or SimpleNamespace(output_parsed=HEARD)))
    assert listen.ask_openai("hello", b"mp3", client) == HEARD
    assert sent["input"][0]["content"][1]["audio_url"].startswith("data:audio/mpeg;base64,")
    json.dumps(sent["input"])


def test_gemini_request():
    import httpx2 as httpx
    from google import genai
    sent = {}

    def reply(request):
        sent.update(json.loads(request.content))
        part = {"text": HEARD.model_dump_json()}
        return httpx.Response(200, json={"candidates": [{"content": {"role": "model", "parts": [part]}}]})

    client = genai.Client(api_key="x", http_options=genai.types.HttpOptions(
        httpx_client=httpx.Client(transport=httpx.MockTransport(reply))))
    assert listen.ask_gemini("hello", b"mp3", client) == HEARD
    assert sent["contents"][0]["parts"][0]["inlineData"]["mime_type"] == "audio/mp3"
    assert sent["generationConfig"]["responseMimeType"] == "application/json"
