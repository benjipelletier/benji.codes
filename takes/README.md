# Takes

Turns one long recording of a practice session into a timeline: which tunes, how many
times through, at what tempo, and whether it was the head, a solo or comping. Tap any part
to hear it.

This is about the command-line version, in Python. The website's version, at
`benji.codes/takes`, does the same steps in the browser; see [CLAUDE.md](CLAUDE.md).

## Run it

You need [uv](https://docs.astral.sh/uv/), which fetches everything else the first time, and
an OpenAI API key with credit on it. A ChatGPT plan doesn't include API use.

```bash
cd takes
OPENAI_API_KEY=... uv run takes.py session.m4a
```

Any audio or video file works. The result goes in `session.takes/` beside the recording:
open `timeline.html` in a browser. `result.json` holds the same thing as data, and
`notes.txt` the notes it found.

The recording is sent to OpenAI (`gpt-6.3-astra`; set `TAKES_MODEL` for another) in clips of
up to 18 minutes. Expect very roughly $1.40 for an hour of recording.

## How it works

1. `notes.py` runs on your computer: it splits the recording at silences, follows the
   beat, and takes the notes out with Spotify's
   [Basic Pitch](https://github.com/spotify/basic-pitch) (Apache 2.0). They're written out a
   bar to a row.
2. `listen.py` sends the model the recording and those notes together. The recording tells it
   head from solo from talking; the notes tell it the chords, so the tune, key and form.
3. `takes.py` measures the tempo of each time through, and marks a block "Check this one" when
   a time through is the wrong length for the form.

Sending both matters. On a real 11-minute recording with a backing track, the model named
neither tune from the audio alone, and both from the notes, with or without the audio. It
was sure about head and solo only when it had the audio.

## What to expect

- **It has been tried on one real recording**, of two well-known standards over a backing
  track, which makes the chords clear. That was with an earlier prompt that asked the same
  things; this exact version hasn't been run against the model yet.
- Playing alone, originals and rarer tunes will be harder.
- Tempos are read between 90 and 180, then moved to half or double if the model counts it so.
- Corrections can't be made on the page yet.

## Tests

```bash
uv run --with pytest --with-requirements takes.py pytest
```

They don't call the model. `demo.py` makes the piano they listen to.
