# Takes

Turns one long recording of a practice session into a timeline: which tunes, how many
times through, at what tempo. Tap any part to hear it.

This is the first version, a command-line tool. It shares nothing with the rest of this
repository and isn't part of the website.

## Run it

You need [uv](https://docs.astral.sh/uv/); it fetches everything else the first time.

```bash
cd takes
uv run takes.py --demo                    # a made-up session, to see what you get
uv run takes.py session.m4a --no-listen   # measure only: free, nothing leaves your computer
GEMINI_API_KEY=... uv run takes.py session.m4a
```

Any audio or video file works. The result goes in `session.takes/` beside the recording:
open `timeline.html` in a browser. `result.json` holds the same thing as data.

With a key, the recording is sent to Google (`gemini-4-helium`) in clips of up to 18
minutes. To use OpenAI instead, set `TAKES_MODEL=gpt-6.3-astra` and `OPENAI_API_KEY`.

## How it works

1. `measure.py`, no AI: finds silences, then parts that repeat, by comparing which notes
   are sounding across the whole session. Copies can be faster or slower than each other.
   Then it sets a tempo for each pass.
2. `listen.py`: the model hears the audio and says what each block is: the tune, head,
   solo, comping or exercise, the instrument, and short tags. It isn't told the counts.
3. `takes.py` joins the two. Where they disagree about how many times through, the block
   says "Check this one".

## What to expect

- **Listening has been tried on the made-up session only.** Gemini 4 Helium ran it three
  times: the blocks, types and "When the Saints" were right each time, but its counts and
  tempos varied, which is why those come from measuring. Gemini 3.6 Flash got the tune
  wrong. The OpenAI option has never been run.
- **Measuring has only been tried on generated piano**, which is far cleaner than a phone
  in a room. Of 24 made-up sessions, 21 had every time through counted right.
- A tune played once has nothing to count, so measuring alone shows it as "Played once,
  or not matched". A solo often shows up that way too.
- Without the model, a tempo can come out at half or double.
- The same tune in another key counts as a different part.
- Corrections can't be made on the page yet.

## Tests

```bash
uv run --with pytest --with librosa --with openai --with imageio-ffmpeg --with soundfile pytest
```
