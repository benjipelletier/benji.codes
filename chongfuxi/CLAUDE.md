# 重复习 (chongfuxi)

FSRS review of the owner's Pleco words, with sentences that unlock as words
become known. Pleco stays the dictionary and the place words are added; this
app is where they are reviewed. Route: `/chongfuxi`.

## What it does

- **Words.** Every word the owner knows has cards on its own FSRS schedule.
  One mixed session, two buttons: Forgot / Got it.
- **Sentence unlocking.** A sentence becomes available the moment every word
  in it is known. Unlocked sentences are what word cards are shown in, and
  they come up as cards themselves.
- **Generated, not authored.** No hand-made cards. Cards follow from Pleco
  data and the review history.

## Principles

- **The database holds the corpus.** Words, sentences, the words each sentence
  is made of, and cards are rows. The server decides what is due and what an
  answer does. The browser draws what it is sent and reports answers; it
  builds nothing and keeps no copy.
- **Known means has a card.** The deck is every word the owner filed as their
  own in Pleco plus every word Pleco has a score for. Those are the words that
  count when deciding whether a sentence is readable, so the numbers add up.
- **Pleco's category names stay in Pleco.** The owner's own category there is
  called ACTIVE. It decides what gets imported as a word and appears nowhere
  in the app; sentences from it are labelled "Pleco".
- **Record facts, derive the rest.** The imported files and the review log are
  facts and are never rewritten. Schedules and which sentences are readable
  are derived: a card's state is its seed plus its reviews replayed in order
  (`scripts/check-review.ts` proves it), and blockers are recomputed from words
  and tokens whenever the words change.
- **One owner, everyone else looks on.** Like 龙库 and jazz: anyone can read,
  only the owner's session can write. Signed-in is not owner.
- **Words come from Pleco.** From a backup, from AnkiDroid syncs (what Pleco
  adds while its flashcards are set to Anki), or from Pleco's own word lists
  on the Lists side of Cards. In the app a blocking word can only be marked a
  name.

## Mobile first

The owner practises on an Android phone; the desktop is secondary. Design and
check every screen at 360px wide first.

- Navigation is a bottom tab bar (thumb reach) of four: Review, Cards, Muse,
  Look up (the owner's only). Stats and Settings (Import until the owner
  renamed it; an old `tab=import` address still opens it) were tabs too
  until the owner found six "hella cluttered": they are now rows of the
  header's menu (`MenuPage` in `components/Account.tsx`), after the owner's
  Catalogue (see The catalogue) and Level (see Level), each
  with its tab icon and a line under it, still pages in the address
  (`tab=stats`, `tab=settings`) that back leaves for Review.
  The header holds the title and one quiet line (`Glance` in
  `ChongfuxiApp.tsx`): words in the deck, distinct characters across them,
  and the sentences unlocked (readable), with "/ all of them" small beside
  it (the owner's choice over the share readable, then the total), each with its Chinese unit (词 字 句) in
  its kind's colour. Figures only: the owner doesn't want progress bars there,
  and found boxed counts and then badges with a bar and key too busy. (Words
  is one per deck word; the old boxes counted word cards, Read plus Recall,
  which is why the figure went from about 4k to 3k.) Signing in sits at the
  right of the title (`components/Account.tsx`): the owner's 笨鸡 (Benji) opens a
  menu with Stats, Settings, the address and Sign out; signed out, a menu
  button opens Stats, Settings and Sign in.
- Settings is a menu (`components/SettingsPanel.tsx`; it was Import), since
  stacked as one page it had grown messy: a row per page, title and one line
  under it, each opening the page with "‹ Settings" above to come back
  (`settings=` in the address). In groups: Review (Algorithm), Bring in (Analyse a text, Pleco backup and Texts owner only, Anki
  syncs), Bugs (Bug reports, the open count on its row). About, with the
  CC-CEDICT credit, sits under the menu. Today's "Import a Pleco backup"
  opens the Pleco backup page directly. The owner tried the pages as sides
  like Cards' and didn't want tabs here.
- **Algorithm** (`components/Algorithm.tsx`, route `algorithm`,
  `app/api/chongfuxi/algorithm.ts`): the scheduling and queue algorithm as a
  compact table of its parameters. The owner asked to see "how the cookie is
  made", then for the algorithm only, read-only, then compact with no prose.
  By stage (FSRS, Seeding, Queue, Sentences; Learn until it went): name, value, and name
  in the code; the FSRS weights fold out. Values are the code's constants,
  imported from `lib/` (`RETENTION`, `FUZZ`, `SAME_DAY_STEPS`,
  `FSRS_WEIGHTS`, `SEED_CAP_DAYS`, `SEED_DIFFICULTY`, `RECALL_SEED_FACTOR`,
  `ROLLOVER_HOUR`, `CYCLE`, `DUE_PER_NEW`, the ladder's `GAP`…), so changing
  one changes the page. Queue now: due word cards by recall odds, what
  burying holds back, and the first cards dealt, one line each with `why`
  from `nextCards` itself. **Add a parameter here whenever one is added, and
  change the page whenever a rule it describes changes.**
- The answer buttons are fixed just above the tab bar.
- Tap targets at least 44px (36px for inline chips); no horizontal scrolling;
  inputs and selects at 16px.
- Pad by the safe-area insets (`viewport-fit=cover` is set).
- Installable: `public/chongfuxi/manifest.webmanifest`. The icon is 重复习
  on a 3D stack of three flashcards, read left to right: 重 at the back on
  the left, 复, then 习 in front on the right, each character in the middle
  of its card (the cards overlap a little, never over a character). Drawn as a real 3D scene (CSS perspective, so far
  cards come out smaller and edges and shadows agree; a flat skew looked
  wrong to the owner), in LXGW WenKai on a blue gradient (#5b7cff to #2142c4). The owner
  asked for every character to stand out; a fan hid the back two. The maskable one keeps the
  mark in the inner 84%.
- Online to load, but no answer is lost to a dropped connection (the owner
  reviews on the subway). Every answer goes into the outbox
  (`lib/outbox.ts`, in localStorage) before it is sent, and leaves only once
  the server has it, so it survives a closed tab. A session answer is sent
  behind the next card, for its receipt; once one fails, the rest queue
  behind it in order, without receipts. Fast review puts all its answers in
  at Done. The outbox is sent, 40 to a request, on opening, on coming back
  online or to the front, every 30 s while it holds anything, and before a
  session deals more cards; cards in it are never dealt again. A line under
  the header says how many wait. The server records an id once, so sending
  twice is harmless. Each answer carries `sentAt` as it leaves: with `at`,
  that says how long it waited, so it is dated when given, whatever the
  phone's clock says (`answeredAt`, up to 30 days).
- The phone's back button moves through the app (`lib/back.ts`,
  `useBackLayer` in `components/shared.tsx`): every layer that opens over
  another (a tab other than Review, Sentences or Lists in Cards, a page
  opened from Settings' menu, Unlock next, each level of
  the list tree, a word's sheet, a sentence's page, a sync's page, a review session, the step
  after Forgot, the note box) puts one history entry on, and back closes the
  top one. A layer closed from the page takes its entry back off quietly.
  From Review with nothing open, back leaves the site. Layers closed together
  (leaving a tab closes its list levels and side) are stepped back in one
  `history.go`, counted as one popstate: stepping back one at a time, each
  counted as its own, swallowed the owner's next back press.
- **A reload comes back to the same page** (`lib/route.ts`): the tab, Cards'
  side, the list open, a word's sheet, a sentence's page, the Settings page,
  Look up's question (asked again on load; a kept answer costs nothing) and a
  review session under way (dealt again from what is still due) are kept in
  the address (`?tab=cards&cards=lists&list=…`). Each screen sets its part
  while it is on screen and clears it when it goes (`useRouteParam`); the
  address is written from that, never pushed (back.ts owns the history), and
  rewritten after every history step, since stepping back brings an older
  entry's address with it. The shell reads the tab once on the client before
  any panel mounts.
- Fast review is never lost to leaving it (`lib/resume.ts`, localStorage,
  one study day): it keeps its loaded cards, the ones marked forgotten and
  the scroll, since its marks are not answers until Done. Closed by back or
  the close button, Today offers "Fast review · 27 marked, carry on"; left
  with the site closed, opening it again goes straight back in. A review
  session keeps nothing, at the owner's request: each answer is sent (or put
  in the outbox) as it is given, so starting again simply deals what is still
  due. (It used to keep its cards in hand, with "Carry on · 12 done".)
- **Offline, all of it** (the owner, before a flight: "a way to review my
  cards offline ... all of them"): Today's "✈ Save cards for offline" (the
  owner's only; then "✈ 3,621 cards saved for offline · Update") downloads
  every card a session would deal now (`lib/offline.ts`, POST
  `session/pack`, `nextCards` 120 at a time, each page leaving out those
  already fetched, up to 8,000), kept in Cache Storage
  (`cfx-offline-pack`; localStorage is too small). A session that can't
  reach the server deals from it (`dealFromPack`): not in hand, not
  answered on this device (in the outbox, or marked as answered since the
  pack was made, `cfx-offline-done`), the kinds chosen, one card a word,
  in the pack's order; a line says "✈ Offline: dealing from your
  download". Answers go to the outbox as always and are sent when the
  connection is back. Not for a list's review or Keep going. The app
  opens with no connection through a service worker
  (`public/chongfuxi-sw.js`, registered in production only, scope
  `/chongfuxi`): the page network first, the last copy offline; the
  app's code and fonts (`/_next/static`) cache first; Today's reads
  (summary, days, habit) network first, the last answer offline. Saving
  also fetches the page's code and Today's reads through the worker
  (`warmAppCache`), so it works from the first visit. Tested on a
  production build: saved, cut off, reopened, reviewed, back online, sent.
  Word pages, Look up, Muse and episodes still need the connection.
  **Wi-Fi that is connected but not online** (the owner, on the flight:
  the plane's Wi-Fi came on for a moment and then the download "stopped
  working"): requests then hang, or the plane's sign-in page answers
  every address with its own page, and the first version only fell back
  on a clean network error, and waited on the outbox with no time limit
  before dealing. Now: the client turns a failed request, one past its
  time limit, or a reply that isn't the app's JSON into `OfflineError`
  (`isOffline` also counts a 5xx), and `get` / `send` take a `timeoutMs`;
  a session waits at most `FLUSH_WAIT_MS` (3 s) on the outbox and
  `SESSION_WAIT_MS` (8 s) on the server before dealing from the pack, on
  any failure to reach it; the outbox gives a batch up after 20 s
  (`SEND_LIMIT_MS`) to try again later. The service worker gives the
  network 4 s for the page and 5 s for Today's reads before the kept copy,
  keeps only the app's own page (from this site, not redirected, loading
  /_next/static) and JSON (never a sign-in page; the page and API caches
  start afresh at v2 in case one was kept, and any web page in the code
  cache is dropped), and stands an empty script in for Vercel's analytics
  after 2 s (it held the page's load). Saving asks for persistent storage
  (`navigator.storage.persist()`), so the browser doesn't clear the pack
  for space. Tested on a production build through five stages: saved
  online; a sign-in page answering everything (opened, reviewed from the
  pack); a moment online (the waiting answers sent); every request
  hanging (kept reviewing from the pack); reopened while hanging.

## Look

Calm and polished, chosen by the owner over a themed "practice sheet" idea he
rejected as too themed. Keep it that way:

- Lots of space, one confident accent (blue), neutral everything else. A
  little more colour comes from one hue per kind of card, used wherever that
  kind is named or counted: Read blue, Recall violet, Sentence green, new
  sentences amber (`--cf-read`, `--cf-recall`, `--cf-sentence`, `--cf-new`).
  A review card says its kind at a glance: an outline in its colour, the
  name on a pill, and the faintest wash of the colour (4%) over the usual
  grey; a new word's Learn steps are amber. The owner found a stronger tint
  too much and the outline alone a little bare.
- Type: Inter for Latin (one of the few UI faces with every pinyin vowel, ǎ ǐ
  ǒ ǔ ǖ ǘ ǚ ǜ; Figtree, DM Sans, Manrope, Geist and most others lack some, so
  a syllable would fall back mid-word) and Noto Sans SC for Chinese, heavy
  and large. Both are web fonts, our own copies in `fonts/`, set in
  `app/chongfuxi/layout.tsx`, so the phone gets real weights; CSS names them
  as `var(--cf-zh)` and the `.cfx` default. No serif or brush faces, no
  schoolbook or paper motifs.
- The bottom tabs are icons (`components/TabIcon.tsx`), each with one
  character of the tab's Chinese name set over it on a halo, in LXGW WenKai
  (a modern regular script, the one exception to the sans: only 复卡思查统入, and
  the card foot's 魚记, are fetched, so a new character must be added to the
  URL in the layout), and the English small beneath; the current tab sits on
  a pill.
- A revealed card's foot is character tiles in the same face, each a
  character on a soft round in its own hue with its name under it: 魚
  (traditional, the owner's pick) for Pleco, 记 (to note down, a verb like
  查; 笔, the brush, was tried) for a note, 停 for Suspend (word cards
  only until sentences could be suspended too), 查 for Look up. The word's
  page (with its Memory kit button; the owner asked for both from a card)
  opens from the headword itself once the answer shows, a faint › hanging
  after it (`onOpen` on `Word`), over the session, back returning to the
  card: a fifth tile, 词, was tried and taken out as clutter. The owner asked for them cuter than the text links
  they replaced. Every "Open in Pleco" in the app is the 魚 tile
  (`PlecoTile` in `shared.tsx`), inline (a smaller round, the name beside
  it) in popups and a word sheet's tags.
- A review session takes the whole screen: the shell hides its header and
  tabs (`shell.setFocus`), leaving a close button, a progress bar and the card.
  Right of the bar, in place of one total, what is left of each kind the
  session takes (Read, Recall, Sentence, New): a little card in the kind's
  colour and its count, thousands as "3.2k" so all four fit, the full
  figure on hover (`cf-session-kinds`; the owner asked for every kind
  there, as icons, not words). A 2×2 grid and a row under the bar (left,
  then right) were tried and taken back: the owner found them ugly. A
  list's review and new sentences keep the one total.
- Motion only answers the owner: the answer rises on reveal, an answered card
  slides right for Got it and left for Forgot. Reduced motion turns it off.
  The one exception is waiting: anything loading shows a little stack of
  three cards (重 复 习, coming to the front in that order, in the Read,
  Recall and Sentence colours and the tab icons' WenKai),
  the top one dealt off and tucked under again and again, with what is being
  done beneath it (`Loading` in `shared.tsx`; `small` beside its words inside
  a sheet or list). Reduced motion holds the stack still and lets the words
  breathe. Buttons keep their own "Adding…" words.
- Small actions (Undo, Bring back, Tick all, Open in Spotify) are soft
  buttons in the accent colour (`.cf-link`), never underlined text: the
  owner's call. A link inside a sentence is just the word, in the accent.
- **One button shape** (the owner found the roundness "all over the
  place", pills beside rounded rectangles beside circles, and chose soft
  rectangles): every button is a rounded rectangle, corners by size,
  `--cf-radius` (16px) for full-width ones (Forgot / Got it, `.cf-btn`)
  and `--cf-radius-sm` (12px) for small ones (`.cf-link`, chips, Again,
  the speed button, steppers, the habit pill, the account button). Only
  icon-only buttons are round (▶, ×), and tags, badges and counts stay
  pills, since they aren't buttons.
- No iOS-style switches. A choice in a list is a row with a tick box that
  fills with the row's colour.
- Light and dark are both designed; tokens are at the top of
  `styles/chongfuxi.css`.

## Status

**Version.** The header shows `v0.1.N`, so the owner can tell production
releases apart: N counts the commits that touch 重复习 (`chongfuxi/`,
`app/chongfuxi/`, `app/api/chongfuxi/`), so it goes up by one with every
release that changes it, with nothing to bump by hand. Counted at build time
in `next.config.ts` (`chongfuxiVersion`), by the first of: the checkout, if
it has the whole history; a clone of the history alone (no file contents)
from GitHub, since Vercel's checkout has only the last few commits (the
repo is public); GitHub's API, each path's commits counted once. The build
log says which ("重复习 v0.1.N, counted by …"). Hovering it shows the
commit. 0.1.67 was the first, with Look up's answer blocks. (0.1.69 showed
as 0.1.68: fetching the rest of Vercel's checkout failed, and the API
fallback then counted `chongfuxi/` alone.)

Built: import (server-side), unlocking, the review session with Read, Recall
(the Produce card) and Sentence cards, meaning splits, card notes, new
sentences with no daily limit, learn-next, the sentence browser and stats.

Review opens on Today: what is due by kind of card, with the Recall and
Sentences rows doubling as the choice to leave them out (remembered on the
device), then Start. All-time figures under each kind's count (mature
cards, sentences retired) were tried and taken out the same day: the
owner found them cluttered; they live on Stats. The choices only filter
the queue; nothing about the schedule changes. Start says about how long the session
would take at the owner's own pace (the owner's ask; `sessionTime` in
`ReviewPanel.tsx`, from `pace` on the summary, `paceOf` in review.ts): the
median gap between consecutive answers in a session for each kind of card
over the last 30 days (`PACE_DAYS`), so receipts, word taps and Learn steps
in between count as they do; gaps over 3 minutes are breaks, Fast review is
left out, and a kind with under 10 answers takes the overall median. It
counts the due word cards (Read and Recall in their proportion), the due
sentences and the new sentences mixed in with them (one per `DUE_PER_NEW`
due), and with New words chosen the Learn steps the new words have left
(`learnSteps` on the summary: four a word, fewer part way up), each at the
Read pace, since the Learn log keeps no times (the owner found new words
left out). Shown bare under Start ("~1h 56m", "~25m"): the owner wanted just the
time. Above them, the days either
side of today as a strip of bars, sliding sideways with today in the middle
(`components/DayStrip.tsx`, route `days`): cards reviewed each day before
(grey), cards falling due each day after (blue), today's done and still to
go. One line beneath: the streak, the cards a day this week and those due in
the next seven; tapping a day puts its number there instead. It is
elastic, at the owner's request: let go, and half a second after it comes to
rest it glides back to today (held, it stays). The owner asked
for it in place of three plain figures (yesterday, came due today,
tomorrow), and then for it quieter: one colour, the date, one line.

Cards has three sides; the third, Lists, is below. Words is the deck against the HSK lists, old six-level and
3.0: the share of each level in the deck, and the missing words of a level a
tap away, each linking to Pleco. It is counted from `chongfuxi_word.lists`,
the Pleco list paths a word is filed under; a word listed at two levels counts
at both. Each level's bar is in its HSK Standard Course cover colour (sampled
from the covers; 7-9 a dark green the owner chose) and is split, palest to
deepest, by where each word's Read card stands: waiting (not answered here
yet), young (under 3 weeks), mature (to 6 months), strong (beyond). The grey
remainder is words not in the deck.

The three sides sit on one slim switch held just under the header as the page
scrolls (`--cf-top-h`, the header's height, set by the shell). They were three
tall boxes with counts; the owner found Sentences in particular unusable and
ugly, and the October 2026 redesign (mockup:
https://claude.ai/artifact/NBV7B4hUEM9JLySzvC5oib) put it right:

- **Sentences** (`components/SentencesPanel.tsx`): a search box with a source
  button beside it, then Readable / One away / Locked as three chips with
  their counts (9.1k), never wrapping; sentences start in the top third of the
  screen. Searching hides the chips and offers "Inside longer words too". A
  source picked (from a sheet) shows as a chip with ×.
- Each row is the sentence, its translation and one quiet line: a dot for its
  card (green in review, amber not started, a ring retired, dashed locked)
  and its sources in grey, cut short. A word keeping it locked is marked in
  the sentence itself, in amber, not in a box below.
- **Unlock next** is no longer a fourth choice: the first few words lead One
  away as a strip ("Learn these to unlock the most", each with +N), and "See
  all" opens the whole page (`UnlockPage` in `components/UnlockPanel.tsx`:
  from your lists, also blocking, names). A word opens a sheet with the
  sentences it alone holds back, "It's a name" and Pleco (`BlockerSheet`).
  There is no separate Unlock tab; the owner didn't want one.
- **A sentence's page** (tap a row; route `sentence`, `sentenceDetail` in
  `app/api/chongfuxi/review.ts`): its words with pinyin over each (a word and
  the punctuation after it never part), learning words underlined in blue and
  blocking ones in amber. A tap on a word gives its meaning and where it
  stands, with Open word (a deck word's own sheet, `WordSheet`) and Pleco.
  Then the translation, its card's history, its sources and its length.

Every card carries its history at the top: a bubble per answer, oldest first
(filled for got it, a ring for forgot), Pleco's own record first and smaller,
then the answers given here, and when it was last seen. Pleco's record comes
from its `history` string and belongs to the word's Read card and to
sentences; Recall cards and split-off meanings start with none.

The stats heatmap also shows Pleco, in grey. Pleco keeps only the date each
card was first and last reviewed, so a grey day counts the cards first or last
reviewed then: a floor, never the full number, and the screen says so. Earlier
and Later step back through the years.

Stats (`components/StatsPanel.tsx`, `app/api/chongfuxi/stats.ts`) reads the
review log and the cards: a heatmap of study days, the last 30 days by answer,
the next 30 days' forecast, retention by kind of card, cards by stage (new /
young / mature / retired), word cards by stability, answers by hour, and the
words forgotten most. Charts are plain elements; two-series colours were
checked for colour-blind separation on both surfaces. With no reviews yet the
review charts are empty, and only the forecast and the stages have data.

Not yet exercised: anything as the signed-in owner in a real browser (it needs
the owner's Google sign-in). The rules are covered by `scripts/check-review.ts`
through the same functions the routes call.

Next:
- **Look up**, a fifth tab: a dictionary that answers "what do I say here"
  from a phrase, led by the owner's own sentences. A proof of concept is
  built (see Look up below); the test set decides what comes next.
- **An agent** that sense-tags sentences and writes new ones, with an `edits`
  audit table. The Fix button it was meant to answer is gone; rethink its
  trigger before building it.
- Later: auto-import through a self-hosted Anki sync server, "can I read
  this?" for arbitrary text, FSRS parameters fitted to the owner's log, export.

## Look up

Agreed with the owner in October 2026. A fifth tab, 查 Look up, inside
chongfuxi (not its own route), because it ties into the deck. A proof of
concept is built (Proof of concept, below); the rest of this section is the
plan it starts on.

**Why.** Pleco answers "what does this word mean". Looking up "trauma" there
gives ten headwords in a flat list (创伤, 外伤, 损伤, 伤损, 硬伤…) and no way
to tell which one the situation needs. The owner wants "what do I say here":
type "develop depression" and get 得了 / 患上, with why 发展, 有 or 产生
don't fit. English, Chinese, pinyin and mixed input. It must feel like a
dictionary unlike any other, not a chat with a model: "we can use any chat
bot for that".

**Mockup:** https://claude.ai/artifact/P4PseBCDCuYmsHryQNmhmq (hand-written
data, invented counts): the phrase with its gap (`___抑郁症`) filled by
whichever word is tapped, Fits and "Close, but no" lists with wrong/right
pairs, a sense map for "trauma" (the mind 创伤 / 阴影, the body 外伤, medicine
创伤外科), word pages for 抑郁症 and 阴影 listing what each combines with, and
source tags (model vs dictionary, corpus, your deck).

### Kinds of question

Collocations (which word goes with this word) are one kind, not the shape
of every answer. Over-fitting everything into "fill the gap" was the risk
the owner raised. Kinds seen so far:

| Kind | Example | What decides it |
|---|---|---|
| Word pairing | develop depression | the words around it (collocation counts) |
| Which meaning | trauma | context, then pairing within the meaning |
| Near-synonyms | 认识 vs 知道, 以为 vs 认为 | meaning and grammar (以为: you were wrong; 帮忙 takes no object) |
| Tone | result vs consequence | connotation (后果 is always bad) |
| Sentence pattern | the more… the more | a pattern, 越…越… |
| Whole expression | I'm not in the mood | a sentence-level equivalent, 没心情 |
| Reading | 你真行 | meaning in this context |
| Why these characters | 不着痕迹 character breakdown, 畅销 why these characters | each character's sense in the word, put together |

Collocation counts help with the first two, a little with near-synonyms,
and mislead on their own: 有 is common before 抑郁症 but means having it,
not getting it; rare pairs have too few examples; Chinese pairs sit apart
(帮了我一个忙) and the splitter can cut them wrong.

### Design: fixed answer shape, flexible evidence

Not one prompt around the whole thing, and not one rigid pipeline either:

1. **A fixed answer shape.** A set of options, each judged on named points
   (meaning, words it goes with, grammar, register, tone, how common), each
   judgment saying where it came from. The screen draws the points an answer
   uses: the gap-filling phrase for pairing questions, side by side for
   near-synonyms, a pattern with slots for patterns.
   (Now a closed set of typed blocks the model composes: see Answers
   composed from blocks.)
2. **Evidence as tools the model chooses from**, our own functions:
   - the owner's sentences, searched on the Chinese or the English side
     (most of the 39k have translations, so they are already a parallel
     corpus: "develop depression" can find "depress…" in the English and
     return the Chinese)
   - the deck: whether a word is a card, its strength, what it's met in
     (患 from 患者)
   - CC-CEDICT entries and readings (`lib/readings.ts`, `dictEntry`)
   - collocation counts for a word and a grammatical relation (verbs taking
     it as object, words describing it, words it goes with)
   - translated examples from a bigger corpus
3. **A checking step after the model.** Every Chinese word must be a
   CC-CEDICT headword (or flagged); pinyin always comes from our readings
   code, never the model; every "common" claim points to a count; every
   example is a real corpus sentence or labelled as written by the model. A
   claim that fails is dropped or marked, never shown as fact.

The model makes two kinds of call: reading the query (structure, senses,
which part is in question) and judging the options given the evidence.
Both cached per query; lookups are owner only (they cost money).

### Leading with the owner's corpus

Answers rank by where they were found: in the owner's sentences and readable
now; in them but blocked by an unknown word; only in the bigger corpus;
written by the model (labelled). With nothing in the owner's corpus the
bigger sources fill in and the screen says so; a lookup that keeps missing
is a hint about what to import next.

### Which part is the question

"develop depression" could be asking about either word. The model only
labels the parts; the gap is chosen from evidence:

- **Base and collocate.** In a pair the noun (base) translates on its own and
  the verb (collocate) depends on it, so learners get stuck on the
  collocate. The gap goes there by default.
- **Measured ambiguity.** How many words could fill each part, and how
  evenly the corpus splits between them, given the rest of the phrase.
  "develop" fans out to a dozen verbs; "depression" next to it is nearly
  always 抑郁症 (alone it splits into 抑郁症, 抑郁 / 忧郁, 萧条). Both
  ambiguous → both get a gap.
- **The deck.** A strong card for 抑郁症 means it isn't the question.
- **The owner overrides:** typing the known part in Chinese ("develop
  抑郁症", "得了 depression") says which part is asked; tapping a part in the
  "Reading it as" strip makes it the gap. The screen always shows what it
  took as the question.

### Screens

The gap-filling phrase (tap a word to try it; a wrong one struck out in red
with its reason), Fits and "Close, but no" with wrong/right pairs, a sense
map before any list when a word has several meanings, word pages (what a
word combines with, by relation and by sense; every word is a link), an
evidence drawer of real sentences (the owner's first), and **Learn**, which
saves the phrase as a card ("develop (an illness)" → 得了抑郁症), so the
usage is reviewed, not just the word. Later: Android share target (select
text in any app → Share → 重复习), follow-up questions on an answer.

### Proof of concept (October 2026)

Built on the owner's corpus alone, since that is what answers lead with:

- `app/api/chongfuxi/lookup-evidence.ts`: the evidence, as functions over
  the database and CC-CEDICT. `searchSentences` (the owner's sentences by
  English words in the translation, any form, and Chinese words in the
  sentence), `neighbours` (the words just before or after a word, within
  up to 3, by sentences: collocations from `chongfuxi_token`), `together`
  (how often one word is followed by another), `dictionary` (entries, deck
  standing and strength, corpus count) and `englishCandidates` (headwords
  whose senses say the English, `englishToChinese` in `headwords.ts`,
  ranked by corpus count). Each records what it returned (`Seen`).
- `app/api/chongfuxi/lookup.ts`: one call through the SDK's tool runner,
  the evidence as tools the model picks from, the answer as typed blocks
  (`ANSWER_SCHEMA`, handed in through an `answer` tool; see Answers composed
  from blocks). Kept in `chongfuxi_lookup` (made on
  first use): a cache, and with the owner's Right / Wrong and note, the test
  set. Route `lookup` (owner only: GET the history, POST `{ q, fresh? }`,
  `{ q, verdict, note }`, or `{ q, add: word }`).
- `app/api/chongfuxi/lookup-check.ts`: the check, block by block. Pinyin
  from our readings, for every word a block names (the answer's `words`
  map); such a word must be a headword, a pattern of headwords, or split into at
  least one real word (nearly every character is a headword, so two lone
  ones don't count); a cited count must be one a tool returned for that word,
  a pair with it, or part of it (得 for 得了); an example must be a sentence a
  tool returned. Anything else is shown as the model's own or dropped, and
  listed under "What the check changed". `scripts/check-lookup.ts` tests it
  without a database or model.
- `components/LookupPanel.tsx`: the question (one rounded field with a
  small round arrow inside it, grey until something is typed, a spinner
  while it looks: the owner found a plain "Look up" button clumsy). The
  answer is drawn from its blocks (below), one small component each. The
  sense block keeps the dictionary-entry layout, the owner's pick of three
  (mockup: https://claude.ai/artifact/4e5GTiQ9V7yNpKfZ5epxmJ; the first
  version, every point and source spelled out, was too much to read, and the
  barest layout too little). Nothing on it says what the answer is: the
  owner wants it read off the page, not explained (a one-line gist, "Say
  得了, or 患上 in writing. Not 发展.", was taken out, and the model no
  longer writes one). The hint under the field shows only before an answer,
  with History under it: each question on one line, the kind it was read as
  under it, the verdict at the end (it was "Asked before", in large type).
  First those sharing Chinese with what is in the field ("With 表达": one
  run of characters holding the other, so 表达式 finds "表达 vs 表示" too),
  as it is typed or filled from a review card; then Recent, the latest six,
  the rest behind "Show all" (the owner's request; it was every question).
  **Words opened from Look up are in it too** (the owner asked): a
  suggestion, a chip, a word marked in a sentence, Word page › on an
  answer, Enter on a word (`openFromLookup` in `LookupPanel.tsx`, POST
  `lookup` `{ viewed: word }`, `viewLookupWord`) keeps the word in
  `chongfuxi_lookup_view` (made on first use, the latest opening per word,
  corpus words only), and the history (GET `lookup` gives `viewed`,
  `listViewed`, up to 200) lists them among the questions by time: the
  word large with its pinyin, its meaning under it, ›, opening its page
  again; they count for "With 表达" too.
  After the blocks: Right? ✓ ✗ (a note when wrong); how the question was
  read, the model's summary and what the check changed folded away at the
  foot.
- **The deck, from the answer**: every word says where it stands, looked up
  each time the answer is shown (cached or not, `withDeck`): "✓ In deck ·
  strong" (its Read card's stage, as on the Words wall; on words in the
  gap, sense, contrast and scale blocks), or + Add for a
  dictionary word not in the deck (on a Pleco list or not). Add puts it in as
  one addition, source `lookup:<question>` (`addFromLookup`, through
  `addWords`), and turns into "✓ Added · Undo" (the additions route undoes
  it). At the owner's request.
- **From a review card**: once the answer is shown, the card's foot has
  Look up (beside Open in Pleco and Add a note; the owner's only). It opens
  Look up in a sheet over the card, the field filled with the word (or a
  sentence card's sentence) but not asked, since asking costs money and the
  owner may edit it first ("幻觉 vs 幻想"). Back or × returns to the same
  card: a sheet rather than the Look up tab, so a long session keeps its
  place. The owner asked for it. A new word's Learn card has the same 查 tile
  (owner, any step), opening the same sheet on the word.
- **Lookups keep the card they were asked from** (`chongfuxi_lookup_card`,
  made on first use; `linkLookup`): each question asked from a review or
  Learn card's sheet, once answered (a kept answer too), records the card,
  its word and kind, review or Learn, the sentence on it, the session or the
  Learn step, and when. The owner wants it for later: what had to be looked
  up while studying a word is evidence of how well it is known, for a model
  judging that. The Look up tab's own questions have no card and record
  none.
- **Type-ahead of the owner's words, no model** (the owner's request): as
  the question is typed, `words/suggest` (`suggest.ts`, readable like the
  word page) lists up to 12 deck or listed words matching it, as a
  dictionary would: Chinese by containing it, Latin by toneless pinyin
  prefix ("faj", "fa jue"), English of three letters or more by the
  definitions; exact and starts-with first, then deck words. Each row opens
  the word's page; the last row asks the AI about the text. **Enter** opens
  the word page when the text is exactly one of those words, and otherwise
  asks the AI: only a question that is more than a dictionary word spends
  tokens.
- **English is fuzzy** (the owner's ask: "smart and fuzzy, unlike a
  normal dictionary"; the case: "my flight got delayed", a word seen
  before that won't come back when needed). `lib/fuzzy.ts` over the
  words' English keys (Synonyms' `chongfuxi_gloss_key`, indexed in memory
  per server while its stamp holds, `glossKeys`): stop words dropped, each
  word to a stem shared by its forms (delayed, delays, delaying → delay;
  `stem`), a stem not in the index read as the nearest a typo away (one
  edit up to six letters, two beyond, a swap counting one: dleay → delay;
  `stemsFor`); words whose key holds it score (more for the key being just
  that word, an earlier sense, no typo), then one hop through meaning: the
  other words sharing one of a reached word's first keys (delay → 延误,
  whose "hold up" brings 耽误; keys shared by over 25 words lead nowhere);
  scores add across the typed words. The owner's sentences saying it are
  found too (their English has the words in any form, or they hold a word
  found, two signals at least, readable first, up to 6), the found words in
  them marked and opening their pages; words sitting together in those
  sentences are lifted (`TOGETHER_LIFT`: 航班 above 飞行 for "flight
  delayed", from 我的航班延误了). Under the word rows (they were above,
  and the owner wanted the words first); a whole pinyin match still comes
  first among the words (hang → 航班). No model; the AI row stays last. Chosen
  over an AI pass after a pause and over embeddings, for now. Not reached:
  words with no English in common (晚点 for "delayed"). **Pinyin isn't
  English**: "huilü" was read as English too, its ü dropped, "huil" taken
  for a typo of hail and hill, and the owner got 冰雹 and sentences about
  hills. Now when everything typed splits into pinyin syllables (`isPinyin`
  in `lib/pinyin.ts`: the toneless readings CC-CEDICT gives single
  characters, ü as v, tone marks, numbers, spaces and apostrophes allowed),
  the English side takes words only as typed, no typos (`typos` on
  `fuzzyWords` and `stemsFor`); "hang" still finds hang as English. Typed
  and stored pinyin are compared as letters with ü, v and u: all as u and
  no tone marks, so huilü, huilv, hui lv and huìlǜ all find 汇率.
- **Lookups show the words they were about** (the owner asked for the
  history to make it obvious): each history row carries chips of up to four
  corpus words (`lookupWords` in `lookup.ts`: the cards it was asked from,
  then the deck or listed words named in its Chinese, longest match first;
  a lone character only when it is the whole run), and an answer has an
  "About" row of the deck or listed words its question named. Each chip
  opens that word's page, whose Lookups section lists the question back.
- Owner only, at the owner's insistence (it spends their tokens): the route
  goes through `ownerOnly`, so signed out (or a forged cookie) it answers 401
  and signed in as anyone else 403, before any model call; the tab is hidden
  from everyone but the owner too.
- Config: `CHONGFUXI_LOOKUP_MODEL` (default `claude-haiku-5-5`, the
  owner's choice; see The model below),
  `CHONGFUXI_LOOKUP_EFFORT` (default `medium`; **never lower it**, the
  owner's explicit instruction, not even to make lookups faster), and
  `CHONGFUXI_ANTHROPIC_API_KEY` or the site's `ANTHROPIC_API_KEY`. The
  answer's check list ends with its estimated cost. On Claude models that
  offer it, a refusal falls back server-side (`fallbacks: "default"`).
- **Speed** (October 2026; a lookup took up to a minute). Nearly all of
  it is model turns (each a full call; the last writes the whole answer);
  the database queries are indexed and small. So:
  - The first turn's evidence is fetched before the model is called, all
    at once (`evidenceUpFront`: dictionary candidates for each English
    word and the phrase, the dictionary for each Chinese word, the owner's
    sentences whose translation has the English), and sent with the
    question in `<evidence_already_gathered>`; the prompt says to use it
    and to ask for anything more in one turn, several calls at once.
  - When the question names Chinese and its English only asks about it
    ("character breakdown", "why", "mnemonic", "how to use": `ASKING`),
    the English isn't looked up (it once had "character" read as 人物 and
    a breakdown answered as a translation); the word and each of its
    characters are, from the dictionary.
  - Each answer's check list ends with where the time went ("Took 31.2 s:
    evidence up front 0.4 s, 4 model calls 29.8 s, tools 0.6 s, check 0.1
    s"), also logged as `lookup timing` on Vercel. Read it before the next
    change: it is what decides what to speed up.
  - `englishToChinese` searches an index of every sense by English word
    (built once), not every sense each call: about 10 ms, from about 115
    ms, with the same results in the same order.
  - Not done: streaming progress to the screen while it works (the next
    step for how it feels), and lowering the effort (the owner said no).
  - The Look up field takes the focus when the tab or a review card's
    sheet opens, so the phone's keyboard comes up (the owner's request).
- Not yet exercised against the real database or a real model: the session
  that built it had neither. Run a few lookups first and read "What the check
  changed".

### Answers composed from blocks

Agreed with the owner in October 2026 (mockup:
https://claude.ai/artifact/2QUPzy4t1sbe1NwrU9g1yP) and built the same
month. Instead of one fixed layout, the model composes each answer from a
closed set of blocks with typed fields (`LookupBlock` in `lib/api.ts`); the
app draws them, so the model never writes interface. The answer reads off
the blocks' shapes, with no sentence saying what it is.

| Block | Shows | Typical kind |
|---|---|---|
| Gap phrase | the phrase with the best word in it, every candidate under it, near misses struck | pairing |
| Sense | a numbered word: when it's the one, why, an example | which meaning |
| Contrast | 2–3 words side by side on the same rows (means, turned out, sounds, typical) | near-synonyms |
| Scale | words placed on one line between two ends (good ↔ bad, casual ↔ formal) | tone, register |
| Pattern | a template with slots (越 A 越 B) and fillings | patterns |
| Family | the rule behind the answer from the owner's sentences (得 + an illness: 得感冒 · 得了癌症) | any; what makes it more than a dictionary |
| Wrong → right | the likely mistake beside the fix | any |
| Example | one of the owner's sentences by id, or one labelled as the model's | any |
| Parts | a word taken apart: each character, its reading in this word, what it means here, the owner's deck words sharing it; then the literal sense put together | why these characters |

- The model hands the answer in by calling an `answer` tool whose input
  schema is `ANSWER_SCHEMA` (`blocks` an `anyOf` of eight objects, each told
  apart by a `const` `type`); the loop stops at that call. It was first an
  enforced output format (structured output), but the API refused it in
  production: "The compiled grammar is too large". Eight kinds of block with
  nested lists are past its limit (the fixed shape before them was not). A
  tool that isn't `strict` compiles no grammar, so nothing enforces the
  schema: `normaliseAnswer` takes each field only when it has the right type,
  reads a list sent as JSON text, and drops blocks of no known type, before
  the check. An answer written as text instead is taken if it parses. The
  model cites sentences by id (-1 for one it wrote) and gives counts as -1
  when no tool returned one.
- The check runs per block (`checkAnswer`): our pinyin and the dictionary
  test for every word a block names; a sense's examples only if a tool
  returned them; a pattern filling or example block shown as stored when
  its id was returned, else as the model's (`mine: false`, labelled
  "written by the model"); a family member's count nulled unless a search
  returned it; scale points clamped to the line and sorted; a gap phrase
  without `___` dropped; a contrast cut to three words.
- Code keeps the order stable (`orderBlocks`: gap, contrast, scale and
  pattern first, then senses, family, wrong → right, examples last), so the
  same kind of question looks the same each time.
- Answers kept in the first shape (options, frame, written) are turned into
  blocks when read back (`fromV1`), so the cache and test set stay usable.
- On screen (`LookupPanel.tsx`): first a line saying how the question was
  read (its kind, the query with the asked part in bold: the owner asked for
  it back). `GapBlock` (tapping a chip tries it and shows it under the chips
  as a dictionary line, `WordLine`: pinyin, meaning, deck mark or + Add,
  unless a sense below already does; a sense's word tries it too). The
  answer word as a large headword above the phrase was tried and taken out:
  the owner found it too big and obtrusive. A wrong → right block that only repeats a struck chip
  (登记酒店 → 入住酒店, 登记 already struck) is folded into it, its reason shown
  when the chip is tapped (`foldIntoGap`, when drawn, so kept answers too;
  the owner found it redundant); one the owner's sentences contradict stays. `SenseItem` (numbered through the whole answer),
  `ContrastBlock` (the words side by side, each with a compact deck mark, "✓ strong" or "✓ Added / Undo", wrapping inside its column (the full one ran out of it; the scale uses it too), each row's label across the full width with its cells under it, since a narrow label column broke words mid-word on the phone; ✓/✗ cells), `ScaleBlock` (dots on a gradient
  line, kept clear of the edges), `PatternBlock` (`{A}` slots drawn dashed,
  the slot words marked in each filling), `FamilyBlock` (a tap on a member shows its words, each with pinyin
  and + Add: members and the headwords they split into are in the answer's
  words map, `parts`), `WrongRightBlock` (marked as a proofreader would, at the owner's request after two coloured sentences and a reason were too busy: the right sentence in white, the right word in green, the wrong word struck in red over it as ruby, widened to a whole word the answer knows, 幻觉 under 幻想, not 觉 under 想; one the owner's sentences contradict shows one of them, the part in green, and the count),
  `ExampleBlock`, `PartsBlock` (a row per character; its reading comes from the word's own reading, so 着 is zhuó in 不着痕迹, and the deck words sharing it are looked up each time it is shown, `withParts`; added at the owner's request after a breakdown came back as a translation).
- A chip whose word is in the deck has a small ✓ in its corner, so what is
  known shows at a glance (the owner couldn't tell from the first real
  answer, which had no sense block to carry the deck marks).
- A sense's examples say how its card would see them: "in 县城" when the
  word is only part of a longer one there (from the sentence's words,
  fetched with it), "locked" when it isn't readable yet. A card wouldn't
  show either; without the note the two screens seemed to disagree.
- **Warnings are tested against the owner's sentences** (`withUsage` in
  `lookup.ts`, each time an answer is shown, so kept answers get it too; a
  database search, no model call). Haiku told the owner 哪个站 "is not a set
  phrase", which is false. For each wrong → right block, `mistakeKey` takes
  where the wrong version differs from the right one, with a character
  either side (哪个站 / 哪个车站: 个站), and if the owner's sentences have it,
  the block shows as in doubt: one of their sentences with the part in
  green, and how many have it, instead of the correction. The prompt also tells the model to search before warning. Not
  yet tested: a gap's near misses (a key like 在站 would also match 在站台).
- Known gap: 得了 in a gap is 得 + 了 (got), but the dictionary line shows the
  headword 得了 ("all right!; that's enough!"), and + Add would add that.
- Cost on Haiku: about $0.005 a lookup, against $0.004 for the fixed shape.
- Not yet run against a real model: the session that built it had no key
  or database. Ask a few questions of each kind and see which blocks the
  model picks.
- Still open from the same review: answering in the owner's own sentence
  (and checking an attempt), keeping the phrase rather than the bare word
  (a card's note as the bridge until phrase cards), and showing something
  at once while the model works.

A **note** (block `note`): the one thing worth knowing that the other
blocks don't show, of any kind: a structure in the question that isn't what
is asked (是…的 around 围绕X转), a cultural point, why something sounds
stiff. At most one: `label` names the kind ("Grammar in your question",
"Culture"), `title` the Chinese it is about or "", `shape` (a structure only)
the question's words with its inside in braces ("是{围绕X转}的") or "", and
`text` a sentence or two. `NoteBlock` draws it as a card after the answer
and its rule: the label, the title large, the shape with the structure's
characters in Recall's colour and its inside boxed with a dashed line, then
the text with its Chinese in the Chinese face. The check keeps the first
with text, a title only if Chinese, a shape only if well formed, a label
under 40 characters or "Worth knowing". The owner asked for it after liking
a 是…的 explanation folded away in the summary, then had it opened up from
grammar to any kind of point; the summary is now for the evidence only.
Answers kept from before have none until asked again.

### Open questions

- **The bigger corpus.** Looked at in October 2026 (from search results;
  the sites themselves couldn't be reached from the cloud session):
  - *Tatoeba*: about 89k Mandarin sentences (89,134 in an October 2026
    parse), short and everyday, most with English. CC BY 2.0 FR, some CC0;
    per-language and pair exports on tatoeba.org. The cmn–eng pair count
    needs the export. Clearest licence and has translations: first choice.
  - *Leipzig Corpora Collection*: news and web sentences by language and
    size; downloads are CC BY by its terms page (other uses CC BY-NC). No
    translations. Good for collocation counts in written Chinese.
  - *OPUS OpenSubtitles v2024*: spoken, zh_CN–en, about 22M pairs (a
    third-party figure); no licence stated, OPUS disclaims owning the text,
    attribution to opensubtitles.org asked. Counts only, never shown, if at
    all.
  - *Chinese Wikipedia*: CC BY-SA 4.0, written and formal, no translations;
    large dumps to process offline.
  - Also seen: BCC (BLCU, 15 billion characters, online search, frequency
    lists with unclear terms), Chinese Gigaword (LDC, paid), zhTenTen
    word sketches (Sketch Engine, paid; exactly collocations by grammatical
    relation, the gold standard if ever worth paying for).
  A cloud session needs these hosts allowed in its environment's network
  settings to fetch them.
- **Phrase cards** from Learn: a new card kind, or Recall cards with a
  phrase prompt. It only matters once Learn is built: a new kind touches the
  schema, dealing, the session screens, Stats and `check-review.ts`; a Recall
  card per phrase reuses all of that but is keyed by word, and one word can
  have several phrases. Not needed for the proof of concept.
- **The model.** Decided: Claude Haiku 5.5, chosen by the owner in October
  2026 for cost. Claude Haiku 5.5 ($0.10 / $0.50 per
  million tokens) is as cheap as the cheap Chinese-first models (DeepSeek V4
  Flash, Qwen Flash, Gemini Flash-Lite, all roughly $0.10–0.30 in and
  $0.40–1.20 out by October 2026 aggregators), so price is no reason to
  switch; the tool runner, structured output and fallbacks are already
  wired. A lookup is several calls (about 30k tokens in, 2–3k out): roughly
  $0.15 on Opus 5.5, $0.08 on Sonnet 5.5, under a cent on Haiku 5.5. If
  Haiku's verdicts in the test set disappoint, raise
  `CHONGFUXI_LOOKUP_EFFORT` first, then run the same lookups with
  `CHONGFUXI_LOOKUP_MODEL` set to Sonnet or Opus and compare. Haiku has no
  server-side fallback on a refusal; the screen says the model declined. A Chinese-first
  model would mean a second SDK; worth it only if Claude misses on
  collocation nuance the evidence can't fix.
  Looked at again in October 2026 at the owner's request, and not taken
  up for now: Meta's Muse Spark ($1.25 / $4.25, about ten times Haiku a
  lookup) and Muse Wonder ($4 / $20, about Opus's), with no independent
  Mandarin results; and Chinese-first models, of which Qwen 3.8 Flash
  ($0.15 / $0.47, top of C-Eval and SuperCLUE among them, an international
  region, no training on API data without consent) is the one to try
  first. DeepSeek stores API data in mainland China and trains on it by
  default. All of these offer an Anthropic-format endpoint, so a trial is
  a base URL, a key and a model name. Decide on the test set, not
  leaderboards. The owner said no to Qwen for now.
- **The test set.** Over about a month the owner is collecting what they'd
  type, each with the situation (the sentence meant) and what was used in
  the end, ideally tagged with a kind from the table. Every entry gets run
  through the design and marked: right part in question, right meaning,
  right word. The misses decide what is built first.

## Definitions the model writes

A word CC-CEDICT lacks whose Pleco card brought no definition (扬眉吐气)
shows "No definition on file". For the owner it also shows "Write one with
AI", on the Read card's back and on the word's sheet (`DefineButton` in
`components/shared.tsx`). It asks Look up's model, at Look up's effort
(`app/api/chongfuxi/define.ts`, route `define`, owner only), for one to four
CC-CEDICT-style senses, given the word's reading and up to six of the
owner's sentences that use it, through a small enforced JSON format. The
result is the word's `defs`, one entry marked `ai: true` (and its
`glosses`), and every card and sheet of the word shows an **AI** tag beside
龙库's (`AiTag`), in Look up's colour. The model's pinyin is used only when
the word has none, and only when each syllable is one CC-CEDICT gives that
character. Refused for a word that has a definition. An import that brings
none for the word keeps it; one that brings one replaces it.

Wherever a definition is shown (the card's back and Recall prompt, the word
sheet, Look up, a word tapped in a sentence, Learn, lists, new words, Fast
review, Unlock next), one the model wrote has a small **AI** pill beside it,
on every one of its senses (`AiPill`). Which words those are comes from one shared fetch (`lib/aidefs.ts`,
GET `define`, public), not from each API. Tapped, the pill says "Written by
AI" and, for the owner, offers Undo (POST `define` with `undo`): the word has
no definition again (nor its reading, if the model gave that too, marked
`aiPinyin`), and can be written afresh. Inside something already tappable
(a list row, Fast review's cards, a tooltip) the pill is only a label.

## Stuck words

Asked for by the owner in October 2026: a section on Today for words got
wrong again and again, with an AI rescue "to get the word out of forgotten
land" (`app/api/chongfuxi/rescue.ts`, route `rescue`,
`components/Rescue.tsx`). Choices the owner made: a rescue sheet (first
with a quiz, since replaced by a memory kit and a speed round: "the quiz
doesn't add much, I rly like the mnemonic"); the kit's hook shows on the
word's cards and the schedule stays FSRS's; card misses and sentence
trips both count.

- **Memory kits** (the owner reframed Words to revive: "would be useful
  for new words too"): Today's one button is "Memory kits", with how many
  new and stuck words (`StuckWords`), opening one screen with two sections:
  **New words**, the `IN_PLAY` words the Learn ladder takes next (part way
  up first, then the next to meet; `newWords`, sent as `fresh` with the
  list), each with whether it has a kit; then **Stuck words** by category
  as below. The speed round and the story take both (`kitWords`: the stuck
  ones, then the new). A word never answered gets a kit aimed at a first
  impression rather than a rescue. **Any word, on demand**: a word's page
  has a "Memory kit" button opening its kit over the page (`cf-kit-over`,
  back closing it), made for the owner on opening; that works for a word
  on a list, a name, or one only in sentences or the dictionary (the kit
  reads back with the dictionary's reading and meaning when there is no
  word row). Its hook only shows on cards, so a word not in the deck just
  keeps the kit.
- **Words to revive**, by category (`lib/revive.ts`, the owner's idea:
  "3 fails in a row is different from getting a word right a ton then
  failing it, which is different from failing it in context or on a
  recall"). A deck word, not suspended, whose latest result was wrong is
  placed by its last 15 results (its Read and Recall review rows with cause
  `answer`, a Forgot, or `tapped`, a lapse from being tapped in a forgotten
  sentence; each row's `before` strength), in the first that fits:
  **Mixed up** (2 of the last 6 wrong, and a partner word: a lookup naming
  just the two, 2 votes, unless both are parts of one longer word in it
  (`inOneWord`: three lookups about 不着痕迹 had 不 filed as mixed up with
  着), or each sentence forgotten with both tapped, 1;
  2 votes needed), **Can't produce** (Recall wrong 2 of its last 3, Read
  mostly right), **Breaks in context** (2+ trips in 30 days, Read mostly
  right), **Slipping** (2 of the last 3 wrong after 4 right in a row, or
  at 30+ days strength), **Won't stick** (3 wrong in a row), **Leech** (6+
  wrong in all). A word wrong once with none of these isn't listed: FSRS
  handles a single lapse. The thresholds are `REVIVE`, on Settings ›
  Algorithm. Today shows one "Words to revive" button with the count and
  the counts by category (the owner found the list there clutter); it opens
  the list, full screen (`StuckList`), by category, each word with the
  reason that placed it and its rescue's state (Rescue, Ready, Done, Missed
  again once a miss comes after the rescue was made); a word opens its
  rescue over the list, back returning to it.
- **The rescue** is aimed at the word's category (`FOCUS` in rescue.ts):
  Mixed up is all about telling it from its partner, whose meanings come
  with it; Can't produce is all production; Breaks in context works from
  the sentences it tripped; Slipping is a short refresher; Won't stick
  builds it from the ground up; a Leech gets a new angle (its characters,
  its origin) and may be called not worth it for now. The category and
  partner are kept with it. It is made when a word is opened, by the owner only (it
  costs money), once, then kept (`chongfuxi_rescue`); a miss after it was
  made marks it stale, and "Make it again" asks anew. One structured-output
  call at Look up's `MODEL` and `EFFORT` (never lower), given everything
  `wordPage()` knows: meanings, every answer, what was written after each
  Forgot, card notes, the sentences it tripped (with what was written),
  other words tapped in those sentences, its lookups (with each stored
  answer's summary, verdict and note), same-meaning and containing deck
  words, an earlier rescue's hook, each character's CC-CEDICT entries and
  traditional forms and the deck words sharing it, and up to 12 readable
  sentences with their ids. It gives a memory kit in the owner's order:
  1. **Hook**: how the characters add up to the meaning, each character
     in brackets after the English it stands for ("Put your mind down (下)
     and fix it (定), cut off (决) the wavering of the heart (心): you make
     up your mind for good."), true to what they mean here, no sound puns.
     It was a mnemonic; the owner found, of the whole kit, only the line
     saying how the characters make the meaning useful, and asked for it
     here.
  2. **Characters** as an upside-down tree (the owner's design;
     `CharTree`, `checkTree`): each character with its pinyin on top, its
     meaning here under it, then layers joining neighbouring runs into
     more natural phrases, grouped as the word groups in Chinese (下定 +
     决心), down to one plain English sentence for the whole word, with a
     bracket under each join. Positions count the word's characters; the
     check keeps a first layer of one node per character, drops a later
     layer that doesn't split the word into fewer runs each joining runs
     above, keeps at most `TREE_LAYERS` (4), and ends on the word's gloss
     when the model's last layer isn't one sentence. It replaced each
     character's formation, components and origin (Shuowen and so on),
     which the owner found of no use; each character's dictionary entries
     and traditional forms still go to the model, to keep the meanings true.
  3. **Sentences**: up to 3 of the owner's, by id only (their text comes
     from the store), and 2 new plain ones that must hold the word, each
     with a note.
  4. **Contrast**: 1 to 3 words it is mixed up with or could be, each with
     the difference and a pair of near-identical sentences, one with each
     word (dropped if either lacks its word).
  5. **Write your own** (the owner asked for it as its own section): a box
     for a sentence with the word, graded by the model at Look up's model
     and effort (`checkOwnSentence`, `POST {word, own}`; `checkAttempt`):
     ✓ Correct, ≈ Almost (understandable, a small error or unnatural) or
     ✗ Wrong, the fixed sentence when it differs, why (what exactly is
     wrong, or what makes the word fit) and the English. Every try is
     kept, newest first, up to 20 (`attempts`); a kit's single checked
     sentence from before reads back as its first try.
  `checkRescue(raw, facts)` refuses a kit missing any character or with no
  sentence holding the word. `RESCUE_VERSION` (5) is stored with it; an
  older one reads as `outdated` and stale, and is made again when the owner
  opens it.
- **Once made** (`done_at` is set with it), the hook shows on the word's
  Read and Recall card backs (`hook` on `SessionCard`, from `rescueHooks` in
  `dress`) until `RESCUE_CLEAR` (2) Goods in a row after it. Nothing here
  changes a schedule.
- **Speed round** (the owner's idea: "flipping through the cards really
  fast while saying it"), a button at the top of the list: every stuck word
  flipped full screen (`SpeedRound`, fed by `rescue?speed=1`, `speedWords`,
  with each hook). The word shows alone; after 2 s
  (`SPEED_REVEAL_MS`), or a tap, its reading, meaning and hook show and it
  is said aloud (the browser's zh-CN voice; "Hear it again"). Missed / Had
  it by button, swipe or arrow keys: a miss comes back 3 cards later
  (`SPEED_BACK`), a word is done at 2 right in a row (`SPEED_DONE`). It
  ends with the flips and minutes taken, and touches no schedule.
- **Today's story** (the owner's idea, first written by the app's model
  on demand; then one the owner's agent wrote each morning, `daily.ts`;
  now no screen of its own, a story being something Muse may put on its
  page as a passage): it was at the top of the Memory kits list, two short paragraphs
  using the day's words, each in a sentence that shows its meaning, the rest
  simple, with a Chinese title and an English translation under each
  paragraph shown on a tap. The words are marked and open their word pages;
  any it left out are named. Kept a story a day (`chongfuxi_daily_story`,
  made on first use); the latest is shown, dated, "by Muse", with a line
  when today's isn't written yet. `rescue?story=1` reads it.
- **The Muse tab** (the owner: "put all this Muse stuff in its own page
  with a button at the bottom"): a tab of its own between Cards and Look
  up (`tab=muse`), its icon a speech bubble with 思, and a red dot on it
  while anything from Muse is new (`useMuseNew`). The tab is the list that
  was the full-screen Muse reviews screen, opened from a button on Today
  (that button, `StuckWords`, is gone): `StuckList` without `onEnd` sits in
  the app under the header, and whatever opens from it (a page, an episode,
  a kit, the speed round, notes) takes the whole screen (`shell.setFocus`),
  back returning to the tab. Before that, **Muse reviews** (the owner
  reframed the screen around Muse; it was Memory kits). **Write it in
  Chinese** comes first (`ParagraphLead`: the latest paragraph's title and
  how its last try went; below), in the place Muse's daily page had
  ("Today's page", until the owner preferred the paragraphs: "replace
  today's page… make that the main one"), then **Watch** (see Getting
  ready to watch a drama), then one grouped list (`cf-muse-tools`):
  Muse's pages (all of them, today's too, with the New badge when one is
  new; it was Earlier pages), the speed round and Your notes; then New words and the stuck words' categories with no "Stuck
  words" heading over them (the owner had it taken out). Today's review,
  the story, Read and the weekly debrief had their own rows until the
  owner found too many Muse things made and too few used (on Oct 27, 2026
  that day's 39 cards had none answered, the day before's went ungraded,
  and one reading had been read but never retold); they are now things
  Muse may put on its page.
- **Write it in Chinese** (the owner: "an English paragraph using things
  I'm having trouble with and made me write the Chinese for it. It should
  make sense of course"; `components/Paragraph.tsx`, route `paragraph`,
  `app/api/chongfuxi/paragraph.ts`, owner only as it costs money): what
  leads the Muse tab, opening full screen. "Write me one"
  (then "New paragraph") has the app's model, at Look up's model and
  effort, write one coherent English paragraph of 3 to 6 sentences, an
  everyday situation, around up to `TARGETS` (5) trouble words, the most
  needed first (`troubleWords`): words missed in the latest
  `PAST_PARAGRAPHS` (5) paragraphs tried (said another way or left out,
  from each one's latest try), then the words to revive, worst first,
  then deck words forgotten in the last 30 days, the most often first;
  those of the last `REST_AFTER` (2) paragraphs wait while there are
  enough others, unless they were missed. Each is the natural Chinese for
  some words of it, the rest within the `KNOWN_SHOWN` (800) strongest
  deck words. **Tailored to what each word needs** (the owner asked for
  the paragraph to be aimed at what they need to work on): the writer is
  told, per word (`briefOf`), why it is trouble (its category and why,
  and/or how it was missed in a paragraph), the word it is taken for when
  mixed up (with that word's meaning), up to `NOTES_PER_WORD` (2) of the
  owner's notes written after forgetting it (90 days), and what they wrote
  in its place before; and up to `MISTAKES_SHOWN` (8) mistakes from those
  earlier paragraphs (wrote → should be: why, `recentMistakes`). The
  instructions aim each word's part at its trouble (mixed up: the English
  calls for this word and not the other, ideally with the other's meaning
  nearby; can't produce: unmistakable English; breaks in context: a full
  sentence in its usual collocations; slipping, won't stick, leech,
  forgotten: a vivid use in its commonest sense; missed before: the same
  kind of meaning again; notes: test exactly what was confused), and give
  one or two earlier mistakes another chance when it fits the story. The model gives a Chinese
  version and, for each trouble word it used, the English it translates;
  `checkParagraph` keeps a word only when it is in the Chinese and its
  English is copied exactly from the paragraph, and one using fewer than
  three (or all offered) is asked for once more. On screen those English
  parts are underlined, a tap giving the word's pinyin as a hint. The
  owner writes (or says, `recogniser` from Reading.tsx) the Chinese, kept
  as a draft on the device; Check grades it against the English (any
  natural way is right, not only the model's), as ✓ Correct, ≈ Almost or
  ✗ Not yet, with their text minimally fixed, up to 6 mistakes (struck →
  right, why), and each trouble word used, said another way ("you wrote
  发现") or left out (`checkTry`: a word not in the answer is never
  "used"). Tries kept on the paragraph (`chongfuxi_paragraph`, made on
  first use; newest first, 10). Once tried, or on "Stuck? Show one way
  to say it", one way to say it with the trouble words marked, and each
  word with its pinyin, meaning, the English it stood for and why it is
  trouble, opening its page. Earlier lists the last 20 with their latest
  grade. Nothing touches a schedule.
  **Muse writes them** (the owner: "I want muse to make the paragraph…
  and the ideal translation that I can view to compare", the on-the-spot
  checking kept): GET `/api/chongfuxi/agent/paragraph` (same token as the
  lists) gives `brief` (`MUSE_BRIEF`: what to write and how to aim it, as
  above), `trouble` (the first `TROUBLE_SHOWN` (15) trouble words with
  why, partner, notes and what was written before), `mistakes`, `known`,
  `recent` (the last 8 paragraphs with every graded try), `written` and
  `left`; POST `{ title, note?, sentences: [{ en, zh, note? }], targets:
  [{ word, en, why? }], model? }` (`writeMuseParagraph`) keeps one as
  Muse's (`by = 'muse'`; columns `by`, `sentences`, `note` added to
  `chongfuxi_paragraph`): 2 to 8 sentences, each its English and Muse's
  ideal Chinese with an optional note on why it is said so; each target
  a deck word in the Chinese with its English copied from the paragraph
  (its reading and meaning from the deck, why from the trouble words
  unless Muse gives one), the rest named back in `dropped`; refused with
  no target, and past `MUSE_A_DAY` (5) in 24 hours. On screen: "by
  Muse", a New badge on the lead and in Earlier until opened on the
  device (`paragraph:<id>` in `lib/museSeen.ts`; it lights the Muse
  tab's dot too), and once tried (or on "Stuck? Show Muse's
  translation") **Muse's translation** a sentence at a time, the English
  small above each ideal Chinese with the trouble words marked and Muse's
  note under it, with Muse's line on what the paragraph aims at above
  them (only then, since it names the words). The grader is given Muse's
  notes with the reference. "Write one now" (the app's model, as before)
  stays for a day Muse hasn't written one. Tested on a local Postgres and
  in the browser with a stand-in model; not yet run with Muse or the real
  model.
- **New from Muse** (the owner asked for a little badge): a "New" pill
  (`NewBadge`) after the title of whatever Muse added or changed since it
  was last opened on this device: the latest page (by its `at`, key
  `page:<at>`), Your notes (an answer newer than the last opening, from
  `lastAnswer` on the notes route), an episode (its `updatedAt`: new
  subtitles, a prep or line notes, `notes_at`). The Muse tab has a dot
  when anything inside is new. What was opened is kept
  per device in localStorage (`lib/museSeen.ts`, key `cfx-muse-seen`),
  marked as each is opened; with no storage everything reads as new.
- Settings › Algorithm has the Rescue group.

## Synonyms: words with the same English

Asked for by the owner in October 2026: every word tied to the others that
share an English entry (经历, 经验, 阅历 by "experience"), and a page to
explore how they differ. The owner chose groups of their own words with the
dictionary's shown greyed after them, a dedicated AI comparison, and a place in Cards.

- **English keys** (`lib/synonyms.ts`, `senseKeys`): each CC-CEDICT sense
  (the owner's own Pleco definition left out) is cut on ; , / into keys,
  with "to", articles, sb/sth, parentheticals, CL: notes and a trailing
  preposition dropped and a light plural stem ("to experience for oneself"
  → experience; "to become aware of" → become aware). Pointer senses (see,
  variant of, used in, classifier for, surname) and keys of more than three
  words or too common (be, thing, kind) give none. Each key keeps how early
  its sense comes in the word's entry. Kept in `chongfuxi_gloss_key` for
  the deck and list words, made again (`ensureKeys`) when a digest of those
  words and their definitions, or `KEY_VERSION`, changes
  (`chongfuxi_gloss_meta`).
- **A group** is a key shared by two or more deck words with it among the
  first three senses of their entries, and by no more than `MAX_GROUP` (40)
  words in all; keys with exactly the same words are one group, named by
  the nearest the top ("become aware · detect"). Cards › Synonyms lists
  them, those that trip the owner most first: Forgots on their words in 90
  days, plus 3 for each sentence forgotten with two of them tapped; found by
  English (a key starting with it) or by a word in them. A search also
  looks in the dictionary (the owner asked to search beyond their words):
  a Chinese word, theirs or not, gives the groups of its dictionary keys,
  and English the group of its key, each with the owner's words for it and
  the dictionary's (greyed), labelled "dictionary" when fewer than two of
  its words are in the deck; such a group's page shows the dictionary's
  words (the AI comparison still needs two of the owner's).
- **A group's page** (`SynonymPageHost`, over everything like a word page,
  `syn=` in the address; a word page opened from it lies on top, and one
  opened before is closed first): what the owner has mixed up between them,
  then each word side by side: pinyin, HSK, the shared sense marked and its
  others, what each character brings, the words right before and after it
  in the owner's sentences, one readable sentence, and the owner's record
  (strength, Forgots, sentences it is in). After them, always (the owner
  wanted them shown, not behind a toggle) and greyed, the dictionary's other
  words for the key, up to 30 (whole words, not single characters; from an
  index of every CC-CEDICT entry made on first use).
- **How they differ** (owner only, it costs money; `compareGroup`): one
  structured call at Look up's model and effort, given each word's senses,
  neighbours and record, the sentences forgotten with two of them tapped,
  and up to four readable sentences each. It gives a summary, a table of 2
  to 5 dimensions, each word's core, when to use it and an example,
  pitfalls, and a "which one fits" quiz. `checkCompare` keeps table cells
  and words only for the group's words, examples only when they use their
  word, and quiz items only on given sentences holding the answer with all
  options from the group (the app blanks the sentence). Kept per key
  (`chongfuxi_synonym_compare`), stale once the group's words change.
- **A word's page** lists its keys that make groups ("Same English"), each
  opening its group.
- **On a word card's back** (Read and Recall), once its group has been
  compared: "Not to mix up", the word's core and those of up to two
  group-mates, the ones it was mixed up with first, with Compare › opening
  the group over the session (`contrast` on `SessionCard`, from
  `contrastsFor`). The owner chose this of the ideas for using the groups.

## Mix-ups: a map of words taken for each other

Asked for by the owner in October 2026: "based on words I mix up with other
words when failing a card and adding why… a visualized map of words I often
confuse together". Cards › **Similar** › Mix-ups (it was a fifth side, Mix-ups,
beside Synonyms; the owner found five tabs cluttered, so the two share one
side, Similar, with a pair of pills inside, Mix-ups and Same English, the
latter being Synonyms as before; each keeps its address, `cards=mixups` and
`cards=synonyms`, and Similar reopens on the one open last),
`components/Mixups.tsx`, route `mixups` (readable by anyone, like the
notes), `app/api/chongfuxi/mixups.ts`. No model, only what is kept:

- **Pairs** (`mixupMap`): each note written after a Forgot (`allNotes` in
  notes.ts, up to 2000) joins a word card's word with each word the note
  names (`namedIn`) and the partner Muse gave answering it; a sentence
  card's note joins the words it names with each other. A lookup naming
  just two corpus words (`lookupWords`), not both inside one word asked
  about (`inOneWord`), joins those two. A note weighs 2, a lookup 1
  (`MIXUP_WEIGHT`); each pair keeps up to 6 of each, newest first, with
  Muse's difference when the note was answered. A word inside the other
  (发 / 发现) is never a pair.
- **Clusters**: words joined directly or through others, strongest first
  (at most 60). Each word with its pinyin, meaning, standing (deck, list,
  or only the dictionary) and misses in 90 days.
- **On screen**: a cluster of three or more words is a small network in an
  SVG (`layout`: a force layout seeded on a circle in a fixed order, so it
  is drawn the same each time, fitted to the box): a circle per word, blue
  in the deck, plain on a list, dashed only in the dictionary, larger for
  more misses, pinyin under it; a line per pair, Recall violet for notes,
  grey dashed for lookup only, thicker the more often. A tap on a word
  lights its lines and lists the words it was taken for (notes and
  lookups counted), each opening the pair; a tap on a line (a wide unseen
  line takes the finger) shows the two words (each opening its word page)
  and why: each note with its card, the sentence, what was written and
  Muse's difference, then the lookups. A pair on its own is a row under
  "Pairs": the two words with the line between, opening the same.
- Nothing is empty for long: with no pair yet it says how to make one
  (swipe Forgot up and say which word it was taken for).
- **Synonyms, faint** (the owner: "add other nodes… other synonyms based
  on English slug but have them super greyed out"): each mixed-up word
  brings up to `SYNONYMS_PER_WORD` (3) words sharing an English key with
  it near the top of both entries (Synonyms' `chongfuxi_gloss_key`, rank
  within `NEAR_TOP`; keys shared by more than `SYNONYM_KEY_MAX` (12) words
  left out; deck words first; a word inside the other never), `synonymsOf`
  in mixups.ts. One not mixed up with anything joins the cluster of the
  first word it is a synonym of (`synonym: true` on the node); one already
  in the cluster gets only a line (`key` on the edge, weight 0) where no
  mix-up joins the two; a word mixed up in another cluster stays there, so
  synonyms never join clusters. Drawn smaller, dashed, at about a quarter
  opacity, no pinyin, with dotted lines; the force layout pulls them half
  as hard and a little further out, so the mix-ups keep the map's shape.
  A tap on one lists "Same English" (dimmer, under "Mixed up with"); a
  tap on its line says "Not mixed up yet: both mean “sense”" with
  Compare › opening that Synonyms group. A pair with synonyms is drawn as
  a network; only bare pairs stay rows.

## Level: a CEFR estimate, tiers and milestones

Asked for by the owner in December 2026: "a tiering system that shows my
general Mandarin level with milestones. It should estimate a CEFR level (A1
to C2) and also give each tier and milestone our own quirky names, all based
on the vocab I know in the app". A page in the header's menu, Level
(`tab=level`, `components/LevelPanel.tsx`, its icon steps with 级; 级 was
added to the WenKai glyphs in the layout), readable by anyone like Stats,
milestone dates the owner's only. The tiers and the rules are in
`lib/level.ts`, the counts in `app/api/chongfuxi/level.ts` (route `level`).

- **Known** is a deck word not suspended (names left out), as everywhere.
  **Solid** is one whose Read card is `SOLID_DAYS` (21) stable, shown
  beside it.
- **The yardstick is HSK 3.0** (Pleco's "HSK 3.0/Level N" lists): each
  word counted once, at its lowest level, total over deck and listed rows.
  Its cumulative sizes (500 / 1,272 / 2,245 / 3,245 / 4,316 / 5,456 /
  11,092) set the tiers' word counts, and the usual CEFR alignment, which
  is not official, sets the bands: HSK 1 A1, 2 A2, 3–4 B1, 5 B2, 6 C1,
  7–9 C2, with Pre-A1 below.
- **Placed by the lower of two** (`place`): the count of words against
  each tier's `words`, and the core: a tier holds only once `CORE_SHARE`
  (85%) of HSK 3.0's words at levels 1 to the tier's `core` are known,
  for it and every tier under it. So 3,000 words from dramas without the
  everyday core doesn't read as B1. With no HSK lists the count alone
  places it. When the core holds it back, the page says what the count
  alone would give, the share and how many more words reach the bar
  (`need`), and the 12 commonest missing core words (wordfreq), each
  opening its page.
- **Names follow a chicken, egg to phoenix**, for 笨鸡 (Benji): bands 蛋
  Egg (Pre-A1), 小鸡 Chick (A1), 半大鸡 Pullet (A2), 大公鸡 Rooster (B1),
  斗鸡 Fighting Rooster (B2), 金鸡 Golden Rooster (C1), 凤凰 Phoenix (C2);
  21 tiers, three a band, from 生鸡蛋 Raw Egg and 茶叶蛋 Tea Egg through 走地鸡
  Free-Ranger, 打鸣 First Crow, 闻鸡起舞 Dawn Drillmaster, 鹤立鸡群 Crane Among
  Chickens and 山鸡变凤凰 Pheasant to Phoenix to 凤毛麟角 Rare as Phoenix
  Feathers, each with its pinyin and a line (`TIERS`, `BANDS`, each band
  with what it means one can do).
- **Milestones** (`COUNT_MILESTONES`, `CORE_MILESTONES`): counts of words
  named for number puns and sayings (100 一百分 Full Marks, 250 二百五, 520
  我爱你, 666 六六六, 1000 千里之行, 1314 一生一世, 2000 千锤百炼, 3000 弱水三千,
  5000 上下五千年, 8888 发发发发, 10000 万事如意), and HSK 3.0's core up to
  each level held (一级棒, 二话不说, 三生有幸, 四平八稳, 五体投地, 六六大顺, 九九归一
  for 7–9; only for a level the lists have words at, `coreHeld`).
- **Kept as milestones** (kinds `tier`, `count`, `core` in
  `chongfuxi_milestone`, beside lists and episodes): after every addition
  (`levelMilestones` from `addWords`, first among the addition's
  milestones, with its words) and when the owner opens the page (words
  learnt or suspended elsewhere move it too). They show on Today's sheet
  like the others (`MilestoneRow`: the CEFR, the count or the HSK level on
  the round, a core's in its cover colour), and an undone addition takes
  them with it. The first time it runs (no `tier:0`, kept as the mark),
  everything already reached is kept seen and `earlier`, so Today doesn't
  open on twenty at once, and the milestone list leaves those out.
- **The page**: the tier (CEFR badge with its step in the band, the
  Chinese name large, pinyin, English, its line, the band's can-do), words
  known and solid, a bar to the next tier (amber when it is the core, not
  the count, that's short); the held-back card; the ladder, every band and
  tier, reached ones dated (✓ for those reached before it was measured);
  HSK 3.0's levels as bars in their cover colours with the 85% mark; the
  milestones as tiles, reached ones solid; a footnote saying it is an
  estimate from words alone. Settings › Algorithm has a Level group.
- Tested on a local Postgres (`pgt/level.mts`: placement and the gate,
  suspended words left out, each word at its lowest level, the first run
  kept seen, a tier reached by an addition kept unseen with its words,
  Undo dropping it, held back with its missing words) and in the browser
  with stubbed replies at 360px, light and dark, from the menu, after a
  reload, with no sideways scroll.

## Topics: fluency by subject

Asked for by the owner in December 2026: "track fluency for sub topics,
ultra specific… all the really common words at the top level, and getting
more and more ultra specific, with a nice way to view and explore the
topic", and then "how do we know topics are exhaustive? It needs to be a
real life accurate [measure] about my fluency on that topic". Mockup:
https://claude.ai/artifact/DeuzxCG5gr2ZA357XALcmi. Agreed in three stages;
**stage 1 is built**:

1. Topics and their words, in Cards (below).
2. Real texts on the subject (the owner's sentences, episodes, web pages
   Muse finds): coverage, a topic "settled" once texts held back add under
   1% new words, and "Costing you most" ranked by those texts.
3. Checks: a passage to follow and a prompt to say something, for a tested
   figure beside the predicted one, and milestones.

- **Where**: Cards › Lists, a "Word lists | Topics" pair of pills like
  Similar's (a fifth side would bring back the clutter the owner found);
  `cards=topics`, `topic=` the topic, `node=` the subtopic open, so a reload
  comes back. Back goes up a level, then out to the topics (`BackStep`s put
  on once the topic is in, so after a reload they lie above Cards' own).
  `components/TopicsPanel.tsx`.
- **A topic** is a tree (医疗 Health › 症状 Symptoms › 呼吸道 Respiratory),
  each node with its words in four tiers: Core, Everyday, Deep, Specialist
  (`lib/topics.ts`). Built by the model at Look up's `MODEL` and `EFFORT`
  (never lower; owner only, it costs money): "Track a topic" asks for the
  root and its first level of subtopics; "+ Grow a level" on any node asks
  for the level under it, the model told the path, the node's words and its
  existing subtopics so it adds rather than repeats (`buildTopic`,
  `growNode` in `app/api/chongfuxi/topics.ts`; up to `KIDS_MAX` (8)
  subtopics a level, `NODE_WORDS_MAX` (60) words a node, `DEPTH_MAX` (4)).
  The prompt asks for exhaustive coverage of what people actually say about
  the subject, no names, no generic words.
- **Checked against the dictionary**: a word stays only if it is Han and a
  CC-CEDICT headword (`checkWords`); the rest are dropped.
- **A word's tier** is between the model's and its frequency's, nearer the
  commoner: `floor((model + byFrequency) / 2)` (`tierOf`). By frequency
  (`tierByFrequency`): 2,000+ uses per billion Core, 200+ Everyday, 20+
  Deep, else Specialist (`FREQ_BANDS`). Neither alone will do: the list
  splits phrases (流鼻涕 reads as rare), and the model's "core" drifts.
  Frequencies from wordfreq (`chongfuxi/data/frequency.txt`, 85k CC-CEDICT
  headwords, `scripts/build-frequency.py`; `frequencyOf` in
  `app/api/chongfuxi/frequency.ts`).
- **Fluency, two figures**: Understand (the word's Read card at least
  `SOLID_DAYS` (21) stable, as Stats calls a card mature) and Say (its
  Recall card too). Each is the share of the node's words weighted by tier
  (`TIER_WEIGHTS`: Core 8, Everyday 4, Deep 2, Specialist 1; `weightOf`), so
  it reads as how much of real talk on the subject would be followed; within
  a tier it is a plain share. It was weighted by each word's uses per billion
  in all Chinese, but a word common outside the topic swamped it: on 节奏与节拍
  (rhythm and meter) the owner knew only 速度, and it read 80% (now 13%). A node's figures
  cover its whole subtree, each word once at its commonest tier; a tier
  with no words is null ("–"), not 0%. Standing per word (`standingOf`):
  not yet (not in the deck), learning, understand, can say.
- **Screens**: the topics, each with an Understand and a Say ring and a bar
  per tier; a topic or subtopic's page: the path back, its figures, what is
  under it as a **Tree** or a **Map** (a pair of pills, the choice kept on
  the device, `cfx-topic-view`; Tree first, the owner: "I wanna see the
  depth levels as a tree"), shaded by Understand or Say: 98%+ green, 90–98
  blue, 75–90 pale blue, under 75 amber. The tree (`TreeView`) nests every
  subtopic under its parent with a guide line, each row its name, its
  figure and a strip of its four tiers, Core to Specialist; a chevron folds
  a branch, the name opens it. The map is a sunburst (two rings,
  subtopics then theirs; a tap opens a slice). A slice is labelled with
  the short name (`shortName`: the first of two joined with 与 和 及 、,
  节奏与节拍 → 节奏), as large as fits the slice, and left bare rather than
  cut with "…" (the owner found the cut names ugly); the prompt asks for
  subtopic names of 2 to 4 characters, never two joined. **Costing you most** (the commonest missing
  words in its subtree, up to `COSTLY_SHOWN` (8), each with + Deck:
  `word` POST `{ word, action: "add" }`, the same addition as a word page's),
  its own words by tier as chips coloured by standing (violet can say, blue
  understand, outlined learning, dashed not yet; each opening its word
  page), **Deeper** (its subtopics with both figures) with + Grow a level,
  and Remove (the node and everything under it; cards stay).
- **A word's meaning in a topic** (`topicGloss`, `contextOf` in
  `lib/topics.ts`): the dictionary sense that matches the topic, not the
  word's first (the owner saw 小节 as "a minor matter; trivia" under rhythm
  and meter, not "bar (music)"). Every CC-CEDICT sense of the word, split at
  "; " (速度's one line holds "speed; rate; velocity; (music) tempo"),
  scores a point for each word it shares with the English names of the
  tree's nodes (musical → music, notes → note; "and", "the" and the like
  left out); the best is shown, a second only if it matches as well; none
  matching, the word's usual meaning. No model. A word row with no meaning
  of its own (a list word, 节奏, which showed none) takes the dictionary's.
- **Ideas** (the owner: "have suggested topics for me to build"): under
  the field on Topics' home, chips of topics to build (`IDEAS`), what the
  owner plays, codes and watches first (爵士乐, 和声, 乐器, 编程, 追剧,
  坐飞机), then everyday life; eight shown, "N more" for the rest, those
  already built (by Chinese or English name) left out. A tap builds it at
  once, asked as "爵士乐 (Jazz)".
- **Storage** (made on first use): `chongfuxi_topic` (a node: parent, root,
  titles, depth, order) and `chongfuxi_topic_word` (node, word, tier, the
  model's tier, uses per billion). Route `topics`: GET the topics, or
  `?id=` one as a tree with figures (`listTopics`, `topicTree`; readable
  like the lists); POST, owner only, `{ topic }` builds, `{ grow: id }`
  grows, `{ remove: id }` removes. A model error answers 502.
- **Honest about what it is**: the page says the figures are predicted from
  the word list, and that measuring on real texts and checks come next.
- Tested against a local Postgres with a stand-in model (invalid words
  dropped, tiers blended, standings from cards, growing, subtree figures,
  removal leaving nothing behind) and in the browser with stubbed replies,
  at 360px, light and dark. Not yet run with the real model.

## The owner's corpus

From `flashbackup-2610131958.pqb` (35,974 cards), with `hsk1-4 sentences`
ignored (every one of its cards is also in the 18k deck):

- 3,046 deck words: 1,924 the owner's own, 1,122 more that Pleco has a score
  for. 2,999 have a CC-CEDICT definition. 12,246 further words are `listed`
  (in an HSK or textbook list, not learnt).
- 39,284 sentences. From Pleco: 18k HSK Sentences (18,824) and "Pleco", the
  owner's own cards (291). From the Anki deck "Leiming's Ultimate Chinese"
  (20,169 kept, sentences only): Neri (films and shows), Spoonfed, Domino
  Sentences, HSK Sentences, and the example sentences carried by its vocabulary
  and character notes ("HSK examples", "Domino examples", "Ultimate Characters
  examples"). 14,589 readable, 9,101 one word away.
- Left out, at the owner's request: `HSK课文` (textbook passages with no
  translations; role `ignore`), the long entries of word lists (NPCR,
  HSK标准教程, 成语), and 15 unstudied dictionary entries among his own cards.
- Every seeded card is due at once (3,037 word cards, 166 sentences), with no
  daily cap, by the owner's choice: he wants to go through them all.
- 985 deck words appear in no readable sentence yet and are shown alone.

## Review rules

Agreed with the owner unless marked *(reading)*, which are choices made where
the design was silent and are still to be confirmed.

- **Queue**: due word cards, due sentence cards and new sentences, mixed
  two words to a sentence with a new sentence every fourth card. Most
  overdue first. New sentences have no daily limit (there was one, 10 a day,
  until the owner asked for the whole pool): they come one for every three
  cards due, none once nothing is due. Then the end of the session offers
  "Keep going with new sentences", and from there they are all new ones
  (`more` on `session`); on a day with nothing due, Today's button starts
  there ("Read new sentences"). Today counts only what is due.
- **Same word never twice in a day**: a word answered today, or lapsed today,
  holds back its other cards until tomorrow.
- **Read**: the word with one readable sentence under it, rotating each review
  through twelve of its sentences of five characters or more: those several
  decks share first, then those nearest nine characters, labelled proverbs
  (【谚】) last. Shorter ones (我哥哥。) are used only when the word has nothing
  longer. Sentences where the word is only part of a longer
  CC-CEDICT headword around it (手 in 住手, 日 in 周日, 即 in 立即) are left
  out while it has any of its own, since they show the compound, not the
  word (`contextFit`; the decks' word breaks often split compounds, so
  tokens alone can't say). They used to come after the rest, but a word
  with few sentences of its own reached them in its turns: the owner got
  我们要他立即离开 on 即's card. Learn picks its sentences the same way. A word with no readable sentence of its own at all
  (县, only ever met in 县城 and 县长) is shown in one where it is part of a
  longer word, the word marked in it, rather than alone: the owner found
  sentences for it in Look up while its card showed none. Back: pinyin, every
  definition, and the translation right under the sentence (the owner
  wanted it closer than the foot of the back). A word with no saved pinyin shows its
  dictionary entry's (`shownPinyin`).
- **Tapping a word in a sentence**, on any card once the answer is shown,
  opens a small popup with its pinyin and a short meaning (`SentenceText` in
  `components/shared.tsx`); a tap anywhere else closes it. Never on the
  front, where it would be a free hint, and never shown unasked: the owner
  tried pinyin over every word and preferred it on demand. Words looked up
  on a sentence card's back come already ticked in "which words tripped
  you" after Forgot. Readings (`lib/readings.ts`, sent as `looks` with the sentence):
  the decks' pinyin is never used. A particle takes its reading in running
  text (了 le, 得 de, 着 zhe, 还 hái, 都 dōu: `RUNNING_READINGS`), then the
  word's own row, then CC-CEDICT (`dictEntry` in
  `app/api/chongfuxi/headwords.ts`; a lone character takes the reading most
  of its compounds use, since the dictionary lists 跑 páo before pǎo), then
  the pieces a word splits into (孩子们).
- **Which meaning is shown** where one has room (a Recall prompt, a tile's
  gloss, a word tapped in a sentence, Learn; `lib/senses.ts`): a character
  often has several CC-CEDICT entries, one per reading or traditional form,
  in no useful order. The entry shown is the one read as the word is read
  (几 jǐ "how many", not jī "small table"), not a name's, sharing a meaning
  with the owner's own Pleco definition (咸 "salty", not "all"), not
  marginal (an onomatopoeia, classical, old, a variant, "used in"); where
  that still ties, the one the word's sentences are about, by their
  translations, if the vote is clear (只 zhī "classifier for birds", not
  "grain that has begun to ripen"). The vote is stored as the order of
  `chongfuxi_word.defs` (`app/api/chongfuxi/defs.ts`, on adding words, after
  an import, and `scripts/order-defs.ts` for all). Within the entry, senses
  the card's sentence shares a word with come first (米 "meter" under
  跑完了1000米, 本 "classifier for books" under 那本书), then those the
  owner's own definition does. Reported by the owner as bugs #2–#6 and #8.
- **Recall** (kind `produce`): appears after the first Got it on Read. The
  definition, and the sentence with the word blanked; a sentence that writes
  one of the word's characters again (月 in 下个月是二月) gives the blank away
  and comes after all the rest. Back lists other deck
  words with the same meaning. Starts a step lower: half the stability. When the
  meaning it asks with is the wrong one (the owner's ask, in place of
  splitting meanings), "Wrong meaning?" on its back opens every sense of the
  word as chips, by entry with each other reading named, those it asks with
  filled (`PromptPicker`); a tap adds or takes one away, saved at once
  (route `prompt`, `setPrompt`: only the word's own senses, in its order, at
  most 6; none goes back to the automatic ones, Reset). Kept per card in
  `chongfuxi_card_prompt` (made on first use) and sent as `prompt` on the
  card; its back then shows the chosen meaning's reading (调 asked as "to
  adjust" is tiáo), and the same-meaning words follow the chosen senses.
  **Which word it wants** (December 2026; the owner said 面临 for 面对's
  "to face; to confront": "not wrong but that's not what this card is").
  Under the prompt, on front and back, "not 面临 正视": up to `NOT_THESE`
  (4) deck words the English could also mean, struck through
  (`notThese` on the card, `notTheseFor` in `saidinstead.ts`): first the
  words said instead of this one, or this one instead of them, newest
  first; then deck words sharing one of the prompt's English keys at
  `NEAR_TOP` in their entries (Synonyms' `chongfuxi_gloss_key`, keys of
  more than 12 words left out, a verb key only with a verb so "to face"
  doesn't bring 脸, a word inside the other never). **I said another
  word** on the back (owner) lists those, the same-meaning words and up
  to 8 more synonyms (`mightSay`) as chips, with a field for one not
  offered: a tap keeps the pair (`chongfuxi_said_instead`, made on first
  use; route `said` POST `{ cardId, said, remove? }`, `recordSaid`: Han,
  up to 12 characters, not the card's own word), both ways, so each card
  names the other from then on, any number of them; a picked chip tapped
  again takes it back. Then "Pass this card for now" moves on with no
  answer (it stays due and comes back naming them), or Forgot / Got it as
  usual. Asked about at the same time: a card recalling every synonym of a
  meaning at once; not built (one answer would move several words'
  schedules at once; Synonyms' "which one fits" quiz covers telling them
  apart).
- **Meanings** (taken out): a meaning on the back of a Read card could be
  tapped to give it its own card under the same word, and merged back
  later. The owner wasn't using it, so the card back lists meanings as
  plain text again, and every meaning split before was folded back as Merge
  would (`foldSplits`, from `getSummary` once per server start: its cards
  suspended, history kept, `chongfuxi_meaning.merged` set). The tables,
  routes and the meaning card's drawing stay, unused.
- **Sentence**: its back has each word's reading over it (the owner's ask;
  `pinyin` on `SentenceText`, from the sentence's `looks`; the front never),
  each word still tappable for its meaning. The readings are hidden from
  screen readers (`aria-hidden`), here and over a sentence's page: Pleco's
  screen reader, which the owner uses over the app, read the pinyin between
  the characters ("mùqián 目前，wǒ 我…") and couldn't look the words up; it
  now gets the sentence alone. 停 on its back suspends that
  sentence card at once, no question (`suspendSentence` in `suspended.ts`,
  `sentence` POST `{id, action}`), with Bring back under the next card and on
  the sentence's page. The mark is kept in `chongfuxi_sentence_suspended`
  (made on first use), since a sentence card is also suspended while locked
  and woken as it unlocks: `recomputeUnlocks` leaves marked ones asleep.
  Retires after two clean reads on different days. Forgot → tap
  the words that tripped you → those words' Read cards lapse. **Fix the words** (the owner met 乱翻 cut into 乱 +
  翻 and couldn't tap the word that tripped them): under those chips, and
  on a sentence's page, the owner can split the sentence anew
  (`SplitEditor`): the words as pieces, + between two joins them, a tap on
  one of two or more characters cuts it into its characters; Save sends
  the new split (`sentence` POST `{id, action: "split", words}`,
  `resplitSentence` in `resplit.ts`: the same characters in the same order,
  each word 1 to 12 characters), which replaces the sentence's tokens (an
  import writes them once and never again, so the edit stays), is logged
  with the split before it (`chongfuxi_split_edit`, made on first use), and
  is followed by `recomputeUnlocks`. A joined word that isn't known locks
  the sentence as any unknown word does, and the editor says so with the
  word linking to its page (where it can be added). The tripped chips and
  the readings on the card follow the new split at once. A tapped compound
  not in the deck (孩子们) passes the lapse to the deck words inside it,
  unless it is a dictionary word to learn whole (支出; see Unlock rules,
  Words learnt whole): then no card lapses and its sentences lock.
- **Heard aloud** (December 2026; the owner: "add audio support for
  sentence cards. Natural voice saying them"): a round ▶ in Sentence green
  beside the translation on a sentence card's back (never the front, where
  it would read the card for you) and on a sentence's page (`SpeakButton` in
  `shared.tsx`); tapped again while it speaks, it stops. The sentence is
  said by Google Cloud Text-to-Speech's Mandarin Chirp 3 HD voice
  (`app/api/chongfuxi/tts.ts`, route `audio`, GET `?sentence=<id>`, owner
  only, as a first hearing costs money): by id, so only the corpus's own
  text is ever sent, once per sentence and voice, the MP3 kept in
  `chongfuxi_audio` (made on first use; a failure isn't kept), so every
  later hearing is free. The client (`lib/speak.ts`) fetches a sentence
  card's recording while its front is read, so ▶ plays at once, and keeps
  the last 40 as blobs. With no key set (503), offline, signed out or on
  any failure, the phone's own zh-CN voice says it instead (`say`, the
  voice the speed round and drills already used). Config:
  `CHONGFUXI_TTS_KEY` (a Google Cloud API key with the Text-to-Speech API
  enabled; `GOOGLE_TTS_API_KEY` also read), `CHONGFUXI_TTS_VOICE` (default
  `cmn-CN-Chirp3-HD-Aoede`; any Cloud TTS voice name, its language taken
  from it; a new voice is asked anew) and `CHONGFUXI_TTS_RATE` (0.5 to 2).
  About 15 characters a sentence: all 39k would be about 600k characters.
  Tested with Google stood in for (`pgt/tts1.mts`: caching, a second voice,
  the rate, no key, a service error, by id) and in the browser at 360px,
  light and dark, both with a recording and with the phone's voice; not
  yet with a real key.
- **Forgetting a word** brings back the sentence it was shown in, if retired,
  and one other retired sentence that has it.
- **Passing a sentence** counts an exposure for its words and moves no word's
  schedule.
- **New sentences**: each goes by a word, the one that just unlocked it,
  else the deck word in it that most needs it (below), and words take turns:
  one each before any gets a second, a word's just-unlocked ones first
  among its own (newest first), and at most `NEW_PER_WORD` (2) a study day
  for a word, counting its new sentences first read today; the rest wait
  for the days after. Those a word just unlocked used to all come first, a
  dozen in a row for a word just learnt (the owner: "a lot of sentences
  testing the same newish word"). Picking the word: the ones that test the words that need it, at the owner's request ("choose
  the ones that test the right words but have the whole pool available"):
  each sentence goes by the deck word that most needs it (one due today or
  just forgotten, relearning, first; a word still waiting for Learn last),
  then the weakest (a Read card new here and unscored in Pleco first, then
  the lowest stability, Pleco's score for a card not yet answered here),
  dealt round-robin so each weak word gets one sentence before any gets a
  second. A word never yet read in a sentence breaks ties; past that a fixed
  shuffle (by hash of the sentence), so sources and lengths are mixed.
  Shortest first put every three-character scrap at the front.
- **Receipt**: every answer comes back with what it changed, drawn under the
  next card as figures, not prose: a meter from the wait the card had to the
  one it has now (log scale, full at two years), then a row of chips: how much
  longer or shorter, the odds it was remembered when answered, FSRS difficulty
  and which way it moved, a Recall card opened, clean reads as pips, lapsed
  words, words read in context, sentences brought back, Got its in a row. The
  chips wrap onto as many lines as they need, all in view (the owner's
  choice over a sideways scroll that hid the last ones). `submitReview` returns the
  detail; nothing reads it back later. **A sentence forgotten with words
  tapped** has a row under its meter for each word that lapsed (up to
  `WORD_ROWS`, 4; more as a chip): the word in Forgot's red, its Read
  card's meter from the wait it had to the one it has now, and both
  waits, every row on the same columns as the sentence's so the bars
  compare (the owner asked to see how the tapped words moved; they were
  two "lapsed, 2d" chips); a word learnt whole has no bar, just what it
  locks (see Unlock rules). **Drawn at once** (`pendingReceipt`): the
  moment an answer is given, the receipt shows from the card's own
  `intervals` ("→ 1d") with the tapped words "lapsing…", and the server's
  replaces it when it comes (only its own: a later answer's is left
  alone). The owner didn't see the bar after a sentence with tapped
  words, the answer the server takes longest over, so it likely came only
  as the next card was answered. **It never stays "lapsing…"** (the
  owner's receipt did, after a sentence forgotten with 开除 tapped):
  dealing more cards sends the outbox first, and that sent the answer
  still on its way for its receipt; the receipt's own request then came
  back a duplicate, with no figures, and nothing replaced the pending
  receipt. Now the session holds its answer while it sends it
  (`outbox.hold` / `release`; `flush` leaves held ones alone), the send
  gives up after `ANSWER_LIMIT_MS` (20 s), and a receipt whose answer
  couldn't go says "Saved on this phone · it goes when the connection is
  back" (its words "lapses once sent"), turning to "Sent" once the outbox
  has sent it (`waiting`, `sent` on the receipt; batch replies carry no
  figures). A duplicate also reads "Sent".
- **One screen**: Today and a session never scroll the page on a phone. Today
  closes up below 940px of height; a session is exactly `100dvh` and a card
  with more on it than fits scrolls inside itself. The word on a card is always
  one line, sized to its length.
- **Undo**: the receipt has Undo for the last answer. It puts back every card
  the answer moved (each answer stores them as they were, in
  `effects.prior`), removes a Recall card it opened, takes back the reading it
  counted, and deletes the answer and its lapse rows: the one place a review
  row is removed. Only the latest answer; older ones are refused. The
  card comes back as it was left, answer showing, to be answered again
  (the owner asked; it used to come back face down). A Learn step dealt
  right after that answer is put away untaken (`ladder.setAside`) and dealt
  again once the card is answered (bug #16: it covered the card, so Undo
  seemed to do nothing).
- **Looking back**: once a session has answers, a button by the progress bar
  (a card with a tick and the count), and Look back on the done screen, open
  the session's answers, newest first (`components/Reviewed.tsx`): each a
  row (got it or forgot as the bubbles draw them, the kind, when it is back),
  opening to the card face up (word, reading, meaning with its AI pill, the
  sentence) and the answer given. Only the newest has "Undo and answer
  again", the same Undo as the receipt's. Changing an older answer was built
  and taken out at the owner's choice: it meant taking back and replaying
  every later answer that touched the same cards. Fast review's answers
  aren't in the list.
- **Recap on leaving** (the owner asked): leaving a session that answered
  anything or took a Learn step, by the close button, back or the end
  screen, opens a sheet over Today (`components/Recap.tsx`): cards and
  new-word steps and the minutes taken; got it %, the best run of Got its
  and seconds a card as tiles; got it by kind with a bar in the kind's
  colour; how many were new and how many sentences retired; the new words
  practised; and "To look at again", the word cards forgotten and the words
  lapsed by being tapped in a forgotten sentence, each opening its word
  page. Made on the device from the session's answers (`SessionReport`,
  handed up as the session goes); nothing is fetched. Not for Fast review or
  a list's review.
- **Why it was forgotten**: a tap on Forgot answers at once and moves on
  (the owner's ask); on a sentence it first asks which words tripped you,
  since that is what lapses them. Swiping Forgot up (`FORGOT_SWIPE`, 40 px;
  a chevron on its top edge and "1d · swipe up for why" say it can be) opens
  the step with an optional line, "what tripped you up?", focused with the
  keyboard up, saved as `chongfuxi_review.comment` beside the tapped words,
  for reading the mistakes back later. While swiping the button rises a
  little (`FORGOT_LIFT`, so it never covers the card) and reads "let go to
  type why". It replaced a hold, which the owner found too hidden. The step
  is mounted with `flushSync` and focused inside the release, since phones
  raise the keyboard only within a gesture; the pointer is captured so a
  swipe ending off the button counts, and the release's click is kept off
  Done (its own key, and ignored), which would otherwise answer at once.
  The button needs `touch-action: none` above `.cfx button`'s
  `manipulation`: with that, Android Chrome took the swipe as a scroll and
  cancelled the pointer, so the swipe did nothing on the owner's phone
  (mouse tests passed; touch tests now go through CDP touch events).
- **Fast review**: every Read card due, as a grid of words. Cards turn over
  one at a time, left to right: a card counts once the line two thirds down
  the grid has passed its row's foot by its share of a row (a third of a row
  per card on a phone), as Got it unless tapped (Forgot: red); below the
  line, and again if scrolled back down, it is grey. The same against the
  line a third down shows its answer: the word lifts and shrinks and the
  pinyin and meaning slide up into the card, so a guess can be checked
  before it scrolls away (and tapped if wrong). Room above the grid starts
  every card below that line, so each is seen as a word first. Holding a card
  (still, on the same card) shows its answer in a popup and marks it Forgot. Done shows what the answers
  would do (counts, typical wait before and after, when they come back,
  Recall cards opening) and sends them on confirm, 40 to a request, through
  the same answer code as a session. Split-off meanings are left out. Its
  answers carry a `fast:` session id.
- **Suspend**: a word too hard for now leaves review without losing
  anything (the owner's request). 停 (as in 暂停) on a revealed word card
  asks first, in place of the tiles: "Suspend 发觉? Its cards stop coming
  up, their history kept, and 12 readable sentences that need it lock until
  you bring it back", Keep it / Suspend. Bring back is under the next card
  ("发觉 suspended · 12 sentences locked") and on the word's sheet.
  `suspendWord` in `words.ts` (route `word`, `{ action: "suspend" |
  "resume" }`) suspends the word's Read and Recall cards (and live split
  meanings), history and schedule kept, then re-checks sentences. No new
  column: the word's main Read card being suspended is the mark
  (`SUSPENDED_WORD` in `suspended.ts`), since the only other suspended
  cards are a merged meaning's and a locked sentence's, and Bring back
  wakes only cards whose meaning isn't merged. A suspended word doesn't
  count as known (`wordStanding`, used wherever the known set is built:
  `recomputeUnlocks`, `ingest`, `ingestSentences`, `analyse`), so its
  sentences lock until it comes back; the owner chose that over keeping
  them readable. The word stays 'deck', so a Pleco re-import, a list, an
  Anki sync or 龙库 never brings it back by itself. It leaves the header's
  词 and 字, and on the Words tab it is in its own first group, "Suspended",
  faded, out of the stage bar and due count.
- **Words tab**: every deck word as a tile, shaded by its Read card's stage
  (waiting, young, mature, strong, as on the HSK bars), grouped by when due,
  strength or trouble (Forgot here, or FSRS difficulty 7+); grouping by HSK
  level was taken out as redundant with Stats and Cards › Lists,
  and found by characters, toneless pinyin or meaning. HSK coverage lives
  on the Stats page.
- **A word's page** (`WordSheet` in `components/WordWall.tsx`, route
  `word/page`, `app/api/chongfuxi/wordpage.ts`; in the address as `word=`)
  opens from anywhere a word is (the owner asked that every word popup lead
  there): one page for the whole app (`lib/wordpage.ts`, `openWordPage`,
  drawn once by `WordPageHost` in the shell, over sheets and sessions, back
  closing it). Ways in: a Words tile; "Word page ›" in the popup over a word
  tapped in any sentence (review backs, Learn, a sentence's page), on Look
  up's word lines for corpus words, on the text analyser's picked word, on
  Unlock next's sheet for a listed word, on a word card in the session's
  look-back list; a list's word row (Pleco is a tile on the page).
  **Each character of a longer word opens its own page** (the owner's
  ask): the headword is then a button a character, dotted under. And
  pages opened from a page stack (`lib/wordpage.ts`: a word opened while
  a page is open puts that page on a trail): back, a `BackStep` per page
  under it, or "‹ 爬山" above the headword returns to the page it was
  opened from; × closes them all. It used to replace the page, back
  closing everything. A word in
  no deck, list or sentence says so. **A word not in the deck** (on a list,
  a name, or only in the dictionary) has "Add to deck" at the top of its
  page (the owner's request; `word` POST `{action: "add"}`, `addFromPage`:
  one addition, source "page", a new Read card), then "Added… Undo", which
  undoes the addition. **Remove from deck** (deck words only) is a quiet
  red pill under the tags, near the top (the owner asked for it there; it
  sat at the foot of the page, after the sentences, where they didn't find
  it), opening a dialog over the page (`cf-confirm`, back or a tap outside
  closing it): how many cards and answers go, how many sentences lock
  again, that it can't be undone, and that suspending keeps the history;
  Keep it / Remove 发现 (`word` POST `{action: "remove"}`, `removeWord`),
  after which the page closes. The page
  sits under the app's header, which stays in view (the owner asked), and
  covers the screen only while a review hides the header. Removing or bringing back a word on it
  tells the screens showing it (`onChange`); "Open them under Sentences"
  shows while Cards is there to take it. the owner asked for a full dictionary page
  explaining how the word lives in the corpus, in place of the small sheet.
  Over everything, scrolling on its own: every meaning (the main entry
  first, the owner's Pleco definition, AI pills); its cards (due, strength,
  recall odds, difficulty, answers, history, note) under a chart of how
  often each was got (for every answer, Got it among the last ten; Read in
  Read's blue and Recall in Recall's violet, a dot per answer filled or
  ringed, each line named at its end, a title on each dot; Pleco's undated
  record and split meanings left off it), and Pleco's record; where it
  tripped him (what he wrote after a Forgot on its cards, and the sentence
  cards forgotten with it tapped as the trouble); lookups (asked from its
  cards, with review or Learn and the step, or naming it, with the verdict);
  every sentence it is in, in three panels (Readable, One away, Locked,
  each with its count, the owner's request: tap one to see those), each
  sentence with what keeps it locked, its card's reads and its decks; five
  shown at first and ten more a tap (the owner found forty too many), loaded
  forty at a time, a panel loaded when first opened; under them, for a
  deck word not suspended, **✦ Write sentences with AI** (the owner, on
  扬眉吐气 with none: "ai generate a sentence for this word, using words I
  already know at the time so it's unlocked"; `WriteSentences`, POST
  `word/sentences`, `writesentences.ts`, owner only, Look up's model and
  effort): the model is given the word, its meaning and up to
  `KNOWN_SHOWN` (1500) known deck words, strongest first, and asked for
  `ASKED` (6) short everyday sentences built only from them; each is split
  as an import splits it and kept (at most `KEPT`, 3) only if the word
  stands as a word in it and every word is known now (`makeUnlock`, no
  blockers), else dropped with the words it lacked; with none kept it asks
  once more, naming those words. The kept ones join the corpus through
  `ingestSentences` as source "AI" (a sentence card, readable at once), and
  the page loads again, kept on screen meanwhile, saying how many were
  added and left out. The model call is a parameter (`ask`), so the check
  is tested without it; the sentences tripped, three at first;
  and how it lives in the corpus: how it came in (the additions that brought
  it, else the Pleco backup), its lists, its Learn, the sentences it
  unlocked and those it alone holds back, deck words with it inside and
  deck words sharing a meaning, each opening its own page. Remove, Suspend's
  Bring back and Write one with AI are on it as on the sheet before.
- **On the card**: a word's HSK levels (old and 3.0) or "not HSK"; a
  sentence's decks. Chinese punctuation in sentences is set half-width, and
  decks' ASCII ", " / "? " between Chinese is shown as "，" / "？".
- **Order of word cards**: least likely to be remembered first, by the time
  since the last review over stability (the FSRS recall odds fall as that
  grows), never-answered first; ties shuffled by a hash of the card and the
  study day. Seeded cards all fell due at one instant, so this puts the
  weakest Pleco words first. Cards missed last time (latest answer a Forgot, a
  tapped lapse too) restart with stability under a day but wait a day, so
  their odds are the lowest and they all came first, a wall of them; the
  owner chose to spread them instead: at most one in every `MISS_EVERY` (3)
  word cards is one (`spreadMisses`, per batch's pool), so they still come
  early, with other cards between. Read and Recall take turns
  (`takeTurns`), each kind in its own order, while both have cards due:
  in one order Recall always came first, since it starts at half the
  stability and so has the lower odds, and with 3,208 Recall due against
  164 Read no Read card came up (the owner: "not seeing Read cards").
  Within a kind, cards never answered (no odds, which used to rank first
  of all) are at most one in every `UNANSWERED_EVERY` (2) (`spreadEvery`);
  the misses are spread after that. **No daily max** (the owner: "just
  remove the max, show me all the cards"): every card due comes in, first
  time or not. Before that, Recall cards never answered here were let in
  300 a day (`RECALL_BACKLOG_PER_DAY`, the owner's figure for the Pleco
  seeding's backlog of about 3,200), then the owner set a max per kind on
  Today (a native drop-down, then a chip opening a sheet of choices, then
  rows folding open onto a − / + stepper), then had the control taken out
  as too much, then the max itself. `dailyMax` now gives no limit for any
  kind; the plumbing stays (`firstToday`, `roomFor`, `firstTimeIds`,
  `readWaiting`, `recallWaiting`, the forecast's spreading), all a no-op
  while there is no limit, and the `chongfuxi_daily_max` table is no
  longer read. On Today each row is a plain tick row (`KindRow`): its name
  and what is due. A line under the name of first-time cards answered today
  ("12 new"; with a max, a meter, "/ 300" and "+2.9k later") was taken off
  too: the owner didn't like it. Fast review goes the other way: best known
  first (highest stability, then Pleco's score, which separates the many
  cards seeded at the cap, then lowest difficulty), so the easy ones can be
  swept through; recall odds can't say that, since a word forgotten
  yesterday scores high just for being fresh.
- **Adding words every day** (the owner: "a way to track and make sure I
  keep adding new words every day… I want the app to guide me through
  it"): a daily goal of words added (`app/api/chongfuxi/habit.ts`,
  `chongfuxi_add_goal`, made on first use; 5 to start, 1 to
  `ADD_GOAL_TOP`, set by POST `habit` `{ goal }`, owner only). Words count
  however they came in, from every addition (`chongfuxi_addition`, less
  those undone), by study day (the day's cutoff). A word from Pleco counts
  on the day its Anki note was made (`note_id` is that moment), not the
  day AnkiDroid synced it: the owner saw 15 / 10 today with yesterday's
  Pleco words in it, synced that morning. A word no longer in the deck
  (removed from here or anywhere) doesn't count. GET `habit` gives the
  goal, today's count, the streak (days that met the goal back from
  yesterday, today joining once met; over the last year), each day's count
  for the last twelve weeks (`days`, oldest first) and the words added in
  them (`added`: word, day, source, pinyin, gloss). On Today it is a pill
  beside the date (`HabitPill`: a small ring, orange filling to green with
  a tick once met, "Added 2 / 5 ›"), so it costs the screen no height; it
  is the owner's only. It opens `HabitSheet`: today large with the streak,
  a week of bars against a dashed goal line (green when met), ‹ › to the
  weeks before, a tap on a bar picking its day (outlined); the goal as a
  stepper (`Stepper` in `components/Habit.tsx`, − 5 +, 1 to 50, sent half
  a second after the last tap); and the words added on the day picked
  ("Today · 2 words"), each with pinyin, meaning and where it came from
  (from Pleco, a list's name, its page, Look up, an episode), opening its
  page, with Remove, then "Remove it" to be sure, taking it out of the
  deck (`word` POST `{ action: "remove" }`, `removeWord`: its cards and
  answers go, back on its list if it was on one). The owner asked for all
  this ("let me see all the words that I've added… scroll through previous
  days… an easy way to unadd words") in place of "Worth adding next", the
  suggestions (`listBlockers`' learn-next words, with + Add) that were
  there, which they didn't care for.
- **New words go straight into Read cards** (November 2026; the owner:
  "I'm not a fan of the new words thing. I want new words to just go into
  read cards right away"): a new word's Read card (from Pleco unscored, an
  Anki sync, a list, 龙库, a page or Look up) is due from the moment it is
  added and dealt like any other Read card, never answered ones at most
  one in two (`UNANSWERED_EVERY`); its Recall card opens on the first Got
  it as for any word. `WAITING_TO_LEARN` is now `(false)`, so everything
  the Learn ladder below fed is empty and hidden: Today's New words row and
  its time in the estimate, the session's Learn steps and its New count, a
  list's Learn button, Memory kits' New words, the Algorithm page's Learn
  group (taken off, with the Learn slots in its next-up list). Words part
  way up the ladder when it went became ordinary Read cards, still due.
  The ladder's code, `chongfuxi_learn` and `learned_at` stay, unused. As
  it was:
- **Milestones: what new words unlocked** (the owner: "whenever new words
  are added to my deck and they hit some sort of milestone… completing a
  list to 100% or improving an episode's comprehension up to 98%. I want
  that to be surfaced… we probably need to build some infrastructure
  around milestones… but we can start small";
  `app/api/chongfuxi/milestones.ts`, `components/Milestones.tsx`, route
  `milestones`, owner only). Each milestone is kept once, the first time
  it is reached (`chongfuxi_milestone`, made on first use, one per kind
  and key), with the addition that reached it, a title, what it took and
  the words of the addition that did it. Two kinds so far:
  - **list**: a word list all in the deck (an HSK level, a lesson, a
    song, a Muse list; and the lists above it as they fill, the deepest
    first). Found after every addition (`addWords`, the one way words
    join the deck: syncs, lists, pages, Look up, episodes, texts, 龙库),
    for each list a new word is filed under and those above it
    (`listMilestones`); a list under `LIST_MIN` (5) words, or NPCR and
    成语, doesn't count.
  - **episode**: an episode's words at `READY_SHARE` (98%, `lib/review.ts`,
    the line Before you watch colours by) known, from below it or never
    measured. After an addition each episode saying its words (up to 6,
    those saying the most) is measured again and recorded
    (`episodeMilestones`); opening an episode checks it too, since words
    learnt for the show raise it without the deck.
  An addition undone takes its milestones with it (an episode it made
  ready reads as unmeasured), so adding the words back reaches them
  again. Finding them never fails an addition. **Shown**: on Today, a
  sheet with those not yet seen ("Your new words reached 2 milestones",
  each with what it is, what it took and the words that reached it, each
  opening its page), once, Nice marking them seen; at once in Before you
  watch when + Add to deck makes the episode ready (marked seen there);
  and every milestone, newest first, at the foot of the New words sheet
  ("What your words unlocked"). The level's tiers, word counts and HSK
  cores are milestones too (see Level). Next ideas: sentences unlocked by
  a word past a count, a streak.
- **Learn** (no longer used; see above): a new word (a Read card never answered, from Pleco
  unscored, an Anki sync, a list or 龙库) stays out of the review and its
  counts until it has been through Learn (`WAITING_TO_LEARN` in
  `app/api/chongfuxi/review.ts`). Its steps are folded into the review
  session, at the owner's request (so they are spaced out): one every fifth
  card (`LEARN_EVERY`), five words on the ladder at a time (`IN_PLAY`), and
  one after another once nothing is left to review. Today lists "New words"
  among the kinds, to leave out like the others. A list's drill (Learn,
  beside Review on the list, ten of its words, one step after another) is
  the other way in. Each word climbs four steps (`lib/learn.ts`): meet it
  (pinyin, meaning, two sentences with their translations; not a test), read
  it in a sentence (what does it mean here?), fill it into a gap from the
  English, the word alone. A word without sentences skips reading in context
  and fills the gap from its meaning; one with no meaning either (关起来, a
  phrase CC-CEDICT lacks) skips the gap too, since the owner met it as an
  empty "Which word goes with this meaning?". A word with no definition
  offers "Write one with AI" (the owner's) on its meet step and on the word
  alone once revealed, and its later steps show what was written. A word comes back after others, the
  gap growing as it climbs (2, 4, 7 of its turns: in a session about 10, 20,
  35 cards); a miss puts it back a step and brings it back in two, and every
  step takes a sentence it hasn't been shown with while there is one.
  **Each step is saved as it is taken** (`chongfuxi_card.learn_step`, the
  next step; `recordSteps`): the owner lost his place leaving the first
  version, which kept it on the screen. Words part way up come first next
  time. Steps go one request at a time, in order, and a failed one is sent
  with the next. Sentences (`app/api/chongfuxi/learn.ts`): every word known
  first, then those with one word not known yet, which is shown with its
  reading and meaning; with a translation first; about nine characters;
  where the word is part of a longer word (手 in 住手) last. A gap is not
  offered where a character of the word is written again in the sentence.
  **Nothing in Learn counts**, at the owner's request (he answers minutes
  after being taught, which says little): the last step marks the card
  learned (`learned_at`) and makes it due the next study day, still new, so
  its first real answer, Read and then Recall as usual, comes a day later.
  How each step went is kept in `chongfuxi_learn` (a row per session and
  word, each step once by its id) for reading back, and touches no schedule.
  The headword opens the word's page as on a review card (a faint › after
  it, back returning to the step): on the meet step at once, since it is
  no test, and on the others once the answer shows (the owner couldn't
  get to the word from a Fill the gap card).
  A word already known needn't climb: the card's 会 "Know it" tile (owner,
  any step) takes it off the ladder at once, saved as a step graded "known"
  that marks it learned like the last step does, so it joins the review from
  the next study day and its first real answer says whether it was.
- **Notes**: the owner can put a note on any card ("the adverb, not 狠"). It
  shows on the card's front every time, to tell it apart before answering, and
  changes nothing about the schedule. This replaced the Fix button the original
  design had, at the owner's request: he wanted a note to himself, not a way
  to take a card out of the queue. The `flagged` columns remain but nothing
  sets them.
- **Seeding**: Pleco's score is its interval in hundredths of a day, taken as
  FSRS stability but capped at 60 days (`SEED_CAP_DAYS`). Difficulty from the
  error rate. Every seeded card is due the moment it is made and treated as
  exactly due, its last review set one stability back: the owner asked to see
  everything once and earn the schedule here, rather than have years since a
  Pleco review read as a very strong memory. First Got it is then at most
  about six months. Pleco's own dates stay on the word row. Never tested → new.
  `scripts/reseed.ts` re-applies the rule to cards with no answers yet.
- *(reading)* No same-day repeats. ts-fsrs runs in long-term mode: Forgot comes
  back in 1 to 5 days depending on the card, never the same session.
- *(reading)* Forgot on a sentence resets its clean reads to zero; one brought
  back needs one clean read to retire again.
- *(reading)* The study day turns over at 04:00 local (`lib/day.ts`). A card is
  due "today" if it is due before then.
- *(reading)* Sentences already studied in Pleco (272) start from their Pleco
  score rather than as new, and still need two clean reads here.
- *(reading)* Re-importing never removes a word and never touches a card that
  already exists.

## Unlock rules

`lib/unlock.ts`. A word is readable if it is known or splits entirely into
known words (这个, 孩子们), trailing 儿 allowed. An unreadable word is blamed on
the part to learn (孩子们 → 孩子) when it splits into words there are rows for,
otherwise whole (约翰). A sentence's `blockers` are everything blamed; empty
means readable. Except a CC-CEDICT headword of two or more characters that
isn't see-through: it must be known itself and is blamed whole (黄金, 大厦,
挣脱 came up from known characters, bugs #14, #23, #24). See-through
(`seeThrough`): a number (二十), a repeat (看看, 高高兴兴), a known word with
something added (准备好了), or, in two or three characters, grammar where
grammar goes: 这 / 那 / 哪 or 不 / 没 in front (这个, 不是), a number, 每,
上 / 下 and the like before a measure word (一个, 三次, 上周; `COUNTS`,
`MEASURE`), a particle at the end (看着, 孩子们; `PARTICLE`), a result after
an everyday verb (看完, 拿出, 记住; `RESULT`, `VERB`), an adverb before 是
(也是), 里 / 上 / 下 after a place or thing (手里, 街上; `PLACE`), or 不 / 得
/ 一 / 了 in the middle of three (看不懂, 看一看). Four-character idioms only
by the first three. **Until December 2026 it was any word holding any of
about a hundred common characters anywhere** (`SEE_THROUGH`, which now
only guards `learnWhole` and `leansOnGrammar`), so 提要 (for 要), 一举一动
(一), 首都, 厕所, 意见, 演出 all read as known whenever their characters
were, and the owner kept meeting sentences with words they didn't know
(they named 提要 and 一举一动). Of the 8,000 commonest dictionary words,
about 680 not among the 2,500 commonest stopped reading by their parts,
nearly all real vocabulary (职位, 回顾, 杰出, 开除, 偏见).
`UNLOCK_RULES` (now 2) versions the rules: `applyUnlockRules` (corpus.ts,
from `getSummary`, once per server start) checks every sentence again when
`chongfuxi_unlock_rules` (made on first use) holds an older version, so
sentences the new rule closes lock, their cards asleep, as for any relock.
Raise it whenever a change moves what is readable. Measured on the owner's 17,183 readable sentences before the
change: a blanket rule would have locked about 6,900, mostly 这个/一个/不是;
this one about 2,000 at most (a rough segmentation), on words like 争吵,
外套, 合同, 行李. Relocked sentences' cards are suspended, as for any
relock, and come back when the word is learned. `recomputeUnlocks` runs after an import or a name change, and
after an answer only for a word learnt whole (below), on its sentences alone (`only`).

**Words learnt whole** (December 2026; the owner tapped 支出 in a forgotten
sentence and saw 支 and 出 lapse: "I don't know that so the sentence
shouldn't show up … look at the characters that got affected"). 支出 was
readable because 出 is in `SEE_THROUGH`, and the tap then went to its
characters as 孩子们's goes to 孩子. Now a tapped word that isn't in the deck
or a name, and that `learnWhole` accepts (a CC-CEDICT headword of two or
more characters, holding no deck word of two or more characters at either
end, so 孩子们 still lapses 孩子, and not made only of `SEE_THROUGH`
characters and numerals, so a stray tap on 这个 or 出来 can't lock thousands
of sentences), is kept in `chongfuxi_whole_word` (`wholewords.ts`, made on
first use; the word, the answer that marked it, the sentence) and passed to
every `makeUnlock` as `whole`: it must be known itself, see-through or not.
No card lapses for it; the answer locks the sentences holding it
(`lockFor`, its sentence too, its card suspended as for any relock), and the
receipt has a row for it, "not in your deck · locks 14 sentences", under
the lapsed words'. The sentence's own line then reads "3d → locked" with no
bar and no "shorter" chip (`lockedBy` on the result, the words keeping it
locked; the look-back list says "locked" too): it read "→ 1d", and the
owner asked whether it was locked at all. The card keeps the due date the
answer gave it, so it is due as soon as the word joins the deck. Undo drops the marks that answer made and opens the
sentences again (`unmarkFor`). **A word the owner joined counts as a word**
(the owner joined 化 + 为 with Fix the words, tapped 化为 on Forgot, and saw
化 and 为 lapse: CC-CEDICT lacks 化为, so `learnWhole` read it as two
words). Words of two or more characters in a sentence's split now that its
first split didn't have (`ownerJoined` in resplit.ts, from
`chongfuxi_split_edit`) are learnt whole when tapped, dictionary or not,
see-through or not (`joinedByOwner` on `learnWhole`): the lock only ever
reaches sentences holding the word as one piece. Such a word can be added
to the deck without a definition, since a sentence holds it
(`addFromPage`): its card says "No definition on file", and AI can write
one. Adding the word to the deck unlocks them as
for any blocker. Tested on a local Postgres (`learnWhole`'s cases, the lock,
a full recompute keeping it, Undo, learning the word) and the receipt in the
browser at 360px.

**The other side: words read cleanly, offered** (December 2026; the owner:
"if there is a word that isn't in my deck but I get the sentence fully it
should pop up as a suggestion … for me to add"). Got it on a sentence card
lists under its receipt up to `ADDABLE_MAX` (3) words of the sentence that
aren't in the deck: each with its pinyin and meaning (CC-CEDICT), a tap on
it opening its page, and + Add (`word` POST `{ word, action: "add", from:
"sentence" }`, one addition of source `sentence`, "from a sentence" in the
daily count), then "✓ Added" with Undo (`AddableWord` in ReviewPanel.tsx;
`addable` on `ReviewResult`). The words are found as Pleco's reader finds
them, since the decks often cut a word into its characters (the owner's
example, 目前，我妹妹在一家超市当收银员。, had 收 银 员 as three pieces):
from each piece, the most neighbouring pieces that join into a headword of
up to 8 characters, pieces joining only where they touch in the sentence's
text, since the token rows leave punctuation out (`wordsAcross` in
review.ts). Of those, offered are the ones `learnWhole` takes (what a tap
on Forgot would lock: not a deck word or a name, nor built on a deck word
of two or more characters), less a number or 这/那 and one character
(`COUNTED`: 一家 there is one supermarket, not "the whole family") and two
characters one of which is a grammar word or numeral (`leansOnGrammar` in
lib/unlock.ts: 成了, 吃的, 把手, 在旁, the joins that were nearly all noise
when real chapters were cut into characters; real words such as 下车 and
认出 go with them, read from their parts anyway). Forgot offers nothing.
Tested on a local Postgres (`pgt/addable.mts`: 收银员 offered from three
pieces with its reading and meaning, deck words and 一家 not, not across a
comma, nothing on Forgot, the addition's source, and not once 收银 is in
the deck), over four 晋江 chapters cut into characters for the noise, and in
the browser at 360px, light and dark (add, Undo, no sideways scroll).

## Storage

`sql/001_init.sql`, applied by `scripts/migrate.mjs`. Every row carries
`owner_email`.

| Table | One row per |
|---|---|
| `chongfuxi_import` (+ `_chunk`) | Pleco file, kept whole, gzipped, in 3 MB chunks. `settings` records the role each category was given. Never served to visitors. |
| `chongfuxi_word` | word: `status` deck / listed / name, pinyin, `defs`, `glosses`, the Pleco seed, `exposures` |
| `chongfuxi_meaning` | meaning split off a word |
| `chongfuxi_sentence` | distinct sentence: `key` (Han only), zh, en, `sources`, `blockers`, `unlocked_at` / `_by` |
| `chongfuxi_token` | word in a sentence, in order |
| `chongfuxi_card` | scheduled card: kind read / produce / sentence, the FSRS state, clean reads, retired, flagged, suspended |
| `chongfuxi_review` | answer, append-only: schedule before and after, the sentence shown, tapped words, `effects` on other cards, time to answer and to reveal, and where it was given (timezone, UTC offset, device, position in the session) |
| `chongfuxi_settings` | owner: new sentences per day. No longer read: there is no daily limit. |
| `chongfuxi_sentence_left_out` | sentence taken out of the corpus (cut short), as it was, same id, with why |
| `chongfuxi_learn` | word through Learn in a session: misses, and each step with its sentence and how it went. Never touches a schedule. `chongfuxi_card.learned_at` marks a new Read card as through Learn. |

Database: `CHONGFUXI_DATABASE_URL`, its own Neon store. On Vercel it exists
for Preview and Production only, so `vercel env pull` does not bring it down;
locally it lives in `.env.local`. Owner: `CHONGFUXI_OWNER_EMAIL`, falling back
to `LONGKU_OWNER_EMAIL` then `JAZZ_OWNER_EMAIL`.

## Sentences from other decks

`scripts/ingest-anki.ts` adds the sentences of an Anki deck and nothing else:
no word row is created or changed, so nothing becomes known that wasn't
(`ingestSentences` in `app/api/chongfuxi/corpus.ts`). `lib/anki.ts` takes a
sentence from a note filed under a sentence sub-deck (its main field) or from
the example-sentence fields of a vocabulary note. The collection is stored
whole as an import of format `anki`.

- Word breaks come from the deck's tone-marked pinyin when it has spaces
  between words and fits the characters (`lib/pinyin.ts` tries every way of
  cutting each pinyin word into syllables and keeps the one the characters can
  be read as). Pinyin spaced a syllable at a time, as in the Domino decks, says
  nothing about words; those sentences, and any whose pinyin doesn't fit, are
  split by longest match against CC-CEDICT and the corpus's words (`split`
  is `dictionary`; 4,407 of the 21,288 first imported).
- A sentence of one word, or of fewer than three characters (三天。 老三。 汉克。),
  is left out: 1,119 such were imported at first and removed at the owner's
  request. A sentence already in the corpus (same
  characters) is left as it is and gains the deck's source name.
- Each sentence keeps its sub-deck as its source, so a source can be dropped.
  Importing is by script only: an `.apkg` with audio is hundreds of megabytes.

## Analysing a text

Settings › Analyse a text (`components/TextAnalyser.tsx`, route `analyse`,
`app/api/chongfuxi/analyse.ts`): how much of a text the owner can read, and
which words would open up the most of it. The owner asked for something like
Chinese Text Analyser, but measured against this corpus.

- In: pasted text (anyone; a visitor's isn't kept), a web page by its link
  (`fetchtext.ts`: fetched on the server, charset honoured, the lines of its
  article or body with four or more Han characters kept), or a YouTube
  video's Chinese captions (`youtube.ts`: the player asked for as YouTube's
  Android app, then its iOS app, asks for it, since the web player's caption
  links now need a browser token; hand-made captions before automatic,
  simplified before traditional; each caption line a line of the text). Links
  are the owner's only. YouTube may refuse a server it takes for a bot; then
  the message says to paste the transcript instead.
- Words as the Texts import splits them (dictionary matching, four
  characters at most) and known as unlocking counts them (`lib/unlock.ts`):
  known, or made of known words. A deck word whose Read card is new or under
  three weeks strong is "still being learnt".
- Shows: the share of its word occurrences known (large), distinct words
  known, sentences readable and one word away; its distinct words by HSK 3.0
  level; the text with words marked (not known highlighted, still being
  learnt underlined), a tap giving reading and meaning; and the words to
  learn, ranked by how often each stands in the way plus four for each
  sentence it alone holds back.
- Does: tick words and add them (one addition, source `text:<title>`, Keep
  or Undo as from Lists), and add its sentences to the corpus under a name
  (`ingestSentences`, as the Texts import does).
- Kept: the owner's texts, as text only (`chongfuxi_text`), listed under the
  box; reopening one analyses it again against what is known then.
- Not yet: traditional-character texts split poorly (the dictionary
  matching is simplified).

## Texts

Plain Chinese text (a textbook's 课文, an article) joins the corpus as
sentences from Settings › Texts (`components/TextImport.tsx`,
route `texts`): a .zip of .txt files (read in the browser, `lib/zip.ts`) or
the files themselves, under one source name typed there (it is the deck name
on each card). `lib/texts.ts` takes a file's first line as its title when it
has no sentence-ending punctuation, cuts the rest after 。！？… keeping a
closing quote with its sentence, cuts long speech (说："……。……。") too and
drops a quote mark left without its partner. The sentences then go through
`ingestSentences`, as an Anki deck's do: split by dictionary (there is no
pinyin), sentences only, nothing added to the deck; a sentence is readable
once its words are known. Check first shows what it would add (dry run),
then Add. No translations: those cards have no English. The owner's
HSK标准教程5 课文 (37 lessons, about 700 sentences) came in this way, after
earlier leaving Pleco's HSK课文 out for having no translations.

**Suspending a whole source** (the owner: "allow me to search through all
sentence categories and suspend them all if I want"; `SourcesSheet` in
`SentencesPanel.tsx`, POST `sources` `{ sources: [names], suspend }`,
`suspendSource` in `suspended.ts`, owner only): the Sources sheet has a
search box over the source names; each source a Suspend (then "Suspend
2,100?" to be sure) or, once all its sentences are, Bring back; and with
a search typed, one bar for every source it matches ("2 sources match ·
3,300 sentences · Suspend"). It is the same mark as 停 on one sentence's
card (`chongfuxi_sentence_suspended`, its sentence card asleep), set on
every sentence carrying the source, so one can still be brought back
alone, and bringing a source back wakes those readable; a sentence also
in another source goes with it, and that source then shows "N
suspended" (`suspended` in `listSources`). Only the sentence cards stop:
a suspended sentence can still be a word card's example. **Undo** (the owner,
after asking whether an accidental suspend-all could be undone without
also waking sentences suspended before it): each suspend-all is kept as
one action (`chongfuxi_source_action`, made on first use: the sources
named and only the sentences it newly suspended, `suspendSources`), and
the sheet lists the latest `ACTIONS_SHOWN` (5) of the last 30 days under
"Recent suspends" ("2,060 from Domino Sentences · just now · Undo");
Undo (POST `{ undo: id }`, `undoSourceAction`) brings back exactly
those, so a sentence suspended alone beforehand stays suspended. Bring
back on a source still wakes every sentence of it. **Renaming a
source** (the owner's ask, the same day): ✎ on a row turns its name into a
field (Cancel, Save); POST `sources` `{ rename, to }` (`renameSource`)
renames it on every sentence carrying it, 1 to 80 characters; a name
already in use merges the two (the field says so first), a sentence in
both keeping one; the source picked follows the new name. A deck imported
again under its old name brings that name back onto its sentences.

Every sentence keeps the sources it came from (`chongfuxi_sentence.sources`:
the Pleco and Anki deck names, or the name typed for a text upload). Cards ›
Sentences filters by one (the source button beside the search), the
Readable / One away / Locked counts following it (`listSources`, route
`sources`; `source` on `sentences`). Unlock next still counts every source.

## New words through Anki (in progress)

The way new words are meant to arrive without re-importing a backup: Pleco
adds the card to AnkiDroid (Pleco's flashcard system set to Anki), and
AnkiDroid syncs to `/api/chongfuxi/anki/` as a custom sync server.

- `app/api/chongfuxi/anki.ts` speaks the least of Anki's sync protocol
  (version 11; read from `rslib/src/sync` in ankitects/anki) that this needs.
  `sync/meta` always reports an empty server, which makes the client's next
  step a one-way full upload of the whole collection; AnkiDroid does that
  without asking on a sync started by hand, and skips it on background syncs.
  `sync/upload` keeps the collection's notes in `chongfuxi_anki_note` (newest
  version wins) and logs the sync in `chongfuxi_anki_sync`. Nothing else is
  stored, so there is never anything to download. `msync/*` answers as an
  empty media store and turns media uploads away.
- Requests are zstd; replies are zstd frames of raw blocks (`zstdRaw`), with
  `anki-original-size`. `fzstd` decodes, since Node 20 has no zstd.
- Sign-in is `CHONGFUXI_ANKI_USER` / `CHONGFUXI_ANKI_PASSWORD`; the host key
  is an HMAC of the user under the password. Unset, the endpoint answers 503.
- Limits: a Vercel request tops out at 4.5 MB, so the AnkiDroid collection
  must hold little more than what Pleco sends (no big decks, no media).
  Pointing AnkiDroid here replaces AnkiWeb as its sync target.
- After each upload, notes not seen before become deck words as one
  addition (`additions.ts`): only the headword is taken (from a field named
  like Front or Hanzi, else the first field that is a word; Pleco sends a
  Basic note, Front the word, Back its own dictionary's definition as HTML,
  which is not ours to show). Definitions and pinyin come from CC-CEDICT;
  each word gets a new Read card, and sentences are unlocked. Each note
  records its word and outcome (added, known, unreadable, undone).
- Each sync has a page (`SyncPage`), like a commit: a diffstat (+ words
  added, ~ already known, ! notes with no word, ↑ sentences unlocked, five
  squares in proportion), each note it handled as a diff line, and for an
  addition what it brought (`AdditionDetails`: the words with pinyin, meaning
  and HSK levels, the deck's size, sentences unlocked with examples) with Keep
  or Undo. A new sync that added words opens its page by itself, once, oldest
  first (`chongfuxi_anki_sync.seen_at`); one that changed nothing stays in the
  log on Settings › Anki syncs, where every sync's page opens. Two or more such
  syncs in a row fold into one line there ("±0 ×5"), opened with a tap. Undo puts each word back as it
  was, removes its unanswered cards and those of the sentences it unlocked,
  and re-locks them; the notes stay marked, so the next sync doesn't add them
  back. Refused once any of its words has been answered.
- Deleting a note in AnkiDroid does nothing here: the owner's choice. A word
  is taken out of the deck from its sheet on the Words tab (`removeWord`):
  its Read and Recall cards go with their answers, it goes back on its list
  if it has one (out of the corpus otherwise), the sentences that needed it
  lock again, and an Anki note for it is marked `removed`, so the next sync
  doesn't bring it back. A Pleco re-import would. To take a word out of
  review without losing it, suspend it instead (Review rules).
- The Sync URL needs its last slash (`…/anki/`): without it Anki's client
  joins `sync/` one level up. `/api/chongfuxi/sync/*` and `msync/*` answer
  too, so either works; the bare address shows instructions.
- `scripts/check-anki.ts` drives sign-in, meta, uploads and media sync
  against a throwaway owner.

## Adding from Pleco's word lists

Once Pleco's flashcards are set to AnkiDroid, Pleco's own flashcard screen,
where the owner took the HSK lists a lesson at a time, is gone. Cards › Lists
(`components/ListsPanel.tsx`) puts it back: the lists the backup brought
(`chongfuxi_word.lists`, full paths such as `HSK标准教程/HSK标准教程5/第24课`)
browsed as Pleco's tree, each with how much is in the deck (a word filed
under two lessons counts once in the book). A list with nothing under it
shows its words, those missing ticked (Untick all / Tick all beside them,
asked for by the owner: Untick all leaves out every missing word, those not
loaded yet too, and sends the ticked ones as `only`); "Add N words" adds the ticked ones as
one addition (`addList`, source `list:<path>`), which opens at once with
Keep and Undo, as a sync's do. NPCR and 成语 are left off the screen
(`LISTS_HIDDEN`): the owner doesn't study from them. At most 500 at once (`LIST_ADD_MAX`), so a
whole scheme is refused and a lesson or level isn't. Routes: `lists` (GET
the tree, or `?list=` its words; POST to add, owner).

Learn, Review and Add show only on a list with none under it (a lesson, a
level, a song), at the owner's request; a book or a scheme is for browsing.
Each list also shows how many of its words are due today (words with a Read
or Recall card a session would deal: due before the day ends, not answered
yet today), and a list with any has Review (the count beneath, beside Learn
and its new words: one line, at the owner's request): a session of only that
list's word cards, Read and Recall whatever Today's choices, no sentences
(`list` on `session`; `onList` in `app/api/chongfuxi/review.ts`, 龙库 by
`longku_bank`). It takes the whole screen like any session and closes back
onto the same list. It isn't kept to carry on from, so it never replaces the
day's own session; its answers go through the outbox as any others.

## Lists from the owner's content: Spotify

Cards › Lists opens on the lists themselves, no title: first the study lists,
in the owner's order (HSK 2012 first, then the course books such as
HSK标准教程, then HSK 3.0; `topRank`), then "From your content": 龙库, Spotify
and Muse, each with a pill in its colour like 龙库's ("linked to 龙库" red,
"from Spotify" green, "by Muse" in the accent blue), lists made from what
the owner reads, listens to, plays or has their agent write. The first such source is Spotify
(`ListNode.source`), with a song per list ("Spotify/<title>"). Planned next,
at the owner's word: websites, YouTube and other sources, each its own
top-level list beside Spotify. Most of the reading exists already, for the
text analyser: `fetchPage` (fetchtext.ts) and `fetchCaptions` (youtube.ts)
give a page's or a video's text, and `songWords`' splitting works on any
text; a new source needs its reader, a `source` value and its add form.

- **Pleco's 歌词 lists are songs**, so they live under Spotify: `songListOf`
  files 歌词/… as Spotify/… on import, and `moveSongLists` moved the rows
  already there (once per server start, from `listTree`; nothing is written
  once done). A re-import keeps every Spotify/… list a word is on and takes
  Pleco's other lists as Pleco has them.
- **Adding a song** (`app/api/chongfuxi/spotify.ts`, route `lists/spotify`,
  owner; the form is on Spotify's page): a track link
  (open.spotify.com/track/…, intl-xx/ or spotify:track:). Its title and
  artist come from the track's public page (the page title "<title> - song
  and lyrics by <artist> | Spotify", else og:title and og:description, else
  oEmbed's title). The lyrics come from [LRCLIB](https://lrclib.net) (open,
  no key; Spotify gives its lyrics to no one), by title and artist, else
  title alone; when none are found the reply asks for them and the form
  takes them pasted. Traditional characters become simplified through
  CC-CEDICT's single-character pairs, leaving any that are simplified
  characters too (著, 乾). Credit lines (作词：…) are skipped, and the lines
  are split into words by the same dictionary matching as a text; every
  dictionary or corpus word is kept, in order, at most 600.
- The words are filed as the Pleco lists' are (`chongfuxi_word.lists`): new
  ones come in as list words with CC-CEDICT's definitions, deck words just
  get the list too, so the song's page browses, adds, learns and reviews
  like any list. A second song with the same title takes " · <artist>".
- Only the words are kept, with the song's title, artist and link
  (`chongfuxi_song`, made on first use): lists are readable by anyone and
  lyrics aren't ours to publish. A song's row shows its singer; its page,
  "Open in Spotify".
- Neither Spotify nor LRCLIB is reachable from the cloud sessions that build
  this (the network policy refuses them), so the fetching was tested against
  stand-ins: the page reading, simplifying and splitting on their own, the
  writes against a local Postgres.

## The catalogue

Things to read (and later watch), each guessed at a level for the owner
(December 2026; the owner: "scroll through a whole catalogue of things that
have been guesstimated leveled for me… later on we can build the suggestion
engine", then "I want the catalogue exhaustive… or at least dynamic", and
"晋江 first. Skip YouTube. Let's make a whole separate page"). Owner only
throughout: titles, blurbs and covers are other people's.

- **Where**: a page of its own, the first row of the header's menu
  (Catalogue, its icon a shelf of books with 看; `tab=catalog`,
  `components/Catalog.tsx`), shown to the owner only. The view, band, order,
  search and the book open are kept in the address (`cview`, `cband`,
  `csort`, `cq`, `item`).
- **Known before levelled**: an item can be in the index before it has a
  level. 晋江文学城's library (`app/api/chongfuxi/jjwxc.ts`: its pages are
  GB18030; `bookbase_slave.php`, 50 novels a page by score, 200 pages)
  gives title, author, one-line pitch, tags, genre, finished or not, length
  and score; that is all a row needs to be listed and searched.
- **Levelled from chapter 1** (`levelNovel` in catalog.ts): the app API's
  `novelbasicinfo` gives the cover, blurb, characters, chapters and where
  VIP starts; `onebook.php` chapter 1 is the sample (chapter 2 too when the
  first has under 1,500 Han characters and is free). Only the words are
  kept (`bag`, word → count), split as the text analyser splits
  (`wordReader` in analyse.ts), the characters' names kept whole and counted
  as known. A novel that can't be read (locked, behind a sign-in) keeps why
  (`level_error`) and is tried again after `RETRY_DAYS` (7).
- **Lazily**: a row not levelled is levelled once it has stayed on screen a
  moment (350 ms, so a fling doesn't fetch everything), up to
  `LEVEL_AT_ONCE` (4) a request, one request at a time (POST `catalog`
  `{ level: [ids] }`); opening one levels it too. About a second a novel.
- **Nightly** (`crawlCatalog`; `/api/chongfuxi/catalog/crawl`, Vercel Cron
  at 09:17 UTC, `vercel.json`; needs `CRON_SECRET`, at least 16
  characters, or it answers 503): the next `CRAWL_PAGES` (15) library pages
  from a cursor (`chongfuxi_catalog_crawl`, walking the 200 and starting
  over, so scores and new books are freshened), then up to `CRAWL_LEVEL`
  (150) of the most popular not levelled, then every cached level older
  than `STALE_HOURS` (20) worked out again, within four minutes; each step is
  written as it goes, so being stopped loses nothing. The page's foot says
  when it last ran and what it did. With nothing in the index yet, "Fill it
  now" runs a short one (POST `{ crawl: true }`).
- **Levels move with the deck**: `known` (the share of the sample's words
  known, learning ones too) and `new_words` are cached on the row for
  sorting and filtering thousands, and worked out again for every item
  listed (`relevel`), so a page always shows them as of now; `first_known`
  keeps the first. Bands (`CATALOG_BANDS`): easy 92%+, with prep 85%+,
  stretch 75%+, hard below.
- **The page**: Browse / Explore / Want / Not for me; a search over title,
  author, tags, genre and pitch (server side), with "Titles on 晋江: …"
  when it holds Chinese, which asks 晋江's title search (`search.php`,
  GB18030 query) and puts what it finds in the index (`searchJj`), and
  "Explore by it ›", which explores 晋江 by the word; the
  bands as chips with their counts (All, Easy, Prep, Stretch, Hard, Not
  yet); Easiest / Popular / Newest; then rows of 30, more as the foot
  comes into view: the cover (hotlinked, no referrer; else the title's
  first character on the band's colour), title, author, genre, 完结 or
  连载, chapters, the pitch, and the share known in its band's colour with
  the new words under it.
- **Explore** (the owner: "a way to explore the website from the app,
  just searching by title is only good if I alr know what I'm looking
  for"; `Explore` in Catalog.tsx, `exploreJj` in catalog.ts,
  `exploreLibrary` in jjwxc.ts): 晋江's library asked live, as its own
  作品库 page filters it (`bookbase.php`): Pairing (言情, 纯爱, 百合, 无CP,
  多元), Era, Type, Status (完结 / 连载) and Order (积分, 收藏数, 完结高分,
  最新发表, 最近更新, 随机), each a button opening a sheet of its values
  in Chinese with English beside them (`JJ_FACETS`, `JJ_SORTS` in
  `lib/api.ts`, each value that page's parameter number; anything else is
  read as Any), and one word (`searchkeywords`, GB18030), which 晋江
  matches against titles, authors, characters, pitches and tags, so tags
  work as genres (美食 finds food novels): typed, or tapped from a row of
  tags (`JJ_TAGS`, twelve, then "18 more"). Only one word: two (美食,校园)
  came back as a list matching neither, so only the first is sent. 100
  novels a page, the next as the foot comes into view, with "About 7,500
  novels" from the last page it links to (`m_p`). Each page's novels go
  into the index on the way (`indexNovels`, a level or mark kept) and come
  back in 晋江's order, levelled now where they have been, the rest
  levelled as they scroll into view as in Browse (`useLevelling`); those
  marked Not for me are left out and counted. A book's tags in its sheet
  explore by that tag. In the address: `cview=explore`, `jxx`, `jsd`,
  `jlx`, `jfin`, `jkw`, `jsort`. The page's rows are parsed by the same
  `parseLibrary`, after its `cytable` (a grid of covers comes first),
  reading the pitch and tags from the link's `title` ("简介：…&#10;标签：…")
  where the library's are in `rel`.
- **A book's sheet**: cover and facts; the share known on a bar marked at
  75, 85 and 92%, with the sample's words and how many are new (and the
  first level when it has moved); Read on 晋江 (the mobile reader,
  `m.jjwxc.net/book2/<id>`), ♡ Want to read, Not for me (or Bring back);
  the pitch, the blurb (four lines, More), tags (each exploring 晋江 by it), the characters counted as
  known, and the new words of the sample, most said first, each opening
  its word page.
- **Any link** (the owner: "make the catalog source agnostic, not just
  jjwxc. I also want to send in a PDF link to a book. Or another random
  website"): "+ Add a link" beside the title opens a sheet (`AddLink` in
  Catalog.tsx; a link and an optional title) that reads it at once and
  levels it (POST `catalog` `{ add: { url, title? } }`, `addLink` in
  catalog.ts, up to about five minutes for a whole book), then opens its
  sheet. A 晋江 novel link goes the usual way (indexed, chapter 1).
  Anything else is fetched by `fetchDocument` (fetchtext.ts): a PDF, told
  by its type or its `%PDF-` bytes, up to 40 MB, read with
  [unpdf](https://github.com/unjs/unpdf) (MIT, imported only then; its
  title from the PDF's metadata, "Microsoft Word - " and the extension
  dropped, else the file name; line breaks inside Chinese joined), plain
  text as text, and any other page as the text analyser reads one (the
  charset from the header or a meta tag, GBK pages too). The sample is
  the whole text up to `SAMPLE_MAX`, or for a longer one `PASSAGES` (5)
  passages spread from start to end (`spreadSample`), so a book is judged
  on more than its opening; characters' names are guessed from it as for
  晋江 (`guessNames`) and counted as known. Under 30 words is refused. A
  PDF or a text over 60k characters is a `book`, else an `article`; the
  source is the link's host (marxists.org). Only the words are kept, as
  for 晋江. Adding a link again updates the same row. Private and local
  addresses are refused (`checkUrl`). Errors say what went wrong ("The
  link answered 404.", "No Chinese text found on that page.", "That PDF
  couldn't be read.": a scanned PDF has no text to read).
- **Sources**: with two or more, chips under the search (All, then each
  source with its count, 晋江文学城 as 晋江; `csrc` in the address) filter
  the page, the band counts following. A row from elsewhere shows its
  source where an author would be; the sheet's button reads "Read on
  marxists.org", and the meter says what it was judged from ("from the
  whole text", "from 5 passages from start to end").
- **Names guessed** (`lib/cast.ts`, `guessNames`): about half the words
  a 晋江 chapter 1 didn't know were one character, pieces of names the
  splitter cut up. Runs of two or three characters starting with a common
  surname (four with a compound one), said at least three times (three
  characters: twice), not themselves a word, not ending in a particle
  and not cut across a word, are taken as names, with the given name and
  a doubled last character (阿娇娇) too. It adds about one point to a
  chapter's share known, up to five. Levels already kept get it when
  next levelled.
- **How well 晋江 fits now** (a survey in December 2026, about 100 novels
  across ten slices, levelled against a deck of the 3,000 commonest
  words): chapter 1 is 73 to 83% known, medians 73 to 77%; none reached
  Prep. 晋江 alone won't give Easy reading yet, hence other sources.
- **Routes**: `catalog` (owner): GET `?q&band&source&status&sort&offset`
  a page (`CatalogPage`: items, counts by band, sources, the last crawl),
  `?id=` one; POST `{ id, status }`, `{ level }`, `{ search }`,
  `{ crawl }`, `{ explore: { xx, sd, lx, isfinish, keywords, sort, page } }`,
  `{ add: { url, title? } }`
  (`ExplorePage`: items, page, pages, more, hidden). Muse's `agent/catalog` (same token) hands in items from
  other sources with their sample text or link (up to 25 at once; 晋江
  novels are refused, they come in by themselves), marks `{ done: [url] }`,
  DELETE `{ urls }`; GET gives its brief and the items the owner wants.
- **Storage** (made on first use): `chongfuxi_catalog` (an item: url,
  source, kind, `ext_id`, title, creator, image, summary, tags, units,
  score, `meta` jsonb with pitch, genre, finished, size, favourites,
  vipFrom and the reader link; names, bag, tokens, chars, first_known,
  known, new_words, known_at, level_error, levelled_at, status) and
  `chongfuxi_catalog_crawl` (the cursor and the last run's report). Up to
  `CATALOG_MAX` (20,000) items.
- Tested on a local Postgres against live 晋江 (`pgt/cat3.mts`: a crawl
  page indexed and levelled, the cursor, paging, bands, search, levelling
  on demand, levels rising as words are learnt and the cache following,
  marks, re-indexing keeping levels and marks, 晋江's search, Muse's
  hand-in and removal; `pgt/explore3.mts`: a filtered page indexed whole,
  the filters holding, paging, levels and marks kept, Not for me left out,
  bad values read as Any, a word with no match) and in the browser at
  360px, light and dark, with the replies stubbed (Explore: the sheets,
  a tag, the address surviving a reload, the next page at the foot, a
  book's tag, Clear all). The covers' hosts weren't reachable from the
  session, so the fallback covers were what it saw.
- Next: the suggestion engine (from what is wanted, read and how it went),
  more sources through Muse (YouTube, shows), and processing a whole book
  once one is chosen.

## Lists written by the owner's agent (Muse)

The owner's agent writes word lists through `/api/chongfuxi/agent/lists`
(`app/api/chongfuxi/agent.ts`), at the owner's request. Every method needs
`Authorization: Bearer <CHONGFUXI_AGENT_TOKEN>` (set on Vercel, at least 32
characters, a stray space or newline around it trimmed; compared in constant
time; unset or short, nothing gets in and the answer is 503 "agent token not
set on the server", so it can be told from a wrong token's 401):
a bearer secret over HTTPS, since Vercel offers no client certificates for
this. The owner's login is never involved, so the token is the agent's only.

- **POST** `{ lists: [{ path, words, replace? }] }`, up to 50 lists of 500
  words. `path` nests with "/" ("Travel/Airport" or `["Travel",
  "Airport"]`) and always lives under the top-level **Muse** list
  (`MUSE_LIST`; a leading "Muse" is taken as that), so the agent can never
  touch the Pleco, textbook or Spotify lists; at most 6 levels, 60
  characters a level, "/" inside a name made "／". Each word is filed under
  the list as a Spotify song's are: one not in the corpus comes in as a list
  word with CC-CEDICT's definitions, a deck word just gets the list; a word
  that isn't Chinese, is over 12 characters, or that neither the corpus nor
  the dictionary knows is skipped and named back. `replace: true` writes
  the list whole: what isn't given is taken off it and off its lists below.
  Nothing joins the deck or unlocks. Answers `{ written: [{ list, words,
  fresh, removed, skipped }] }`.
- **GET**: every Muse list with its words, in the deck or not.
- **DELETE** `{ path }`: the list and those below it taken off every word;
  the words stay.
- In the app the Muse lists sit under "From your content" beside Spotify
  (`source: "muse"`), browsed, added, learnt and reviewed like any list.

**Muse's daily page** (`app/api/chongfuxi/musepage.ts`,
`components/MusePage.tsx`; the owner: "give muse very generic, atomic tools
to work with and it can choose how to layout an additional review
everyday… full freedom", not in the main review, and not replacing the
episode analyser). Muse lays out one page a day from blocks and reads what
it needs through small data tools; everything the owner does on a page
comes back to it, so it can make less of what goes unused.

- **Write** (same token): GET `/api/chongfuxi/agent/muse` gives `day`,
  `brief` (every block and tool, and to use what was done; it opens by
  telling Muse that Write it in Chinese is now the main thing on the tab,
  to write those first through agent/paragraph, and to make the page
  complement them, following up on what the tries show, not repeating
  the same translation practice or words), `written`, and
  the last 7 pages with their blocks and every event on them. POST `{
  title, note?, style: scroll | steps, blocks, day?, model? }` keeps that
  day's page (`chongfuxi_muse_page`, made on first use; posting again
  replaces it, its events kept by block id). `checkBlocks` keeps each
  block only in a shape the app can draw and names the rest back in
  `dropped` by place (b9, b8.2 inside a fold): a page with nothing left is
  refused. Ids are Muse's, else by place.
- **Blocks** (`MuseBlock` in `lib/api.ts`, at most 60): heading; text (Muse's
  prose, blank lines between paragraphs, **bold**, `words` linked to their
  pages); callout (a label, info / good / warn); passage (Chinese Muse wrote
  or quoted from the web, `en` lined up by paragraph, a source link, words to
  underline: marked against the deck when opened, as the analyser marks it,
  every word tappable with Word page ›, 🔊 Listen, English a paragraph at a
  tap); cards (up to 40 of the review's card shapes, checked by drill.ts's
  `checkCard`: a row with how far it got, opening the cards full screen,
  "Go over the N missed"); ask (a question in Chinese answered by voice or
  typing, `check: now` graded at once by the app's model at Look up's model
  and effort against the passage it is `about`, or the page; `check: muse`
  kept for Muse to answer on the next page, "Kept for Muse"); words (with
  reading, meaning and standing: Known, Learning, On a list, New; each
  opening its page); figures (up to 8 tiles); link; episode (opens it, the
  page coming back after); fold (folded blocks, one level).
- **Steps or scroll**: `steps` shows one heading's section at a time with
  "Next · <the next heading>" (a `done` event each), `scroll` the whole page.
- **What was done** (`chongfuxi_muse_event`, made on first use; route
  `muse` POST, owner): the page opened, each card answered (`idx`, got or
  missed, what was given), words tapped in a passage, answers (with the
  grade when checked), a fold opened, a link or episode followed, steps done.
- **Data tools** (same token): GET `/api/chongfuxi/agent/muse/data?what=`
  `stuck` (words to revive; its `fresh`, the new words on the Learn
  ladder, is empty since Learn went, and the brief says so),
  `paragraphs` (the latest Write it in Chinese paragraphs, Muse's and the
  app's, with every graded try), `words` (up to
  12 words' whole word pages), `log` (the review log between two days, at
  most 3000 answers), `week` (the weekly figures, `weekFigures`), `lookups`,
  `known` (strong words and the day's targets) and `sentences` (the
  owner's sentences holding words); POST `…/muse/measure` `{ text }` or `{
  url }` (how readable it is, the words not known, and a page's text to
  quote from). The older material routes (drill, notes, reading, episodes,
  week, story) stay as more data.
- **龙库 as data** (the owner asked for a read API so Muse can see which
  chengyu syllables to learn next, then: "I don't want longku to be
  opinionated on what to learn next, that's muses job"): GET
  `/api/longku/read` (`longku/lib/read.ts`), public like 龙库's bank, so no
  token. It ranks nothing: `bank` (each word with pinyin, gloss, syllables,
  tier, recalls, misses, strength, added, last recalled, due), `removed`
  (`longku_excluded`), `syllables` (every one, alphabetical: yours starting
  and ending there, the corpus's, `comesUp`, the share of usage ending
  there) and `measures` (words, chains by `minChains`, playability, dead
  ends). `?corpus=zhi,ji&per=30` (up to 40 syllables, 200 words each; ü as
  ü or v) adds the corpus words starting on each, by frequency, marked
  `held` / `removed`, with `chainChange` if added. Named in Muse's brief.
- **Owner only, reads too** (route `muse`, GET `?list=1` the pages, else a
  day's, the latest by default, filled in): a page may quote the web, and
  the app is otherwise readable by anyone.
- Nothing on it touches a schedule or goes into the main review.
- Tested against a local Postgres (writing, the block check, filling,
  events, answers kept for Muse, the data tools) and in the browser with a
  stand-in page, scroll and steps, light and dark at 360px. Not yet run
  with Muse or with an answer graded by the model.

**The daily story** (`/api/chongfuxi/agent/story`, same token; no screen
of its own since Muse's page, its material still there): GET gives
the day's material (`storyMaterial`): `day` (the owner's study day, by the
UTC offset of their last answer, turning over at `ROLLOVER_HOUR`), `targets`
(the stuck words, up to 8, the new words on the Learn ladder, and up to 6 of
the weakest due, each with pinyin, gloss and `why`), `known` (up to 200 deck
words strong for 30+ days, to write the rest with), `brief` (how to write
it) and `written`. POST `{ title, paragraphs: [{ zh, en }], day?, model? }`
keeps it as that day's story (one already there replaced; up to 3
paragraphs, 600 characters of Chinese each; refused without Chinese), its
targets the material as it stands then.

**Muse's review** (`app/api/chongfuxi/drill.ts`, `/api/chongfuxi/agent/drill`,
same token; the owner's ask: cards made from their "specific problem areas",
with "the freedom to make any type of card"). GET gives the material
(`drillMaterial`): `day`, `brief` (the card shapes and how to write them),
`written`, and the problem areas: `stuck` (the words to revive with their
category, why and partner), `notes` (what was written after a Forgot, 30
days), `trips` (sentences forgotten with the words tapped), `lookups` (with
the owner's verdict and note), `attempts` (their own kit sentences graded
almost or wrong), `last` (the last review, card by card, and how each went,
so Muse can follow up) and `known` (strong words to write the rest with).
POST `{ title?, note?, cards, day?, model? }` keeps up to `DRILL_MAX` (40)
cards as that day's review (one already there replaced, its results with
it); Muse can write once a day or whenever it likes. A card is one of six
shapes (`DrillCard` in `lib/api.ts`, checked by `checkCard`, anything else
dropped and counted back as `dropped`), each with `focus` (its words), `why`
(the problem it aims at) and `explain` (shown after answering):
**flip** (front, back, hint: anything at all), **cloze** (a sentence with
`___`, its English, options or none), **choice** (2–6 options, the index of
the right one), **order** (the pieces in order; the app shuffles them),
**produce** (English to Chinese, said out loud, then "One way to say it"
and `accept` shown and self-graded: typing was taken out, since a sentence
has too many right versions to match and the owner's correct 慢慢地走 was
struck through),
**listen** (read aloud by the phone's zh-CN voice, then shown).

The first review (36 cards) showed what goes wrong, and the brief now
makes Muse check each card against it: exactly one right answer (搭, 坐 and
乘 all fit 她要___火车), distractors that are the real confusion, not filler
(乘客 for 乘坐), nothing giving it away, the actual failure tested, one angle
per word, an explanation of why the near misses are wrong. The owner chose
this over a check by the app's model. `checkCard` also drops what code can
see: duplicate options, an order card of single characters or under 6
characters (来 日 方 长), and a hint whose parts are in the prompt or answer
("theme, subject" on "The theme of this article…").

Its own screen (`DrillView`, "Today's review" heading Muse reviews) was
taken out for Muse's page, whose cards blocks take the same shapes, drawn
by `DrillCardView` in `components/Drill.tsx`; the material route stays as
data for Muse. As it was: each card in its own way. A card that can
tell (cloze or choice picked, order checked, produce typed) marks Got it or
Missed as suggested; the owner still taps one. Each answer is kept, the
latest per card (`chongfuxi_drill_answer`, route `drill`, POST owner only;
GET, anyone, the latest review with its results). It opens on the first
card not yet answered; the end shows the score, the missed with what to take
from each, and "Go over the N missed". Nothing touches a schedule.

**Reading with retelling** (`app/api/chongfuxi/reading.ts`,
`components/Reading.tsx`; the owner's idea: "muse could find native content
to get me to read", with production by retelling, which the owner chose
over typed cards). Muse finds real Chinese written for natives (articles,
posts, YouTube videos with Chinese captions), checks each link with POST
`/api/chongfuxi/agent/reading/check` `{ url }` (`checkLink`: the page or
captions fetched as the text analyser fetches them and measured against
the deck: `known`, the share of word occurrences known, `readable`,
`chars`, `newWords`, and `fits`, inside `READING_TARGET`, 90–98% known),
and hands the picks in with POST `/api/chongfuxi/agent/reading` `{ items:
[{ url, why, questions: [{ zh, en }] }] }` (up to `READINGS_MAX`, 5, a day;
1–4 questions each; a link that can't be fetched or has no Chinese
question is named back in `failed`). GET there gives the material: `brief`,
`target`, `focus` (stuck and new words), `today` and `recent` (two weeks:
opened, finished, the words tapped, each retelling with its grade). Same
token as the lists.

Its screen (`ReadingView`, Read on Muse reviews) was taken out for Muse's
page, where a piece is a passage block and its questions ask blocks; the
answer box (`Question` in `components/Reading.tsx`) stays, for those and
for episodes. As it was: only the link, why, the questions and how it
measured were kept (`chongfuxi_reading`): the text is fetched again when it is opened (kept
half an hour in the server's memory, `FETCH_KEEP_MS`, so reading then
retelling fetch once), and opening one (route `reading?id=`) is owner only,
since the app is readable by anyone and the pieces aren't ours to serve.
The list of links is public. On the Muse reviews screen they come first,
under **Read** (the latest day's), each with its site, % known, length,
Muse's why and its state (New, Started, Read, N/M retold, Retold); Today's
Muse reviews button counts those not yet read ("2 to read"). A piece opens
full screen with every word marked as the analyser marks it (not known,
still learning), a tap giving reading and meaning with Word page ›; the
words tapped that aren't known go back (`tapped`), and "Done reading ·
retell it" marks it finished and scrolls to the questions. Each question
(its English on a tap) takes an answer in Chinese, said through the
phone's speech recognition (zh-CN, `webkitSpeechRecognition`, "🎙 Say it")
or typed, and Check grades it at Look up's model and effort
(`gradeRetell`, never lower): correct / almost / wrong, whether it fits
what the piece says (`understood`), how a native would say what was meant,
and why; every try is kept (`chongfuxi_retell`) and shown under the
question, newest first. Speech recognition slips are to be ignored by the
grader, real word mistakes not. Tested with a stand-in page and model
reply: the cloud session can't reach the web.

**Notes, answered** (`app/api/chongfuxi/notes.ts`, `components/Notes.tsx`;
the owner: "I will mark a card wrong and explain which word I thought it
was… I'm basically asking an ai but we don't ever use those notes"). A
note written after a Forgot (`chongfuxi_review.comment`) is a question
Muse now answers. GET `/api/chongfuxi/agent/notes` (same token) gives the
unanswered ones, oldest first, up to 60 (`?all=1` for every note), each
with the card's word (pinyin, gloss), the sentence, the words tapped, the
note and the words it names with their meanings, plus `brief` and `left`.
POST `{ answers: [{ id, partner, difference, pair: { mine, theirs } }] }`
keeps them (`chongfuxi_note_answer`, made on first use): every answer is
kept, several to a note if Muse answers again; the partner must be Chinese
and not the word itself, each pair sentence must hold its word (else the
pair is dropped), and an unknown id or empty difference is named back in
`failed`.

- **Named words, no AI** (`namedIn`): each run of Chinese in a note, whole
  if it is a corpus word or a CC-CEDICT headword, else the longest words
  inside it, the card's own word left out ("thought it was 发现" → 发现).
  With Muse's partners, they vote for Words to revive's Mixed up partner
  at 2 votes a note, as strong as a lookup (`notePartners` in
  `stuckWords`), so a note alone files the word under Mixed up.
- **On the card** (`cardAnswers`, `answered` on `SessionCard`): Read and
  Recall backs show the answers to notes on the word's cards or naming it
  as the partner, newest first, two at most: "You thought 发现" (or "Taken
  for this on 发觉" on the partner's card), the difference and the pair,
  in Recall's colour, until the word is got right `RESCUE_CLEAR` (2) times
  in a row after the answer, like a kit's hook.
- **On the word page**: "Your notes" (`noteEntries`, `notesForWord`):
  notes on its cards, on sentence cards where it was marked as the
  trouble, naming it, or answered with it as the partner, each with every
  answer, newest first. "Where it tripped you" keeps the sentences.
- **The list**: "Your notes" on Muse reviews ("N of M answered by Muse"),
  full screen (`NotesView`, route `notes`, readable by anyone, 50 at a
  time): every note newest first, its kind, word (opening its page), the
  sentence, what was written, and every answer, or "Muse hasn't answered
  this yet".
- Muse's review material carries `answered` (the latest answer to recent
  notes) so it can test those pairs.

**The weekly debrief** (`app/api/chongfuxi/week.ts`, `components/Week.tsx`;
the owner picked it from Muse's next steps): the app counts the week and
Muse says what it means, so the figures are always true. GET
`/api/chongfuxi/agent/week` (same token; `?to=YYYY-MM-DD`, the week's last
study day, today's by default) gives `brief`, `written` and `figures`
(`weekFigures`): for the seven study days ending `to`, beside the seven
before, the days studied, minutes (the gaps between answers in a session,
those over 3 minutes left out as breaks, as for the pace), answers by kind
and got; then words through Learn (`learned_at`), word cards that passed 21
days' stability (`MATURE_DAYS`), words forgotten twice or more, the words to
revive now, lookups, notes, Muse's review answers, and each episode's share
of words known at the start and end of the week (the last measure before it,
else the first in it). POST `{ to?, title, sections: [{ kind: better | stuck
| looked | focus | note, title, text, words }], focus, model? }` keeps it as
that week's (`chongfuxi_week`, made on first use, one a week, a second
replacing it) with the figures as they stand then; up to 8 sections, text
900 characters, words only Chinese; refused with no section with text. In
the app (route `week`, the latest, readable like the rest of the log) it is
a row at the top of Muse reviews' list, "Weekly debrief" with its dates and
the New badge (`week:<at>`), opening full screen: Muse's title, four tiles
(cards answered, got it %, minutes, days studied), each up or down on last
week, a line of the rest, Muse's sections with their words opening word
pages, the words it will aim at, and the week's words folded away
(forgotten most, matured, learnt, episodes). That screen (`Week.tsx`) was
taken out a day later for Muse's page: the figures are the `week` data
tool, and a debrief is something Muse may lay out on a page.

**Getting ready to watch a drama** (`app/api/chongfuxi/episodes.ts`,
`components/Watch.tsx`; the owner: "pre study a script or subtitles, using
my corpus as a backbone and muse analysis helping", e.g. 隐秘的角落 episode
1). Choices the owner made: Muse finds the subtitles; the lines stay out of
sentence cards for now; spoilers are fine; and scenes to scrub through "like
YouTube chapter feature".

- **In** (same token): POST `/api/chongfuxi/agent/episodes` `{ show,
  episode, subtitles, english?, title?, source?, video? }`, SRT asked for (timed,
  the commonest; plain lines have no times for the chapter bar).
  `parseSubtitles` reads SRT, VTT, ASS or plain lines: tags and `\N`
  dropped, traditional made simplified (`simplified`), a bilingual line's
  English kept as its `en`, the Chinese deduplicated, up to `LINES_MAX`
  (3000). `english`, an English file of the same release (the owner wanted
  the translation at hand), is put onto the lines by time (`addEnglish`):
  each English cue to the line it overlaps most, or the nearest within a
  second (`NEAR_MS`), after any English the line has; the material's
  `english` counts the lines that got one, so Muse can tell a file timed to
  another release. One row per show and episode
  (`chongfuxi_episode`, made on first use); sending it again replaces the
  lines and clears the prep. Refused without Chinese.
- **Delete** (same token): DELETE `/api/chongfuxi/agent/episodes?id=`
  (or a body `{ id }` or `{ show, episode }`, exact; `?dry=1` or `{ dry:
  true }` only counts) (`deleteEpisode`): the episode's row (lines, prep,
  line notes, blurbs, video, offset) and every row keyed to it
  (`EPISODE_CHILDREN`: retellings, practice cards, progress, chapters and
  their retellings, words prepped, lines previewed) and its milestone, in
  one transaction, answering the rows removed per table. Words it added to
  the deck stay, and a Muse page that named it draws "An episode". Added
  when the owner re-filed two short videos under the show Reels and the
  old copies had to go.
- **Material**: GET there lists them; `?id=` gives `brief`, every line (index,
  time, Chinese) and up to 400 words not known, each with its count and up to
  4 lines it is in (`episodeMaterial`). Measured as the text analyser
  measures (`analyse`, one paragraph a line), names counting as known.
- **Prep**: POST `/api/chongfuxi/agent/episodes/prep` `{ id, words: [{ word,
  tier: must | nice | skip, keep?, note }], names, scenes: [{ start, title, summary,
  summaryEn, notes, question? }], questions: [{ zh, en }], model? }` (`writePrep`).
  Scenes are sorted by `start`, the first forced to 0, out-of-range ones
  dropped, at most 40; questions at most 8. A scene's `title` is a short
  Chinese title and `titleEn` its English (the owner wanted the chapters
  named in full and in Chinese; episodes prepped before have English in
  `title`). Any of words, names, scenes and questions left out of a post
  keeps what was there, so the scenes can be sent again alone. The must-know words are written
  whole to the Muse list `Muse/<show>/<episode>` (`writeList`, `replace`), so
  they learn and review like any list. Until it is prepped, scenes are cut
  at pauses of 8 s or more with at least 8 lines between (`autoScenes`).
- **Cast** (the owner: "a place for all the characters… at the top of
  the script"): the prep takes `cast: [{ name, who }]` (at most
  `CAST_MAX`, 40; each name also counts as a name), and the episode sends
  `cast` (`castOf`: Muse's, then any other names with no who), each
  name's reading from the subtitles' words, else each character's. A
  "Characters · N" chip comes first in the Script's strip, before the
  chapters (the owner asked for it there; it was a list at the top of the
  script), with the first three names, opening the whole cast in a sheet
  (`CastList`): each name large (a tap says it), its pinyin and who they
  are. At the first chapter the strip sits at its left, the chip in view.
- **Names count as known, whole** (the owner, from Before you watch: "a
  lot of the characters I got were part of character names, which I feel
  like shouldn't be weighted heavily, or not included"; `lib/names.ts`,
  `readNames`, in `measure` and `lineWords`): the splitter often cut a
  name (张东升 as 张 + 东升), and the pieces counted as words not known, so
  they were cards, unknown words and a lower known share. Now a run of two
  to four words that spells one of Muse's names or cast is joined back
  into the name, a known token; and a name nobody listed is found by its
  shape: a common surname (or 小 / 老 / 阿) then a given name of one or
  two characters (not 的 了 说 你 and such), the whole not a dictionary
  word (老师, 小心), something in it not known, said in at least
  `NAME_SEEN` (2) lines; between a two- and a three-character run the one
  said more wins (严良 over 严良你), the longer on a tie. Names found so
  join the Characters list with no who. `measure` also took only Muse's
  `names` as names, not its cast (now `namesOf`, both). Muse's brief asks
  for every name, minor ones and nicknames too, since a listed name is
  sure.
- **Names are graded leniently** (the owner: "I likely won't know the
  characters"): a chapter retelling or an episode question is graded with
  the cast and names (`namesOf`) and `NAMES_LENIENT` in reading.ts's
  `gradeAnswer`: a missing, wrong or homophone name, pinyin, or a
  description in its place is fine when it's clear who is meant, and a
  name alone never makes it almost or wrong.
- **Study notes on hard lines** (the owner: for the hard sentences, "a
  blurb when opening up the sentence… with everything I need there in one
  place"): POST `/api/chongfuxi/agent/episodes/blurbs` `{ id, blurbs: [{
  i, meaning, literal?, parts?: [{ zh, text }], tip? }], replace? }`
  (`writeBlurbs`, one a line, `chongfuxi_episode.blurbs`, at most
  `BLURBS_MAX`). The material lists `hard` (lines with `HARD_NEW` (2) or
  more words not known, or a trouble word) and `blurbed`, and the brief
  asks for one on every hard line. Shown first in the line's panel
  (`BlurbCard`, "✦ Muse on this line"): the meaning said naturally, how
  it is built literally, its parts (each Chinese part opening its word
  page) and one thing to take away; the line is marked ✦ in the script
  like a note, and ✦ Next note steps through both.
- **Line notes, like Genius** (the owner wanted it to work like Genius
  does for lyrics, with Muse writing from what it knows they have trouble
  with): POST `/api/chongfuxi/agent/episodes/lines` `{ id, lines: [{ i,
  quote?, kind, text, words? }], replace? }` (`writeLineNotes`, in as many
  posts as Muse likes; a note replaces the one on its line, `replace` drops
  the rest; kept as `chongfuxi_episode.notes`, up to 1500). `kind` is
  trouble, slang, grammar, culture, meaning or listening (else meaning);
  `quote` must be a run of the line as written, else the note is on the
  whole line. The material gives Muse `trouble` (`troubleIn`: the episode's
  words that are stuck words, with their category and why, else forgotten
  in 30 days, else written about after a Forgot in 90, each with the lines
  it is said in), each line's count of new words, and the lines already
  annotated; the brief has it annotate the trouble lines first, then slang,
  grammar, culture, meaning and listening.
- **Must-knows count as new** in the episode while they aren't in the deck
  (`mustNew`, `standingIn`), even when they read through their parts: the
  owner saw 福利院 marked Known, read as 福利 + 院 by the unlock rule for a
  known word with something added (准备好了), though Muse had picked it as
  a word to learn. Elsewhere a word known only through its parts says so
  in the line panel: "From its parts", and "Not in your deck: read as 福利
  + 院" (`parts` on `LineWordInfo`, the deck words it splits into, longest
  first).
- **Grading a line** by its words (no model): **Clear** (every word known),
  **Learning** (known, some still being learnt), **1 new**, **2+ new**
  (`gradeOf` in `Watch.tsx`), shown as a bar down each line's left in the
  Sentence green, Read blue, amber and red, as a stacked bar on each
  chapter's chip, and as the episode's share of each on the Words tab.
- **On screen** (owner only, since subtitles aren't ours to serve; the list
  of episodes is public): "Watch" rows on Muse reviews (show, episode,
  length, lines, % known, Prepped or Waiting for Muse), **by show** (the
  owner found every episode on one page badly organised; `EpisodeRows`,
  `byShow`): a show of two or more is one row (its name, how many
  episodes, the range known, how many wait for Muse, a New badge while
  folded) folding open onto its episodes, indented, without the show's
  name; a show of one stays its episode's row. Shows run by their latest
  change; a show whose episodes are all numbered (E01, Ep 2, 第3集) in
  order, any other (Reels) newest first. A show folds open by itself
  while it has something new, until the owner folds one; then what is
  open is kept on the device (`cfx-watch-open`). Figures wrap between
  themselves, never inside one. Today's Muse reviews
  button shows for them too. **Deleting one** (the owner asked to do it in
  the app, not only through the agent): a quiet bin in the episode's top
  bar (owner only) asks first (`cf-confirm`: its lines, Muse's prep and
  notes, the video, practice and progress go; words it added and lines
  saved to the sentences stay; back or Keep it closes the question), then
  POST `episodes` `{ id, delete: true }` (`deleteEpisode`, as the agent's
  DELETE) and back to the list, loaded afresh. An episode (`EpisodeView`) is one screen like
  an app, not a page that scrolls (the owner's ask): a bar on top (close,
  the show and episode, "% known" opening Words), then two tabs (Script,
  Words; Practice was a third until the owner had it taken out, below):
  - **Script**: the chapters fixed under the tabs (`ChapterStrip`): the
    scrub bar (as before, its time and title showing only while scrubbing)
    and a chip per chapter (start, the whole title on up to two lines,
    its English under it while English is on, its lines' grades; the tip while scrubbing shows it whole too), scrolled
    sideways, the chapter in view lit and brought to the middle. Under it
    the whole script scrolls on its own: a key (the grades, ✦ for Muse,
    the English switch), then each chapter's heading (time, % known, title,
    what happens folded to two lines, a tap opening it with the English and
    Muse's notes) and its lines: time, ✦ when Muse has a note, the words
    marked as the analyser marks them, must-knows stronger, the owner's
    trouble words with a red wavy underline, the run Muse's note quotes on
    a grey wash, the English under it (blurred until tapped with English
    off). A chip scrolls the script to its chapter (the chapters it glides
    past aren't lit one by one); scrolling lights the chapter in view.
  - **Scrubbing** (`ChapterBar`; the owner found the first version didn't
    work well): dragging along the bar moves the script with the finger,
    line by line, to the line said at that time (`lineAt`), with no
    animation to fight it; the tip shows the time, the chapter and that
    line. A tap jumps there. A playhead on the bar shows where the script
    is (the first line at its top) as it is read or scrolled. The first
    version only jumped on letting go, to the chapter's start, by a smooth
    scroll that lit every chapter on the way; and every jump (a chip, a
    line, the bar) read row positions with `offsetTop`, which
    `content-visibility: auto` on each chapter makes relative to the
    chapter, so jumps landed in the wrong place. Positions are now read
    from the screen (`topIn`).
  - **Watching with the video** (the owner: "line up the subtitles with
    the YouTube video embedded in our app"). An episode has a YouTube video
    (`chongfuxi_episode.video`; Muse gives `video` with the subtitles or
    POSTs `{ id, video }` to agent/episodes, the owner pastes a link from
    "▶ Add the YouTube video" (POST `episodes` `{ id, video }`), and a
    source that is a YouTube link counts; `setEpisodeVideo`), and an
    `offset` (`offset_ms`: video time minus subtitle time, for subtitles
    timed to another release). With one, the Script tab has the video
    over the chapters (`VideoBar`, YouTube's IFrame player API loaded once,
    `loadYouTube`), played inline, and its clock (every `VIDEO_TICK`, 250
    ms, less the offset) lights the line being said (`is-saying`) and,
    while following, keeps it in the middle of the script. **Scrolling the
    script scrubs the video** (the owner: "scrolling through the script to
    make the subtitle in the middle the active one and have the video play
    from there"): while a finger or wheel moves it (and its momentum, each
    scroll event keeping it the hand's for `HAND_KEEP`, 400 ms), the line
    at the focus is lit as the one said (`focusLine`: the middle, or the
    first line's middle at the very start, sliding down to the middle over
    the first half screen, so the opening lines can be picked) and the
    video's clock leaves the script alone; `SCRUB_SETTLE` (220 ms) after
    it comes to rest, the video seeks to that line and plays
    (`VideoControl.play`), and following carries on from there. It used to
    stop following instead, with "↓ Follow" to bring it back. A line's
    time plays from there, a chip from its chapter, the scrub bar from where
    it is let go (the video's clock doesn't move the script while
    scrubbing). Opening a line pauses it. Sync nudges the offset half a
    second at a time (`NUDGE`), kept for the episode; Hide takes the
    picture away and keeps it playing. The speed button (`SpeedButton`, `useSpeed`;
    the owner wanted the speed easy to change) steps 1× → 0.75× → 0.5× →
    1.25× a tap (`SPEEDS`, slower first, for listening), filled when not
    1×, remembered on the device (`cfx-video-speed`) and set on the player
    when it is ready; a chapter's Watch step has it too. Tested with a stand-in player: the
    cloud session can't reach YouTube.
  - **A line laid open, like Genius** (`LineView`; the owner: tapping a
    sentence should open "the same genius window" as a walk's stop): a tap
    on a line, or a word in it, opens it over the episode (back or ×
    closing it, ‹ › a line before or after, the video paused): its clip
    from the video (`LineClip`), then `StopCard`: the line with its words
    marked (a tap on a word opens its page), the English blurred until
    tapped, every word in the line not in the deck (the plan's words
    first, `planWords`, ticked as the plan suggests; the others from the
    line's tokens with `looks`, unticked: new ones, and words of two or more
    characters the episode sends as `outside`, not deck words though they
    read as known through their parts or were prepped for the show, since
    the owner found 摇号 (摇 + 号) not offered; names left out; "N new words
    · Add all to deck"), Muse's study note
    (`BlurbCard`) and line note (`NoteCard`). "Add N to deck" sends the
    ticked ones (`learnEpisodeWord`, `keep`) and the episode is fetched
    again; "Next line ›" moves on. It replaced the line panel at the foot
    of the screen (`LinePanel`: each word's cards, kit hook, notes and
    lookups, all on the word's page too).
  - **Walk this chapter** (`ChapterWalk`; the owner asked for something
    "more immersive and conducive for learning the specific items in
    context", heard from the video rather than a made-up voice, and "a way
    to go through the chapter and all the difficulties and Muse's
    thoughts"; then for it as an icon on the chapter): footprints and a
    count at the right of each chapter's heading in the Script, opening
    the chapter's hard lines one at a time over the episode, in story order
    (`walkStops`: a line with Muse's study note or line note, a key word
    at its first line in the chapter (`plan.chapters[c].words`, at most
    `CHAPTER_WORDS` (5)), a trouble word, or two or more new words). Each
    stop plays the line from the video (`LineClip`: from `CLIP_BEFORE`
    (400 ms) before it to `CLIP_AFTER` (300 ms) after, then paused,
    however it was started; "From the line before" for its lead-in, the
    episode's speed, and ↺ Again last, a large filled pill at the right
    end, under the right thumb (the owner's ask); the phone's voice only
    with no video). "‹ Back" by the count steps back to the stop before
    (the owner's ask), shown laid open; one put off with Again later
    leaves its later place.
    A stop with key words first shows the line with them blanked, "Listen
    for the missing word"; Show lays it open as `StopCard` does for any
    line. Got it learns its key words (into the deck or for the show, as
    ticked) and the other words ticked for the deck (`learnWords`), Again
    later brings the stop back `WALK_BACK` (3) stops on; the end says how
    many went where, "Back to the script". **The owner chooses what joins
    the deck** (their ask: "let me choose which word I wanna keep in my
    deck"): each word's Deck tick (`useKeeps`, `Keeps`), as the plan
    suggests until changed, remembered per episode on the device
    (`cfx-ep-keep:<id>`). A word learnt is sent at once (POST `episodes`
    `{ id, learnt, keep, day }`, `learnEpisodeWord`): kept, into the deck
    (one addition, source `episode:<show> <episode>`), a new Read card due
    at once like any new word (it was marked through Learn and due the
    next study day until Learn went); for the show, kept in
    `chongfuxi_episode_prepped`, never in the deck, counted in the episode
    as still being learnt (`standingIn`), so readiness rises
    (`coverage.prepped`).
  - **Practice, taken out** (the owner: "just remove the practice
    section", once the walk was on the Script): a tab with the chapter
    round (Prep, later the walk; Watch, the chapter's stretch of the video
    with its lines lit; Check, three lines heard then a retelling graded
    by the model; Done, marking it), the whole-episode plan with its word
    drill (`PrepDrill`), and listening through the trouble lines. The
    server still has their parts (the plan, `chapterStep`'s retelling,
    `chongfuxi_episode_chapter`, the listening deck), unused by the app.
  - **Words**: readiness and its graph, how the lines read, then
    **every word by how often it's said** (the owner asked for it; `FrequencyList`): counted in the
    browser from the script's own words, most said first, each with a
    dot for how it stands (new amber, learning blue, known green, a name
    a ring), the reading and meaning where the episode's words have them,
    its HSK levels in one split pill before the count ("● 6 | ● 3.0
    7–9", each with its level's colour; the owner picked it from mockups,
    https://claude.ai/artifact/GpogPQiF5NBdzT5BuqKRR7, over two full pills
    under the meaning; `hsk` on the episode, from the lists each word is
    on, only words with one),
    and "×12"; All / New / Learning / Known filters with their counts, New
    first, 40 at a time, a tap opening the word's page. The must-knows
    ("Learn before watching", with a link to their Muse list) were above it
    until the owner had them taken out; they still mark the script and
    fill the list. Then the names. (A "Show N more words not known" button
    went with the must-knows: those words are under New.)
  - **After** (Muse's questions on the whole episode, graded as a
    reading's retelling) was a fourth tab until the owner had it taken
    out; the questions stay in the prep and Muse's material, and a
    chapter's Check still retells it.
- **Heard in your episodes, on the cards** (the owner: relate the cards
  "as I was learning and reviewing to the episodes that I have"): a Read
  or Recall card's back, once revealed, ends with the lines of the
  owner's episodes its word is said in (`HeardIn` in `Watch.tsx`, GET
  `episodes?heard=<word>`, `heardIn` in episodes.ts, owner only as the
  subtitles are): up to `HEARD_MAX` (3), one from each episode before a
  second from any, the shortest first, words of two or more characters
  only (a lone character turns up inside every other word); each its
  show, episode and time, the line with the word marked, its English
  blurred until tapped, and ▶ playing it from the video (`LineClip`, with
  the line before for its lead-in; the phone's voice when the episode has
  no video), one at a time. Fetched once per word while the app is open;
  nothing shows for a word no episode says.
- **Before you watch** (the owner: "a way to review unknown words, hard
  sentences before watching the whole thing… different than the per
  chapter review. That one is in depth. This is just a quick overview…
  even if I'm not ready for it, I have seen some of the new words
  before… the number of cards to be studied, which will eventually go
  down to 0 once my comprehension is 100%. I don't want these new cards
  added to my deck"; `components/Preview.tsx`, owner only): the first
  chip on the Script's strip, before Characters, with how many cards are
  left ("15 cards", "✓ All seen" at none) and the episode's known share
  under it (`KnownShare`: `coverage.known`, floored to a tenth, as every
  known share in an episode now is: the top bar, the Words tab, chapter
  headings and the Watch rows, `share` in Watch.tsx; whole percents
  rounded showed 99.6% as 100%), in amber
  under `READY_SHARE` (98%) and green at it or above, the owner's ask;
  the pass's header shows it too, rising as words are got or added there
  (the known share less the times the words still left are said). The cards (`previewCards`,
  worked out from the episode as sent): every word of it not known yet
  (a token still `unknown`: names read as known, words learnt for the
  show as learning), Muse's must-knows first, then the most said; and
  every hard line, two or more of those words (`HARD_NEW`), not looked
  over yet, in story order. A round takes `PREVIEW_ROUND` (20), a hard
  line after every three words; Keep going takes the next. Each card:
  Show, then Not yet (back three cards on, `AGAIN_BACK`) or Got it. A word
  shows alone, then its reading and meaning, the first line it is said in
  with its English blurred until tapped, and that line heard
  from the video (`LineClip`). A line plays first, its new words dotted
  under in amber, then shows its English, Muse's study note and its new
  words. **Nothing joins the deck unless asked**: Got it on a word learns it for the
  show only (POST `episodes` `{ id, learnt, keep: false, day }`, as the
  walk does unticked: `chongfuxi_episode_prepped`), so it reads as
  learning in the episode, the known share rises and its lines get
  easier (a line no longer hard when it comes up is passed); Got it on a
  line is kept (POST `{ id, previewed: i }`, `previewLine`,
  `chongfuxi_episode_preview`, made on first use, sent back as
  `previewed`; cleared when new subtitles are sent, since they number
  their lines afresh). "Not yet" rather than Again, which the clip's
  replay button already says. **Adding from it** (the owner: "I want the
  ability to add them to my deck from the page, including sentences
  which should get added with the appropriate tags"): once shown, a word
  card's headword opens its word page as a review card's does (`Word`
  with `onOpen`, a faint › after it; it was a "Word page ›" button, and
  the owner asked for the cards' way), and it has + Add to deck (POST `{ id, learnt, keep: true, day }`: one
  addition, a new Read card due at once), and each new word under a
  line card + Deck; an added word is known, so it is done here (its
  buttons become Next) and its lines get easier. Both cards have + Add
  sentence for their line (POST `{ id, addLine: i }`, `addEpisodeLine`):
  the line joins the owner's sentences through `ingestSentences`, with
  its English, tagged with two sources, the show ("隐秘的角落") and the
  show and episode ("隐秘的角落 E01"), so Cards › Sentences filters by
  either; it is readable now or locked until its words are known, and a
  sentence card as it unlocks; one already there only gains the tags, and
  one under three characters is refused. The card then says the tags and
  what keeps it locked; lines already among the sentences say "In your
  sentences" (`saved` on the episode, matched by their characters).
  Leaving it (× or back) reads the episode again, so the count follows. The walk stays the in-depth way through a
  chapter. Tested on a local Postgres and in the browser with a stand-in
  player.
- **Clips, scrolled like TikTok** (the owner: "scroll through parts of
  chapters or whole episodes as if it's tiktok, to help me test my
  comprehension, maybe organized by what words are waiting for review or
  recently reviewed or having trouble"; `components/ClipFeed.tsx`, GET
  `episodes?feed=<mode>[&id=]` with the study day, `clipFeed` in
  `app/api/chongfuxi/clipfeed.ts`, owner only as the subtitles are).
  Opened from "Clips" beside Muse's Watch heading (every episode, on Due)
  or the phone-and-play icon in an episode's top bar (that episode, on
  This episode, at the chapter in view). Full screen: the video fixed on
  top, one player for the whole feed that loads each clip's video in turn
  (`loadVideoById`), and under it a clip a screen, snapping as it is
  swiped up (`scroll-snap`); a clip plays as it comes to rest, stopping
  at its end as `LineClip` does, the phone's voice for one with no video.
  The text starts hidden ("Did you catch it?", how many lines and of the
  set's words); Show it lays the lines open, the set's words marked and
  listed with reading and meaning, each opening its page, the English
  blurred until tapped; then Missed it / Got it, which moves to the next.
  ↺ Again at the right end, under the thumb. The tally ("3 / 4 caught")
  is on the screen only: nothing is written, nothing touches a schedule.
  Sets (chips across the top): **Due** (deck words with a Read or Recall
  card due today, not waiting for Learn, the most overdue first),
  **Recent** (answered in the last `RECENT_DAYS`, 3), **Trouble**
  (forgotten or tapped in a forgotten sentence in the last
  `TROUBLE_DAYS`, 30, the most often first), **Just learnt** (through
  Learn in the last `LEARNT_DAYS`, 14), each across every episode or,
  from an episode, that one; and **This episode**: its lines in order,
  cut into clips of up to `CLIP_LINES` (3) lines and about
  `EPISODE_CLIP_MS` (10 s), at any gap of `CLIP_GAP` (1.5 s) or more,
  marked with the words due, forgotten or just learnt. A word set's
  clips: every line saying one of its words (two to six characters, as
  written; a lone character is in every other word), with the line before
  and after when they run on (a gap under `CLIP_GAP`); the words take
  turns, most urgent first, each taking its best clip not yet taken
  (another episode than its first, one with a video, the most of the
  words, the shortest), up to `PER_WORD` (2) each and `FEED_MAX` (80) in
  all. Not run against real episodes or YouTube: tested on a local
  Postgres and with a stand-in player.
- **Readiness over time** (the owner wanted to see it go up): each measure
  is kept, one row per study day, the latest that day winning
  (`chongfuxi_episode_progress`: words known, known with the must-knows,
  lines readable, must-knows left; `record`). An episode is measured when
  opened, and reading the episode list measures up to `MEASURE_ON_LIST` (3)
  not yet measured today (`measureStale`), so the graph grows on days it
  isn't opened. Nothing is filled in for days before the first measure.
  Under the readiness figures, a line chart (`ProgressChart`): the three
  shares by date, words known blue, with must-knows amber and dashed, lines
  readable green, from a round step under the lowest to 100%; a tap or drag
  picks the nearest day, its values in the legend and the must-knows left
  under it.
- Tested against a local Postgres (parsing, prep, the list, coverage) and in
  the browser with stand-in data: the cloud session can't fetch subtitles.

## Books: a chapter to read

The owner asked for "a Genius-style annotated reader for Chinese text" that
fits their own vocabulary, with an easier version of the text to read first.
On Muse, "Read" lists books by chapter (`components/Books.tsx`); Add a chapter
takes pasted text or a link. It is episodes over again and uses their parts:
`app/api/chongfuxi/books.ts` (its top comment says which), `lib/books.ts` for
what the two sides share, `bookrewrite.ts` for the app's own writing.

What the owner decided, as they said it:

- **Two versions, not three**: 简单版 and 原文 ("is two better in general?").
  `LEVELS` in `lib/books.ts` holds which there are; 进阶版 (level 2) is still
  described there, so adding 2 to the list brings it back.
- **No easy version once 原文 is over 98% known** (`OWN_FEET`): no switch, no
  model call. One already part read can be finished.
- **Nothing rewrites itself.** They wanted the easy version to follow their
  vocabulary, then: "forget the rebuilding now? … we rebuild only when makes
  sense". So it is written once and kept. When what is unread has become
  clearly too easy (`outgrown`), a small Refresh rewrites the unread part, on
  a press.
- **A whole chapter in one version, then the other**, with progress kept for
  each. Finishing 简单版 offers 原文 from the top; the retelling questions come
  after 原文 (`QUESTIONS_AFTER`).

How it works:

- A chapter is cut into chunks (paragraph groups, `chunkText`), and chunk N of
  one version tells what chunk N of the other does, so switching keeps the
  place: the chunk, and how far into it.
- 简单版 aims for 93 to 97% known (`LEVEL_BAND`; `bandFor` lifts it when the
  original is already near). The must-words stay in. Each try is measured, the
  one nearest the band is kept, `TRIES_MAX` (3) at most. The app writes it on a
  press with Look up's model and key, or the agent posts it.
- Highlights: must solid, nice dotted; Pleasure hides nice. Only the first
  time in a chapter unless "repeat" is on. A tap opens the card: over the text
  on a phone, beside it on a wide screen. In 简单版 only must-words are lit and
  they open cards too (`LEVEL_SHOWS`; the first request had no cards there).
- A tap on a sentence opens it alone, with the words in it that aren't known,
  Hear it, and the same chunk in the other version. Each sentence has a
  lasting `key` (`sentenceKey`), meant for a picture of it: not built, since
  who draws it is the owner's to choose.
- Card actions: Add to deck is the usual one-word addition (`addWords`); Book
  only leaves it be; Already know it counts the word as known in every book.
  That one is kept in `chongfuxi_book_word`, not the deck, so nothing is
  scheduled and the rest of the app's shares don't move.
- A chunk is read once it has been on screen long enough for its length.

The share known is the shared analyser's, with two things put right **here
only**: names count as known and are kept whole when the text is split
(顾三平和 was cut 顾三 + 平和), and so do words among the commonest
(`COMMON`) the owner never put in the deck. The shared measure is untouched,
since episodes, readings and their milestones lean on it; so a chapter's
figure here is higher than `agent/muse/measure` gives for the same text, and
`rawKnown` is that one.

The agent's side, same token as `agent/lists`:

- `GET agent/books` lists chapters; `?id=` is the brief for one: chunks,
  unknown words with counts, trouble words, likely names, shares.
- `POST agent/books` brings a chapter in (text, or a link the server reads).
- `POST agent/books/prep`: words must, nice or skip with `keep`, names,
  questions. The first 30 must-words are filed as `Muse/<book>/预习/<chapter>`.
- `POST agent/books/annotations`: the cards. Posting a chunk again replaces
  its own; `failed` says what wasn't taken and why.
- `POST agent/books/levels`: `{ id, chunks: [{ index, level1 }] }`, answered
  with the share known, what was too hard and whether to try again.

Without an agent a chapter still reads: unknown words are lit from the
dictionary, with no notes.

Tables (`chongfuxi_book`, `_book_chapter`, `_book_text`, `_book_progress`,
`_book_word`, `_book_retell`) make themselves on first use. The text is
somebody's book: served to the owner only, never put in the repo, test text
included (`check-books.ts` invents its own).

Tested with `check-books.ts` against a local Postgres and an invented deck,
and the screens in a simulated page with a stand-in for the model. Not yet on
a phone, against the real deck, or with the real model's rewrites.

## What the owner does, recorded

"Every interaction I make in the app should be recorded somehow." One line an
act in `chongfuxi_activity` (`app/api/chongfuxi/activity.ts`): when, which
screen, what, and where it applies the word, the grammar, the sentence, the
version and how long. Append-only and a record only: nothing reads it to
schedule, unlock or measure anything. The owner's visits only.

- Every screen: opened, left and for how long; every tap on something
  pressable, by its label; word pages opened.
- Clips: caught or missed.
- Books: opened, each chunk read and for how long, switches, cards, sentences,
  audio, word actions, answers.
- **Not** recorded: anything typed (answers and searches stay in their own
  tables), and swipes, which the review log already has when they grade.

`did(screen, act, …)` (`lib/activity.ts`) records from any handler; events go
in batches and wait on the device while offline. A screen that records its own
taps in more detail marks its root `data-records`. Read back at
`/api/chongfuxi/activity` (owner) or `agent/activity` (`?days=&screen=&word=`).

## Bug reports

The owner files bugs from any screen: a slim tab on the right edge (owner
only, above every sheet) opens a sheet at once to describe what went wrong
(the words are required). Behind it the screen is drawn as it was at the
tap, and comes along as a small screenshot unless unticked (`modern-screenshot`, from
the page itself; Android's browser lets a page capture nothing else, and
fixed bars can be misplaced when the page was scrolled). "Use one from the
phone" takes a real screenshot from the gallery instead.
Each report keeps what the app knew (`BugContext`): the screen, what the
screens on show noted about themselves (`note` in `lib/bugs.ts`: the card in
a session, Fast review's progress, the open list, a word's sheet), the
page's last errors, the viewport, the build. Stored in `chongfuxi_bug`
(made on first use), listed on Settings › Bug reports with Mark fixed / Won't fix.

**To work on them from a Claude session:**

    npx tsx chongfuxi/scripts/bugs.ts          # open ones → .bugs/<id>.md + .jpg
    npx tsx chongfuxi/scripts/bugs.ts --all
    npx tsx chongfuxi/scripts/bugs.ts --close 12 fixed "what was done"

Read each `.bugs/<id>.md` and look at its `.jpg`, fix, then close it (that
needs `CHONGFUXI_BUGS_TOKEN` in the session's environment, the same value as
on Vercel; otherwise say which to mark fixed in the app). A cloud session
needs `benji.codes` in its environment's allowed domains. `.bugs/` is
ignored by git. Reports are readable by anyone, like the rest of the log.

## 龙库 is backed by this app

龙库 (/longku, the chengyu chain game) keeps its tables (`longku_bank`,
`longku_review`, `longku_sweep`, `longku_excluded`) in this database
(`app/api/longku/db.ts` reads `CHONGFUXI_DATABASE_URL`; its old store is no
longer read). Its words are deck words here; the two keep separate schedules,
by the owner's choice: `longku_bank` holds 龙库's own game state.

- `app/api/chongfuxi/longku.ts`: `reconcileLongku` runs after anything that
  changes the deck (`addWords`, `removeWord`, `undoAddition`, a Pleco
  import): every deck word in 龙库's idiom list (`longku/data/chengyu.json`)
  is linked into 龙库 unless the owner removed it there (`longku_excluded`),
  and a 龙库 word that has left the deck leaves 龙库.
- Adding in 龙库 (`longkuAdd`, from its bank route's `add`) puts the word in
  the deck too: one addition, source `longku`, a new Read card each.
  Removing in 龙库 (`longkuRemove`) only unlinks it and remembers that; the
  deck word and its cards stay. Removing from the deck here unlinks it.
- Shown here as a 龙库 tag (card header, word sheet, new-word screens) and as
  the 龙库 list, first in Cards > Lists, marked "linked to 龙库".
- The move (Oct 2026): `longku/scripts/migrate.mjs` made the tables,
  `longku/scripts/move-to-chongfuxi.mjs` copied 89 words, 447 reviews and the
  sweep (re-runnable; newer rows win), `chongfuxi/scripts/link-longku.ts` put
  the 67 not yet in the deck into it with Read cards seeded from 龙库's record
  (`seedFromLongku`: 龙库's interval for the word's strength as stability)
  and linked 18 deck chengyu into 龙库: 107 in all.
- `scripts/check-longku.ts` checks the link against a throwaway owner.

## Pleco files

Two kinds are read, told apart by content (`lib/backup.ts`), and both come out
as the same `PlecoSnapshot`. **Import backups, not exports.**

A **backup** (`.pqb`) is SQLite ("Pleco SQL Flashcard Database", format 8).
Undocumented; `lib/pleco.ts` reads only what it needs and keeps it as stored:

- `pleco_flash_cards`: `hw` with `@` between characters, `pron` numbered pinyin
  with `@` between syllables and a space before each new word, `defn` only on
  custom cards, `dictid` -1 for custom cards.
- `pleco_flash_categories` (top level under a sentinel parent, -2 in practice)
  and `pleco_flash_categoryassigns`.
- `pleco_flash_scorefiles` and `pleco_flash_scores_<id>`: score (100–51200),
  correct/incorrect counts, first/last review time, and `history`, one digit per
  review oldest first (6 right, 2 wrong), no per-review dates.

A **card export** (`.xml`) is read by `lib/pleco-xml.ts`. It has only the cards
of the categories exported, so it lacks the scored words outside the owner's
category and the word lists: 787 readable against 2,237. It also carries
Pleco's dictionary definitions, which are licensed. Ids are hashed from
headword and pinyin; categories are paths; pinyin runs a word's syllables
together and is rewritten into the backup's convention.

What becomes a sentence: a card too long to be a word, filed under a
`sentences` or `words` category or under none. A word list gives words only,
so its long entries are skipped (`lib/corpus.ts`). At import, an unpunctuated
card that is a CC-CEDICT headword and was never studied in Pleco is skipped
too: it is a dictionary entry, not a sentence (`isEntry` in
`app/api/chongfuxi/corpus.ts`). Importing only adds, so a sentence deleted by
hand comes back on the next import unless one of these rules excludes it.

A card's own definition often ends in a tab and a digit, left over from the
word list it was brought into Pleco from; `ownDefinition` strips it.

Category roles (`lib/corpus.ts`, by top-level category): `words` (the owner's
own — ACTIVE by default), `list`, `sentences`, `ignore`. A card takes every
role of its categories, except that `ignore` only wins alone. Roles are kept on
the import row by category name and carried to the next import; there is no
role editor in the app (`scripts/ingest.ts --role "name=role"` changes one).

Known quirks of the owner's sentence decks, all handled in `lib/corpus.ts` and
`lib/segment.ts`:

- The pinyin's word breaks are the segmentation — but ~1.4% of cards carry the
  pinyin of a different sentence (shifted rows). Pinyin is only used when it
  has one syllable per character and ≥80% of checkable syllables are readings
  the character has (readings learnt from the word cards); otherwise the text
  is split by forward maximum matching and its pinyin is not to be shown.
- Polyphones are often wrong even when the pinyin fits (every 倒 is dǎo). Take
  readings from word cards or the dictionary, never from the deck.
- Traditional characters mixed in (於, 後, 怎麽): mapped to simplified using
  the cards' own simp/trad pairs, only for characters never seen in a
  simplified headword. 於 itself is still unmapped (no card pairs it).
- 【谚】 labels, erhua written as its own word (`@r5`), duplicate sentences
  (merged, keeping every source), word cards filed in sentence decks, bracketed
  optional parts (点(钟)), full-width Latin (ＡＡ制).
- Grammar-pattern cards (只有…才…, 越  越) are set aside and counted; they
  are neither words nor sentences.
- Cut short: a sentence card whose pinyin runs two or more syllables past
  its characters lost its end in the deck (参加了训练课程就有资格成为, its
  pinyin going on to 当驾驶教练, cut at a "/"; bug #9) or isn't the sentence
  its pinyin reads. `cutShort` in `lib/corpus.ts` leaves it out at import
  (97 cards in the owner's backup, nearly all in 18k HSK Sentences).
  `scripts/leave-out-cut.ts` took out the 73 an earlier import had stored
  (`leaveOutSentences` in `app/api/chongfuxi/corpus.ts`): each is kept in
  `chongfuxi_sentence_left_out` with its id and why, since review rows may
  name it; a sentence card never answered goes, one answered is retired
  with its answers kept. A sentence another deck has too, as the same
  characters, stays.

## Code

Pure, in `lib/`, shared by routes, screens and scripts:

- `pleco.ts`, `pleco-xml.ts`, `backup.ts` — a Pleco file → `PlecoSnapshot`.
- `segment.ts`, `hanzi.ts`, `corpus.ts` — snapshot + roles → words and texts.
- `anki.ts` — an Anki collection → sentences. `pinyin.ts` — word breaks from
  tone-marked pinyin.
- `texts.ts` — plain text → titles and sentences. `zip.ts` — the text files
  in a .zip, in the browser.
- `dict.ts` — CC-CEDICT lookup, from `data/cedict.txt`. Server-only: the
  definitions are copied onto word rows at import.
- `unlock.ts` — tokens + known words → blockers.
- `schedule.ts` — ts-fsrs: seeding, an answer, the interval on each button.
  Bump `SCHEDULER` whenever the same inputs would give a different result.
- `review.ts` — sentence retirement, which words lapse, blanking, the mix.
- `learn.ts` — Learn's drill: the next word, each step's sentence, what a
  pass or a miss does.
- `senses.ts` — which dictionary entry, and which of its senses, to show.
- `day.ts` — the study day. `api.ts` — what the routes send and take.
- `client.ts`, `upload.ts`, `auth-client.ts`, `outbox.ts`, `back.ts`,
  `resume.ts`, `bugs.ts` — browser side. `session.ts` —
  who the owner is.

Server, in `app/api/chongfuxi/` (functions take the connection and the owner,
so scripts run the same code as routes):

- `corpus.ts` — `ingest`, `recomputeUnlocks`, `setName`.
- `review.ts` — `getSummary`, `nextCards`, `submitReview`, meanings, flags,
  pace, the sentence and blocker lists.
- `imports.ts` — the stored files. `dictfile.ts` — loads the dictionary and
  sql.js from disk. `guard.ts` — `ownersLog` (reads) and `ownerOnly` (writes).
- `stats.ts` — `getStats`.
- `defs.ts` — `orderStoredDefs`: a word's tied dictionary entries ordered by
  its sentences.
- `learn.ts` — `wordsToLearn` (the words, where each is on the ladder, and
  their teaching sentences), `recordSteps`. Route `learn` (GET the words,
  `?list=`; POST the steps taken, owner).
- `spotify.ts` — songs as word lists: `addSong`, `moveSongLists`, `songListOf`, `songsOf`. Route `lists/spotify` (owner).
- Routes: `summary`, `session`, `sentences`, `sentence`, `blockers`, `levels`, `stats` (public); `review`,
  `meaning`, `note`, `names`, `settings`, `imports`, `imports/[id]/[idx]`,
  `imports/[id]/ingest`, `lookup`, `define` (owner).
- `next.config.ts` keeps `sql.js` external and traces its wasm and the
  dictionary into the ingest route.

Screens, in `components/`: `ChongfuxiApp` (shell), `ReviewPanel` (Today and
the session), `Learn` (the ladder: `useLadder` for the session, and a list's
drill), `CardsPanel` (`WordsPanel`, `SentencesPanel` with its sentence
page and `UnlockPanel`'s Unlock next page and blocker sheet, `ListsPanel`),
`LookupPanel` (Look up), `StatsPanel`, `SettingsPanel` (with `Algorithm`). `Sheet` in `shared.tsx` is the sheet over the
page (back, Escape, a tap outside close it). It has a grab handle and,
in dark mode, a lit top edge over a darker backdrop (`--cf-scrim`,
`--cf-sheet-edge`): the owner found the recap hard to tell from the page
behind it, the sheet and the page sharing a background.

Scripts (`npx tsx --env-file=.env.local chongfuxi/scripts/<name>`):

- `migrate.mjs` (with `node`) — apply `sql/*.sql`; idempotent.
- `ingest.ts [--import id] [--role "name=role"] [--dry-run]` — turn a stored
  file into rows.
- `check-review.ts` — the review rules, end to end against the real database
  under an invented owner that is deleted afterwards. Run it after touching
  `lib/schedule.ts`, `lib/review.ts`, `lib/unlock.ts` or anything in
  `app/api/chongfuxi/`.
- `check-books.ts` — a chapter from import to its last word action, on
  invented text under an invented owner. Run it after touching
  `app/api/chongfuxi/books.ts`, `bookrewrite.ts` or `lib/books.ts`.
- `reseed.ts [--dry-run]` — re-apply the seeding rule to cards not yet
  answered here.
- `order-defs.ts [--dry-run]` — order every word's tied dictionary entries
  by its sentences.
- `check-senses.ts` (no database) — which meaning is shown, on the cases
  the owner reported.
- `ingest-anki.ts <deck.apkg | collection.anki21> [--dry-run]` — add an Anki
  deck's sentences.
- `check-import.ts <file>` — read and sort a Pleco file, write nothing.
- `check-lookup.ts` (no database) — Look up's check, on a made-up answer.
- `bugs.ts [--all] [--close <id> <status> <note>]` — pull the bugs filed from
  the app into `.bugs/` (see Bug reports).
- `build-dict.ts <cedict.txt>` — rebuild `data/cedict.txt`.

A Pleco backup contains third-party sentence decks, and a card export contains
licensed dictionary content; never commit either. Sentences are served
read-only from the database.
