# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repo structure

Single Next.js 15 monorepo. Each sub-project is a route at `benji.codes/<project_name>`, controlled by `projects.config.ts`.

```
benji.codes/
├── app/                    # Next.js App Router (pages + API routes)
│   ├── layout.tsx          # Root layout
│   ├── page.tsx            # Landing page (reads projects.config.ts)
│   ├── LandingClient.tsx   # Landing page client component
│   ├── globals.css         # Landing page styles
│   ├── riddleyu/           # /riddleyu route
│   ├── gecijielong/        # /gecijielong route
│   ├── jazz/               # /jazz route
│   ├── longku/             # /longku route
│   ├── chongfuxi/          # /chongfuxi route
│   ├── ifakepro/           # /ifakepro route
│   ├── voiceshed/           # /voiceshed route
│   ├── takes/              # /takes route
│   └── api/                # API routes namespaced per project
│       ├── riddleyu/
│       ├── gecijielong/
│       ├── longku/
│       ├── chongfuxi/
│       ├── ifakepro/
│       ├── voiceshed/
│       └── takes/
├── projects.config.ts      # Enable/disable projects, metadata
├── riddleyu/               # Source code (components, lib, styles)
├── gecijielong/            # Source code
├── jazz/                   # Source code
├── longku/                 # Source code
├── chongfuxi/              # Source code
├── ifakepro/               # Source code
├── voiceshed/               # Source code
└── takes/                  # Source code, and a command-line version in Python
```

## Running locally

```bash
npm install
npm run dev   # localhost:3000
```

## Enabling/disabling projects

Set `enabled: true/false` in `projects.config.ts`. Disabled projects don't appear
on the landing page. All eight current projects are enabled.

## Key conventions

- API routes namespaced: `/api/<project>/<endpoint>`
- Env vars namespaced: `<PROJECT>_DATABASE_URL` (e.g., `GECIJIELONG_DATABASE_URL`)
- Vite projects use `dynamic(() => import(...), { ssr: false })` page wrappers
- Lazy DB initialization pattern with `getDb()` to avoid build-time env var evaluation
- Path aliases: `@riddleyu/*`, `@gecijielong/*`, `@jazz/*`, `@longku/*`, `@chongfuxi/*`, `@ifakepro/*`, `@voiceshed/*`, `@takes/*` defined in tsconfig paths

## Third-party data

- **longku** embeds data derived from [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict)
  (headwords, readings and English definitions), licensed
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Anything
  redistributing `longku/data/cedict*.txt` or the glosses folded into
  `chengyu.json` inherits that licence. Regenerate with
  `longku/scripts/build-cedict.py`.
- **longku** frequencies come from [wordfreq](https://github.com/rspeer/wordfreq)
  (MIT), via `longku/scripts/build-frequency.py`.
- **chongfuxi**'s Topics weight and tier words by [wordfreq](https://github.com/rspeer/wordfreq)
  (MIT) frequencies, kept as `chongfuxi/data/frequency.txt` and rebuilt with
  `chongfuxi/scripts/build-frequency.py`.
- **chongfuxi** embeds [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict)
  (CC BY-SA 4.0) as `chongfuxi/data/cedict.txt`, rebuilt with
  `chongfuxi/scripts/build-dict.ts`, and copies its definitions onto the word
  rows it serves; the app credits it. It reads Pleco backups on the server
  with [sql.js](https://github.com/sql-js/sql.js) (MIT). The repo ships no
  sentence data: sentences come from the owner's Pleco backup, live in the
  `CHONGFUXI_DATABASE_URL` store and are served read-only. That backup
  includes third-party sentence decks.

- **ifakepro**'s standards library is the jazz project's `jazz/charts_raw/jazz.ireal`
  (1,460 iReal Pro charts), read at run time; picking one copies it into a
  playlist. Users' own charts come from iReal Pro links they paste.
- **ifakepro** draws charts in Steinberg's [Petaluma](https://github.com/steinbergmedia/petaluma)
  fonts (Petaluma Script for chords, Petaluma Text for SMuFL music signs),
  shipped unmodified in `public/ifakepro/fonts/` under the SIL Open Font
  License 1.1 (`OFL.txt` alongside).
- **Fonts** for `/mom`, `/voiceshed` and `/chongfuxi` are Google Fonts files
  kept unmodified in `fonts/`, each with its SIL Open Font License 1.1. Never
  import `next/font/google`: when Google answers with a link Turbopack can't
  read, the whole site's build fails (`fonts/README.md`).
- **chongfuxi** fetches song lyrics from [LRCLIB](https://lrclib.net) when a
  Spotify link is added (`app/api/chongfuxi/spotify.ts`), splits them into
  words and keeps only the words; the lyrics themselves aren't stored.
- **chongfuxi**'s Muse page (`app/api/chongfuxi/musepage.ts`) may quote
  passages from the web, credited with a link; pages are served only to the
  owner.
- **chongfuxi**'s book chapters (`app/api/chongfuxi/books.ts`) are text its
  owner or their agent brings in, kept in its store with the easier version
  written from it. Both are served only to the owner, and neither is ever
  committed.
- **chongfuxi**'s catalogue (`app/api/chongfuxi/jjwxc.ts`, `catalog.ts`) indexes
  [晋江文学城](https://www.jjwxc.net)'s public library pages (titles, authors,
  blurbs, tags, cover links) and reads each novel's free first chapter to level
  it, keeping only the words and how often each is said, never the text; covers
  are hotlinked, not copied. Served only to the owner, each linking back to 晋江.
- **chongfuxi**'s catalogue also levels any link its owner adds (a web page,
  a PDF, a 晋江 novel), keeping only the words and how often each is said,
  never the text, served only to the owner. PDFs are read with
  [unpdf](https://github.com/unjs/unpdf) (MIT).
- **chongfuxi** has its owner's sentences said by Google Cloud Text-to-Speech
  (`app/api/chongfuxi/tts.ts`, `CHONGFUXI_TTS_KEY`) and keeps the MP3s in its
  store, served only to the owner.
- **chongfuxi** keeps drama subtitles its owner's agent hands in
  (`app/api/chongfuxi/episodes.ts`) for the owner's study; they are served
  only to the owner, never publicly.

- **voiceshed** reads the jazz project's `standards` (from `JAZZ_DATABASE_URL`)
  for its tune drills, and keeps its own tables there too unless
  `VOICESHED_DATABASE_URL` is set.
- **voiceshed**'s Listen page plays samples shipped in `public/voiceshed/sounds/`:
  [Salamander Grand Piano](https://github.com/Tonejs/audio) by Alexander Holm and
  FluidR3_GM's finger bass by Frank Wen (via
  [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts)), both
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/); credited on the page
  and in `CREDITS.txt` there.
- **voiceshed** also reads (never writes) the owner's **ifakepro** playlists
  (`IFAKEPRO_DATABASE_URL`) for its My charts practice.

- **takes** finds notes with Spotify's [Basic Pitch](https://github.com/spotify/basic-pitch-ts)
  (Apache 2.0; its model and licence are in `public/takes/model/`), hears "Takes, bookmark" with
  [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) and its zh-en 3M keyword model (Apache 2.0, in
  `public/takes/ear/`, changed as `takes/scripts/build-ear.py` says), and makes mp3s with
  [lamejs](https://www.npmjs.com/package/@breezystack/lamejs) (LGPL-3.0, an npm
  dependency, unmodified). Its owner's recordings are sent to OpenAI to be described,
  kept in a private Vercel Blob store and never committed. By the owner's choice anyone can
  play them on the site; the original files are served only to the owner.

## 龙库 and 重复习 share a database

龙库's tables now live in `CHONGFUXI_DATABASE_URL`, and its chengyu are 重复习
deck words, linked both ways (see chongfuxi/CLAUDE.md, "龙库 is backed by this
app"). The `LONGKU_DATABASE_*` store is no longer read; it keeps the data as it
was before the move.

## Per-project CLAUDE.md

Each project directory has its own CLAUDE.md with project-specific details (tech stack, aesthetic, data model, etc.).
