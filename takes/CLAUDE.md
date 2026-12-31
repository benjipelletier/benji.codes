# Takes — Claude Code Notes

The owner opens Takes to see their progress and what to practise next, so the home page leads
with that (`lib/progress.ts`), then tunes, then sessions; a tune's page joins its sessions up.
They found denser layouts complicated: one job for each screen, and detail only when tapped.

Record or upload a practice session at `benji.codes/takes` and get a timeline: which tunes,
how many times through, tempo, and head, solo, comping or exercise. Tap a block to hear it.
One block for each time through on a **horizontal timeline**, colour for the kind of playing.
The owner chose the dark look and the record: `components/useRecord.ts` draws it, both as the
player (`Player.tsx`: tap it or turn it to move) and while a session is worked out. Phone first.

Anyone can look at the sessions and play them. Only the owner (`TAKES_OWNER_EMAIL`, else
`JAZZ_OWNER_EMAIL`) can record, upload, rename, delete, download originals or spend money.

## How a recording is worked out

Each step is saved when it's done, so an interrupted one carries on (`lib/process.ts`).

1. **Kept on the device** (`lib/device.ts`, IndexedDB), written every 4 s while recording and
   dropped only once the site has the file.
2. **Saved** as it was made, straight from the browser to the private Blob store
   (`/api/takes/upload` signs it; a route can only take 4.5 MB).
3. **Read in the browser** (`lib/sound.worker.ts`): silences and beats (`lib/sound.ts`), notes
   by Basic Pitch (`lib/notes.ts`), and a 64 kbps mp3 for playing back and for the model.
   Basic Pitch runs on WebAssembly; the files in `public/takes/wasm/` are copied from
   `@tensorflow/tfjs-backend-wasm` and must match its version.
4. **Listened to** (`sessions/[id]/listen`): `gpt-6.3-astra` gets the mp3 and the notes as text,
   in clips of up to 18 minutes. The notes come with a count of what lands on each beat and off-beat. It needs both: from sound alone it can't name tunes.
5. **Joined** when read (`lib/timeline.ts`): tempos are measured, not the model's, and a time
   through that's the wrong length for the form is marked "Check this one".

While that runs, `components/Analysis.tsx` draws the recording as a record, from its real notes
(`lib/live.ts`), and names whatever is doing the work. Keep what it says true: the model gives
no progress, so the page doesn't pretend to know any.

## Versions

`lib/versions.ts` numbers every way of working recordings out: the model, the prompt and the
code together. **Anything that could change an answer needs a new entry there**, and a higher
`reading` too if the notes or beats would come out differently. Each answer in `takes_listens`
keeps its version. A session shows the newest version that heard all of it, older ones can still
be looked at, and the owner can do it again with the newest, at the price shown.

- **"Takes, bookmark"**, said aloud, leaves a bookmark with whatever words follow. While
  recording on the site it's heard straight away, on the device (`lib/ear.ts`, `public/takes/ear/`,
  rebuilt by `scripts/build-ear.py`), and kept with the recording; the model later adds the words,
  and finds any that were missed or are in an upload. The phrase is in `CALL` (`lib/prompt.ts`) and,
  as sounds, in `public/takes/ear/worker.js`: change both.
- How well something was played isn't judged yet. The original recordings are kept, so it can
  be worked out for old sessions too.

`takes.py`, `notes.py` and `listen.py` are the command-line original, left as version 1. `sound.ts`
finds the same beats and notes as `notes.py`.

## Money

Only the listen route costs anything, about $1.40 an hour of sound. Keep it that way, and:

- Every route that changes or costs anything goes through `ownerOnly` (`lib/session.ts`): the
  verified owner, from this site. Only the three that read go through `anyone`.
- Time is booked in `takes_listens` before the call, under a lock, against
  `TAKES_DAILY_MINUTES` in any 24 hours and `TAKES_MONTHLY_MINUTES` in any 31 days (about $5). The length is measured from the mp3 on the server,
  never taken from the request.
- A clip that has been heard, or is being heard, is never sent again to the same version.
- **Testing costs money too.** Never call a paid model, from the site or `listen.py`, without
  first telling the owner the price and getting a yes for that run. Test with stand-ins.
- No retries, and a cap on the length of the answer.

## Staying inside Blob's free plan

Going over any of Vercel's free limits (1 GB kept; 10 GB sent, 10,000 simple and 2,000
advanced operations a month) shuts the store for 30 days. `app/api/takes/blob.ts` counts
every use before it happens and stops at 90%. So: no call to `@vercel/blob` without `book` or
`reserve` first. The limits belong to the whole Vercel account, and it can't see use by
anything else there. Visitors
share half the allowance, so they can't lock the owner out. Players get 4 MB at a time, so skipping about doesn't use up downloads.

## Environment

- `TAKES_OPENAI_API_KEY`: used only on the server.
- A **private** Vercel Blob store connected to the project (it sets its own variables).
- `TAKES_DATABASE_URL`, else `JAZZ_DATABASE_URL`. Tables are made on first use (`app/api/takes/db.ts`).
- `TAKES_BLOB_LIMITS=off` lifts the limits above, for a paid Vercel plan.
- Optional: `TAKES_DAILY_MINUTES` (120), `TAKES_MONTHLY_MINUTES` (210), `TAKES_OWNER_EMAIL`.
- In `next dev` only, a `takes_dev_user` cookie holding an email signs you in as them.
