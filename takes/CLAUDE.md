# Takes — Claude Code Notes

Record or upload a practice session at `benji.codes/takes` and get a timeline: which tunes,
how many times through, tempo, and head, solo, comping or exercise. Tap a block to hear it.
The owner wants blocks on a **horizontal timeline**, not notes: one block for each time
through, colour for the kind of playing. Phone first.

Private: `TAKES_OWNER_EMAIL`, else `JAZZ_OWNER_EMAIL`. Everyone else sees only a sign-in page.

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
   in clips of up to 18 minutes. It needs both: from sound alone it can't name tunes.
5. **Joined** when read (`lib/timeline.ts`): tempos are measured, not the model's, and a time
   through that's the wrong length for the form is marked "Check this one".

`takes.py`, `notes.py` and `listen.py` are the command-line original. `sound.ts` finds the
same beats as `notes.py` and `prompt.ts` holds the same prompt; change both together. The notes come out the same too.

## Money

Only the listen route costs anything, about $1.40 an hour of sound. Keep it that way, and:

- Every route goes through `ownerOnly` (`lib/session.ts`): the verified owner, from this site.
- Time is booked in `takes_listens` before the call, under a lock, against
  `TAKES_DAILY_MINUTES` in any 24 hours. The length is measured from the mp3 on the server,
  never taken from the request.
- A clip that has been heard, or is being heard, is never sent again.
- No retries, and a cap on the length of the answer.

## Environment

- `TAKES_OPENAI_API_KEY`: used only on the server.
- A **private** Vercel Blob store connected to the project (it sets its own variables).
- `TAKES_DATABASE_URL`, else `JAZZ_DATABASE_URL`. Tables are made on first use (`app/api/takes/db.ts`).
- Optional: `TAKES_DAILY_MINUTES` (120), `TAKES_MODEL`, `TAKES_OWNER_EMAIL`.
- In `next dev` only, a `takes_dev_user` cookie holding an email signs you in as them.
