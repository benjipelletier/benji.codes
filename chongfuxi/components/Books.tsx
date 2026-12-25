"use client";

// Reading a book, a chapter at a time (app/api/chongfuxi/books.ts), like
// Genius's lyrics but for one reader: the words they don't know are
// highlighted, and a tap opens a card saying what it means here, with what
// to do about it (deck, this book only, known already). A chapter has an easy
// version and the original, lined up chunk for chunk (the owner chose two
// levels over three), so the switch at the top never loses the place. Each
// version is read, resumed and finished on its own, the easy one first and
// then the original from the top, and past 98% known there is only the
// original. The library is a group on the Muse tab.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { BookChapterListed, BookChapterView, BookMark, BookNoteKind, BookProgress, BookRewriteStep, BookWordAction, Retell } from "@chongfuxi/lib/api";
import { did } from "@chongfuxi/lib/activity";
import { LEVEL_NAME, LEVEL_SHOWS, LEVELS, OWN_FEET, QUESTIONS_AFTER, hanCount, showsTier, type BookLevel, type BookMode, type BookSentence } from "@chongfuxi/lib/books";
import { get, send } from "@chongfuxi/lib/client";
import { signInWithGoogle } from "@chongfuxi/lib/auth-client";
import { displayPinyin } from "@chongfuxi/lib/hanzi";
import * as wordpage from "@chongfuxi/lib/wordpage";
import { say } from "./Drill";
import { Question } from "./Reading";
import { Loading, Sheet, fmt, message, useBackLayer } from "./shared";

export interface Library {
  /** Null while they load, or when they couldn't be. */
  chapters: BookChapterListed[] | null;
  /** Why they couldn't be loaded. */
  error: string | null;
  retry: () => void;
}

/** The chapters there are, by book. */
export function useBooks(): Library {
  const [chapters, setChapters] = useState<BookChapterListed[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let gone = false;
    get<{ chapters: BookChapterListed[] }>("books")
      .then((r) => !gone && setChapters(r.chapters))
      .catch((e) => !gone && setError(message(e)));
    return () => {
      gone = true;
    };
  }, [tries]);
  const retry = useCallback(() => {
    setError(null);
    setTries((n) => n + 1);
  }, []);
  return { chapters, error, retry };
}

/** One decimal, rounded down, as episodes show it: 97.96% never reads as 98%. */
const share = (x: number) => {
  const tenths = Math.floor(x * 1000 + 1e-9) / 10;
  return `${Number.isInteger(tenths) ? tenths : tenths.toFixed(1)}%`;
};

/** A share in the colours episodes use: green once it can be read alone, amber before. */
function Known({ x }: { x: number }) {
  return <span className={`cf-pv-share ${x >= OWN_FEET ? "is-ready" : "is-short"}`}>{share(x)}</span>;
}

const short = (l: BookLevel) => LEVEL_NAME[l].zh;

/** How far each version is read, in a few words. */
function readSoFar(c: BookChapterListed): string[] {
  return LEVELS.flatMap((l) => {
    const p = c.progress[l];
    if (!p) return [];
    if (p.doneAt) return [`${short(l)} read ✓`];
    return p.read.length ? [`${short(l)} ${Math.round((100 * p.read.length) / c.chunks)}%`] : [];
  });
}

/**
 * The library, a group near the top of the Muse tab: each book, its chapters
 * in order, and bringing one in. Always there, loading, empty, failed or
 * signed out, each said (under Watch and silent, the owner couldn't find it).
 */
export function BookRows({ library, canWrite, onOpen }: { library: Library; canWrite: boolean; onOpen: (id: number) => void }) {
  const { error, retry } = library;
  const chapters = useMemo(() => library.chapters ?? [], [library.chapters]);
  const [adding, setAdding] = useState(false);
  const books = useMemo(() => {
    const by = new Map<number, BookChapterListed[]>();
    for (const c of chapters) by.set(c.bookId, [...(by.get(c.bookId) ?? []), c]);
    return [...by.values()];
  }, [chapters]);
  return (
    <section className="cf-revive-group cf-read-group cf-books">
      <h3 className="cf-revive-h cf-watch-h">
        Read {chapters.length > 0 && <span>{fmt(chapters.length)}</span>}
        {canWrite && chapters.length > 0 && (
          <button className="cf-link cf-clips-btn" onClick={() => setAdding(true)}>
            Add a chapter
          </button>
        )}
      </h3>
      {error ? (
        <>
          <p className="cf-error">Your chapters couldn&apos;t be loaded: {error}</p>
          <div className="cf-buttons">
            <button className="cf-btn cf-btn-ghost" onClick={retry}>
              Try again
            </button>
          </div>
        </>
      ) : !library.chapters ? (
        <Loading label="Opening your books…" />
      ) : (
        !chapters.length && (
          <>
            <p className="cf-muted cf-stuck-about">
              Bring in a chapter of a Chinese book to read it in an easy version, then as written.
            </p>
            <div className="cf-buttons">
              {canWrite ? (
                <button className="cf-btn" onClick={() => setAdding(true)}>
                  Add a chapter
                </button>
              ) : (
                <SignIn />
              )}
            </div>
          </>
        )
      )}
      {books.map((cs) => (
        <div key={cs[0].bookId} className="cf-bk-book">
          <p className="cf-bk-name">
            <b className="cf-zh">{cs[0].book}</b>
            {cs[0].author && <span className="cf-zh">{cs[0].author}</span>}
          </p>
          <ul className="cf-stuck-list cf-read-list">
            {cs.map((c) => (
              <li key={c.id}>
                <button onClick={() => onOpen(c.id)} disabled={!canWrite}>
                  <span className="cf-stuck-body">
                    <span className="cf-read-title cf-zh">{c.title}</span>
                    <span className="cf-stuck-gloss">
                      <span className="cf-fig">{fmt(c.chars)} characters</span>
                      {c.known !== null && (
                        <>
                          {" · "}
                          <span className="cf-fig">
                            <Known x={c.known} /> known
                          </span>
                        </>
                      )}
                    </span>
                    {readSoFar(c).length > 0 && <span className="cf-stuck-why cf-bk-sofar">{readSoFar(c).join(" · ")}</span>}
                  </span>
                  <span className={`cf-stuck-state is-${c.prepped ? "ready" : "none"}`}>{c.prepped ? "Prepped" : "Not prepped"}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {adding && (
        <AddChapter
          chapters={chapters}
          onClose={() => setAdding(false)}
          onAdded={(id) => {
            setAdding(false);
            onOpen(id);
          }}
        />
      )}
    </section>
  );
}

/** Signed out: the way in, here as well as in the menu, and what stopped it if it fails. */
function SignIn() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    setBusy(true);
    setError(null);
    signInWithGoogle().catch((e) => {
      setError(message(e));
      setBusy(false);
    });
  };
  return (
    <>
      <button className="cf-btn" disabled={busy} onClick={go}>
        {busy ? "Opening…" : "Sign in to add a chapter"}
      </button>
      {error && <p className="cf-error">{error}</p>}
    </>
  );
}

function AddChapter({ chapters, onClose, onAdded }: { chapters: BookChapterListed[]; onClose: () => void; onAdded: (id: number) => void }) {
  const books = [...new Map(chapters.map((c) => [c.book, c.author])).entries()];
  const [title, setTitle] = useState(books[0]?.[0] ?? "");
  const [author, setAuthor] = useState("");
  const [chapterTitle, setChapterTitle] = useState("");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The chapter is there already with another text: replacing it is asked for, since it starts it over.
  const [taken, setTaken] = useState(false);
  const link = url.trim();
  const add = async (replace: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const made = await send<{ id: number; chars: number }>("books", {
        title,
        author: author.trim() || undefined,
        chapterTitle: chapterTitle.trim() || undefined,
        text: text.trim() || undefined,
        sourceUrl: link || undefined,
        replace: replace || undefined,
      });
      did("books", "add", { item: `chapter:${made.id}`, detail: { from: text.trim() ? "text" : "link", chars: made.chars } });
      onAdded(made.id);
    } catch (e) {
      setError(message(e));
      setTaken(/Replacing it/.test(message(e)));
      setBusy(false);
    }
  };
  return (
    <Sheet label="Add a chapter" onClose={onClose}>
      <form
        className="cf-bk-add"
        onSubmit={(e) => {
          e.preventDefault();
          void add(false);
        }}
      >
        <h3>Add a chapter</h3>
        <label>
          Book
          <input className="cf-input" lang="zh" list="cf-bk-titles" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Its title" />
        </label>
        <datalist id="cf-bk-titles">
          {books.map(([b]) => (
            <option key={b} value={b} />
          ))}
        </datalist>
        {!books.some(([b]) => b === title.trim()) && (
          <label>
            Author
            <input className="cf-input" lang="zh" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="If you like" />
          </label>
        )}
        <label>
          Chapter
          <input className="cf-input" lang="zh" value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)} placeholder={link && !text ? "Left empty, the page's title" : "Its title"} />
        </label>
        <label>
          Text
          <textarea className="cf-input cf-an-text" lang="zh" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the chapter" />
        </label>
        <label>
          {text.trim() ? "Where it is from" : "Or a link to it"}
          <input className="cf-input" type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        </label>
        {error && <p className="cf-error">{error}</p>}
        <div className="cf-buttons">
          <button className="cf-btn" type="submit" disabled={busy || !title.trim() || (!text.trim() && !link) || (!!text.trim() && !chapterTitle.trim())}>
            {busy ? (text.trim() ? "Measuring it…" : "Reading the page…") : "Add it"}
          </button>
          {taken && (
            <button className="cf-btn cf-btn-quiet" type="button" disabled={busy} onClick={() => void add(true)}>
              Replace it
            </button>
          )}
        </div>
      </form>
    </Sheet>
  );
}

const KIND_LABEL: Record<BookNoteKind, string> = {
  trouble: "Your trouble",
  slang: "Slang",
  grammar: "Grammar",
  culture: "Culture",
  meaning: "Meaning",
  chengyu: "Chengyu",
  plot: "Plot",
  dialect: "Dialect",
  new: "New to you",
};
const ACTION_SAID: Record<BookWordAction, string> = { deck: "In your deck", bookOnly: "Kept for this book", known: "Known in every book" };

/** A chunk counts as read after this long in view for each of its characters, up to a most: passed through, not flicked past. */
const READ_MS_PER_CHAR = 40;
const READ_MS_MOST = 10_000;
/** How often where the reader is gets looked at, and how long a place waits before it is saved. */
const TICK_MS = 1000;
const SAVE_MS = 4000;

/** The pattern a grammar note is about: what stands before its colon. */
const patternOf = (m: BookMark) => (m.kind === "grammar" ? (m.note?.match(/^([^:：]{1,24})[:：]/)?.[1] ?? m.quote) : undefined);
const zhOf = (s: BookSentence) => s.segs.map((x) => x.t).join("");

type Open = { mark: number; sentence: BookSentence; chunk: number } | { mark: null; sentence: BookSentence; chunk: number };

/** A chapter, full screen. Owner only: the text isn't ours to show anyone else. */
export function BookReader({ id, onEnd, onOpen }: { id: number; onEnd: () => void; onOpen: (id: number) => void }) {
  const [c, setC] = useState<BookChapterView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => get<{ chapter: BookChapterView }>("books", { id }).then((r) => r.chapter), [id]);
  useEffect(() => {
    setC(null);
    window.scrollTo({ top: 0 });
    load()
      .then(setC)
      .catch((e) => setError(message(e)));
  }, [load]);
  if (!c)
    return (
      <div className="cf-bk">
        <div className="cf-fast-top">
          <Close onEnd={onEnd} />
        </div>
        <div className="cf-rescue-in">{error ? <p className="cf-error">{error}</p> : <Loading label="Opening the chapter…" />}</div>
      </div>
    );
  return <Chapter key={c.id} first={c} load={load} onEnd={onEnd} onOpen={onOpen} />;
}

function Close({ onEnd }: { onEnd: () => void }) {
  return (
    <button className="cf-close" onClick={onEnd} aria-label="Close the book">
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
        <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </button>
  );
}

function Chapter({ first, load, onEnd, onOpen }: { first: BookChapterView; load: () => Promise<BookChapterView>; onEnd: () => void; onOpen: (id: number) => void }) {
  const [c, setC] = useState(first);
  const [level, setLevel] = useState<BookLevel>(first.prefs.level);
  const [mode, setMode] = useState<BookMode>(first.prefs.mode);
  const [repeats, setRepeats] = useState(first.prefs.repeats);
  const [progress, setProgress] = useState(first.progress);
  const [open, setOpen] = useState<Open | null>(null);
  // Chunks showing the other version beneath them.
  const [peeks, setPeeks] = useState<Set<number>>(new Set());
  const [chosen, setChosen] = useState<Record<number, BookWordAction | null>>({});
  const [tapped, setTapped] = useState<string[]>(first.tapped);
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState<{ step: BookRewriteStep; level: BookLevel } | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const item = `chapter:${c.id}`;
  const has = c.state[level].has || c.text.some((t) => t[level]);
  const mine = progress[level];
  const done = !!mine?.doneAt;

  const log = useCallback((act: string, more: Parameters<typeof did>[2] = {}) => did("books", act, { item, level, ...more }), [item, level]);

  // ------------------------------------------------ where the reader is, and what has been read
  const live = useRef({ level, progress, chunk: 0, fresh: new Set<number>(), dirty: false });
  live.current.level = level;
  live.current.progress = progress;
  const dwell = useRef(new Map<number, number>());
  const saver = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const save = useCallback(
    async (more: { done?: true; again?: true } = {}) => {
      clearTimeout(saver.current);
      saver.current = undefined;
      const at = live.current;
      if (!at.dirty && !more.done && !more.again) return;
      const l = at.level;
      const read = more.again ? [] : [...at.fresh];
      at.fresh = new Set();
      at.dirty = false;
      try {
        const r = await send<{ progress: BookProgress }>("books", { id: c.id, level: l, chunk: more.again ? 0 : at.chunk, read, ...more });
        setProgress((p) => ({ ...p, [l]: r.progress }));
      } catch (e) {
        // Kept to go with the next one; only finishing says when it couldn't.
        if (live.current.level === l) read.forEach((i) => live.current.fresh.add(i));
        at.dirty = true;
        if (more.done || more.again) setError(message(e));
      }
    },
    [c.id],
  );
  const chunkEls = () => [...(text.current?.querySelectorAll<HTMLElement>("[data-chunk]") ?? [])];
  /** Just under the bar: the line being read, for keeping the place. */
  const lineY = () => (bar.current?.getBoundingClientRect().bottom ?? 0) + 24;
  const chunkAt = () => {
    const y = lineY();
    let at = 0;
    for (const el of chunkEls()) if (el.getBoundingClientRect().top <= y) at = Number(el.dataset.chunk);
    return at;
  };
  useEffect(() => {
    dwell.current = new Map();
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible" || !has) return;
      const at = live.current;
      // A finished version opened again is only looked at, until it is begun again.
      if (at.progress[level]?.doneAt) return;
      const top = bar.current?.getBoundingClientRect().bottom ?? 0;
      const chunk = chunkAt();
      if (chunk !== at.chunk) {
        at.chunk = chunk;
        at.dirty = true;
      }
      for (const el of chunkEls()) {
        const box = el.getBoundingClientRect();
        if (box.bottom < top + 20 || box.top > window.innerHeight - 40) continue;
        const i = Number(el.dataset.chunk);
        const spent = (dwell.current.get(i) ?? 0) + TICK_MS;
        dwell.current.set(i, spent);
        const need = Math.min(READ_MS_MOST, hanCount(el.dataset.zh ?? "") * READ_MS_PER_CHAR);
        const ended = box.bottom <= window.innerHeight + 8;
        if (spent < need || !ended || at.fresh.has(i) || at.progress[level]?.read.includes(i)) continue;
        at.fresh.add(i);
        at.dirty = true;
        did("books", "read", { item, level, ms: spent, detail: { chunk: i } });
      }
      if (at.dirty) saver.current ??= setTimeout(() => void save(), SAVE_MS);
    }, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, [level, has, item, save]);
  useEffect(() => {
    const opened = Date.now();
    did("books", "open", { item, level: first.prefs.level, detail: { known: first.known } });
    const away = () => document.visibilityState === "hidden" && void save();
    document.addEventListener("visibilitychange", away);
    return () => {
      document.removeEventListener("visibilitychange", away);
      void save();
      did("books", "close", { item, ms: Date.now() - opened });
    };
    // Once, as the chapter opens and closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ------------------------------------------------ keeping the place
  // Where to be once the text is drawn: a chunk, and how far down it.
  const place = useRef<{ chunk: number; part: number } | null>(!done && mine && (mine.chunk > 0 || mine.read.length) ? { chunk: mine.chunk, part: 0 } : null);
  const hold = () => {
    const chunk = chunkAt();
    const box = chunkEls()
      .find((e) => Number(e.dataset.chunk) === chunk)
      ?.getBoundingClientRect();
    // At the very top the heading is in view: nothing to hold.
    if (!box || window.scrollY < 40) return null;
    return { chunk, part: Math.max(0, Math.min(1, (lineY() - box.top) / box.height)) };
  };
  useLayoutEffect(() => {
    const to = place.current;
    place.current = null;
    if (!to) return;
    const el = chunkEls().find((e) => Number(e.dataset.chunk) === to.chunk);
    if (!el) return;
    const box = el.getBoundingClientRect();
    window.scrollTo({ top: Math.max(0, window.scrollY + box.top + box.height * to.part - lineY()) });
  }, [level, c]);

  const keep = (prefs: { level?: BookLevel; mode?: BookMode; repeats?: boolean }) => void send("books", { id: c.id, prefs }).catch(() => undefined);
  const go = (to: BookLevel, from: "switch" | "top" = "switch") => {
    if (to === level && from === "switch") return;
    void save();
    place.current = from === "switch" ? hold() : null;
    // The new version starts from where this one was, unread until it is read.
    live.current.fresh = new Set();
    live.current.chunk = place.current?.chunk ?? 0;
    setOpen(null);
    setPeeks(new Set());
    setLevel(to);
    keep({ level: to });
    log("level", { detail: { to, from: live.current.chunk } });
    if (from === "top") window.scrollTo({ top: 0 });
  };

  // ------------------------------------------------ the card
  useBackLayer(open !== null, () => setOpen(null));
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  // The card lies over the text under the bar: what was tapped is brought clear of it.
  const tappedEl = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const over = card.current?.getBoundingClientRect();
    const el = tappedEl.current?.getBoundingClientRect();
    // On a wide screen it stands beside the text, clear of it.
    if (!open || !over || !el || over.left >= el.right) return;
    if (el.top < over.bottom + 12) window.scrollBy({ top: el.top - over.bottom - 12, behavior: "smooth" });
  }, [open]);
  const openMark = (i: number, sentence: BookSentence, chunk: number, el: HTMLElement | null) => {
    if (el) tappedEl.current = el;
    setOpen({ mark: i, sentence, chunk });
    const m = c.marks[i];
    if (m.word) setTapped((t) => (t.includes(m.word!) ? t : [...t, m.word!]));
    log("card", { word: m.word ?? undefined, grammar: patternOf(m), sentence: zhOf(sentence), detail: { kind: m.kind, tier: m.tier, quote: m.quote } });
  };
  const openSentence = (sentence: BookSentence, chunk: number, el: HTMLElement) => {
    // A tap on the text with a card up puts the card away.
    if (open && open.sentence.key === sentence.key && open.mark === null) return setOpen(null);
    tappedEl.current = el;
    setOpen({ mark: null, sentence, chunk });
    log("sentence", { sentence: zhOf(sentence) });
  };
  const actionOf = (i: number) => (i in chosen ? chosen[i] : c.marks[i].action);
  const act = async (i: number, action: BookWordAction | null) => {
    const m = c.marks[i];
    if (!m.word) return;
    setError(null);
    const was = actionOf(i);
    setChosen((x) => ({ ...x, [i]: action }));
    log("word", { word: m.word, detail: { action } });
    try {
      await send("books", { id: c.id, word: m.word, action });
      refigure();
    } catch (e) {
      setChosen((x) => ({ ...x, [i]: was }));
      setError(message(e));
    }
  };
  // The shares follow a word's choice a moment later; the text and its highlights stay as they are.
  const figures = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const refigure = () => {
    clearTimeout(figures.current);
    figures.current = setTimeout(() => {
      load()
        .then((n) => setC((o) => ({ ...o, known: n.known, state: n.state, rawKnown: n.rawKnown })))
        .catch(() => undefined);
    }, 2500);
  };
  useEffect(() => () => clearTimeout(figures.current), []);

  // ------------------------------------------------ writing the easy version
  const write = async (l: BookLevel, from: number) => {
    setError(null);
    log("write", { detail: { to: l, from } });
    let step: BookRewriteStep | null = null;
    try {
      do {
        const r: { next: BookRewriteStep | null } = await send("books", { id: c.id, write: l, ...(step ? { step } : { from }) });
        step = r.next;
        if (step) setWriting({ step, level: l });
      } while (step);
      const n = await load();
      place.current = hold();
      setChosen({});
      setOpen(null);
      setC(n);
    } catch (e) {
      setError(message(e));
      // What was written so far is kept, and shown.
      load().then(setC, () => undefined);
    } finally {
      setWriting(null);
    }
  };
  const begin = (l: BookLevel, from: number) => {
    setWriting({ step: { from, to: from, tries: 0 }, level: l });
    void write(l, from);
  };
  /** The first chunk past where this version is read, which a refresh starts from. */
  const unread = (l: BookLevel) => {
    const p = progress[l];
    if (!p || p.doneAt) return 0;
    return Math.min(c.chunks - 1, Math.max(-1, ...p.read, l === level ? chunkAt() : p.chunk) + 1);
  };

  const offered = c.offered.includes(level) ? c.offered : [...c.offered, level].sort();
  const other = offered.find((l) => l !== level && c.text.some((t) => t[l])) ?? null;
  const shown = (i: number) => {
    const a = actionOf(i);
    return a !== "known" && showsTier(level, mode, c.marks[i].tier);
  };
  const added = c.marks.flatMap((m, i) => (m.word && actionOf(i) === "deck" ? [m.word] : []));
  const readShare = (l: BookLevel) => (progress[l]?.doneAt ? 1 : (progress[l]?.read.length ?? 0) / c.chunks);

  return (
    <div className={`cf-bk${open ? " has-card" : ""}`} data-records="">
      <div className="cf-bk-top" ref={bar}>
        <div className="cf-bk-line">
          <Close onEnd={onEnd} />
          <p className="cf-bk-title cf-zh">
            <b>{c.title}</b>
            <span>{c.book}</span>
          </p>
          <div className="cf-bk-mode" role="group" aria-label="Highlights">
            {(["study", "pleasure"] as BookMode[]).map((m) => (
              <button
                key={m}
                className={mode === m ? "is-on" : ""}
                aria-pressed={mode === m}
                onClick={() => {
                  setMode(m);
                  keep({ mode: m });
                  log("mode", { detail: { to: m } });
                }}
              >
                {m === "study" ? "Study" : "Pleasure"}
              </button>
            ))}
          </div>
        </div>
        {offered.length > 1 ? (
          <div className="cf-bk-levels" role="group" aria-label="Version">
            {offered.map((l) => (
              <button key={l} className={level === l ? "is-on" : ""} aria-pressed={level === l} onClick={() => go(l)}>
                <span className="cf-zh">{short(l)}</span>
                <small>{c.state[l].has && c.state[l].known !== null ? <Known x={c.state[l].known!} /> : writing?.level === l ? "Writing…" : "Not written"}</small>
                {progress[l]?.doneAt && <em aria-label="read">✓</em>}
                <i style={{ width: `${readShare(l) * 100}%` }} aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : (
          <div className="cf-bk-levels is-one">
            <p>
              <span className="cf-zh">{short(3)}</span> <Known x={c.state[3].known ?? 0} /> known, so there is no easy version any more
              <i style={{ width: `${readShare(3) * 100}%` }} aria-hidden="true" />
            </p>
          </div>
        )}
        {open && (
          <div className="cf-bk-card" ref={card} role="dialog" aria-label={open.mark === null ? "Sentence" : (c.marks[open.mark].word ?? c.marks[open.mark].quote)}>
            {open.mark === null ? (
              <SentenceCard
                s={open.sentence}
                marks={c.marks}
                visible={(i) => actionOf(i) !== "known"}
                onMark={(i) => openMark(i, open.sentence, open.chunk, null)}
                other={other}
                peeking={peeks.has(open.chunk)}
                onPeek={() => {
                  const on = !peeks.has(open.chunk);
                  setPeeks((p) => {
                    const next = new Set(p);
                    if (on) next.add(open.chunk);
                    else next.delete(open.chunk);
                    return next;
                  });
                  if (on) log("peek", { sentence: zhOf(open.sentence), detail: { chunk: open.chunk } });
                }}
                onHear={() => {
                  say(zhOf(open.sentence));
                  log("hear", { sentence: zhOf(open.sentence) });
                }}
                onClose={() => setOpen(null)}
              />
            ) : (
              <MarkCard
                m={c.marks[open.mark]}
                action={actionOf(open.mark)}
                onAct={(a) => void act((open as { mark: number }).mark, a)}
                onHear={(w) => {
                  say(w);
                  log("hear", { word: w });
                }}
                onClose={() => setOpen(null)}
              />
            )}
          </div>
        )}
      </div>

      <div className="cf-bk-in">
        <Intro c={c} level={level} repeats={repeats} onRepeats={(on) => (setRepeats(on), keep({ repeats: on }), log("repeats", { detail: { on } }))} />
        {error && <p className="cf-error">{error}</p>}
        {level !== 3 && !writing && c.state[level].has && c.state[level].outgrown && c.canWrite && (
          <div className="cf-bk-refresh">
            <p>
              You&apos;ve outgrown this version: <Known x={c.state[level].known ?? 0} /> known.
            </p>
            <button className="cf-btn cf-btn-ghost" onClick={() => begin(level, unread(level))}>
              {unread(level) > 0 ? "Refresh the rest" : "Refresh"}
            </button>
          </div>
        )}
        {writing && (
          <p className="cf-bk-writing" role="status">
            Writing {short(writing.level)} for the words you know: {fmt(Math.round((100 * writing.step.from) / c.chunks))}% done{writing.step.tries > 0 && `, try ${writing.step.tries + 1}`}
          </p>
        )}
        {!has && !writing && (
          <section className="cf-bk-none">
            <p>
              <b className="cf-zh">{short(level)}</b> tells the same story in short sentences and words you know, and keeps the chapter&apos;s must-know words.
            </p>
            {c.canWrite ? (
              <button className="cf-btn" onClick={() => begin(level, 0)}>
                Write it for my words
              </button>
            ) : (
              <p className="cf-muted">Muse can write it.</p>
            )}
          </section>
        )}
        {has && (
          <div ref={text} className={`cf-bk-text is-${level === 3 ? "original" : "easy"}`}>
            {c.text.map((chunk, i) => (
              <section key={i} data-chunk={i} data-zh={(chunk[level] ?? []).flat().map(zhOf).join("")}>
                {chunk[level] ? (
                  <Paragraphs
                    ps={chunk[level]!}
                    marks={c.marks}
                    shown={shown}
                    settled={(k) => actionOf(k) !== null || c.marks[k].inDeck}
                    repeats={repeats}
                    cards={LEVEL_SHOWS[level].cards}
                    open={open}
                    onMark={(k, s, el) => openMark(k, s, i, el)}
                    onSentence={(s, el) => openSentence(s, i, el)}
                  />
                ) : (
                  <p className="cf-muted">This part isn&apos;t written yet.</p>
                )}
                {peeks.has(i) && other && chunk[other] && (
                  <div className="cf-bk-peek">
                    <p className="cf-bk-peek-h">
                      <span className="cf-zh">{short(other)}</span>
                      <button className="cf-link" onClick={() => setPeeks((p) => new Set([...p].filter((x) => x !== i)))}>
                        Hide
                      </button>
                    </p>
                    {chunk[other]!.map((p, k) => (
                      <p key={k} className="cf-zh">
                        {p.map(zhOf).join("")}
                      </p>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
        {has && (
          <End
            c={c}
            level={level}
            done={done}
            progress={progress}
            offered={offered}
            tapped={tapped}
            added={added}
            onDone={() => {
              void save({ done: true });
              log("finish");
            }}
            onAgain={() => {
              dwell.current = new Map();
              live.current.chunk = 0;
              void save({ again: true });
              log("again");
              window.scrollTo({ top: 0 });
            }}
            onLevel={(l) => go(l, "top")}
            onOpen={onOpen}
            onAnswer={(q, right) => log("answer", { detail: { q, grade: right } })}
            onEnd={onEnd}
          />
        )}
      </div>
    </div>
  );
}

/** Above the text: how much of it is known and how that is counted, and the words to learn first. */
function Intro({ c, level, repeats, onRepeats }: { c: BookChapterView; level: BookLevel; repeats: boolean; onRepeats: (on: boolean) => void }) {
  const left = c.teach.filter((w) => !w.inDeck && w.action !== "known").length;
  return (
    <header className="cf-bk-intro">
      <h2 className="cf-zh">{c.title}</h2>
      <p className="cf-muted">
        {fmt(c.chars)} characters · <Known x={c.state[3].known ?? 0} /> of <span className="cf-zh">原文</span> known
      </p>
      {c.teach.length > 0 && (
        <details className="cf-bk-fold">
          <summary>
            Words to learn first <span>{fmt(left)}</span>
          </summary>
          <ul className="cf-bk-teach">
            {c.teach.map((w) => (
              <li key={w.word}>
                <button onClick={() => (did("books", "teach", { item: `chapter:${c.id}`, word: w.word }), wordpage.openWordPage(w.word))}>
                  <b className="cf-zh">{w.word}</b>
                  <span>
                    {w.pinyin && <i>{displayPinyin(w.pinyin)}</i>} {w.gloss ?? w.note}
                  </span>
                  <small>{w.inDeck ? "In deck" : `×${fmt(w.count)}`}</small>
                </button>
              </li>
            ))}
          </ul>
          {c.list && <p className="cf-muted cf-zh">In your lists as {c.list}</p>}
        </details>
      )}
      <details className="cf-bk-fold">
        <summary>How it&apos;s counted</summary>
        <p>
          Counting only your deck, <span className="cf-zh">原文</span> is {share(c.rawKnown)} known. Here names count as known
          {c.names.length > 0 && <span className="cf-zh"> ({c.names.slice(0, 8).join("、")})</span>}, and so do very common words you never added
          {c.common.length > 0 && (
            <span className="cf-zh">
              {" "}
              ({c.common.slice(0, 12).join("、")}
              {c.common.length > 12 && "…"})
            </span>
          )}
          .
        </p>
        {level !== 3 && c.state[level].band && (
          <p>
            <span className="cf-zh">{short(level)}</span> aims for {share(c.state[level].band!.min)} to {share(c.state[level].band!.max)}.
          </p>
        )}
        <label className="cf-bk-check">
          <input type="checkbox" checked={repeats} onChange={(e) => onRepeats(e.target.checked)} />
          Highlight a word every time it comes, not only the first
        </label>
      </details>
      {!c.prepped && !c.annotated && <p className="cf-muted">Muse hasn&apos;t prepped this chapter yet, so its cards come from the dictionary.</p>}
    </header>
  );
}

/** A chunk's paragraphs: its highlights to tap, and every sentence too. */
function Paragraphs({
  ps,
  marks,
  shown,
  settled,
  repeats,
  cards,
  open,
  onMark,
  onSentence,
}: {
  ps: BookSentence[][];
  marks: BookMark[];
  shown: (i: number) => boolean;
  settled: (i: number) => boolean;
  repeats: boolean;
  cards: boolean;
  open: Open | null;
  onMark: (i: number, s: BookSentence, el: HTMLElement) => void;
  onSentence: (s: BookSentence, el: HTMLElement) => void;
}) {
  return (
    <>
      {ps.map((p, i) => (
        <p key={i} className="cf-zh">
          {p.map((s, j) => (
            <span key={j} className={`cf-bk-s${open?.mark === null && open.sentence.key === s.key ? " is-open" : ""}`} onClick={(e) => onSentence(s, e.currentTarget)}>
              {s.segs.map((x, k) => {
                if (x.m === undefined || !shown(x.m) || (x.again && !repeats)) return x.t;
                const cls = `cf-bk-m is-${marks[x.m].tier}${settled(x.m) ? " is-settled" : ""}${open?.mark === x.m ? " is-open" : ""}`;
                return cards ? (
                  // A span, not a button, so a long one breaks across lines as text does.
                  <span
                    key={k}
                    role="button"
                    tabIndex={0}
                    className={cls}
                    onClick={(e) => {
                      e.stopPropagation();
                      onMark(x.m!, s, e.currentTarget);
                    }}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" && e.key !== " ") return;
                      e.preventDefault();
                      onMark(x.m!, s, e.currentTarget);
                    }}
                  >
                    {x.t}
                  </span>
                ) : (
                  <span key={k} className={cls}>
                    {x.t}
                  </span>
                );
              })}
            </span>
          ))}
        </p>
      ))}
    </>
  );
}

function CardClose({ onClose }: { onClose: () => void }) {
  return (
    <button className="cf-close cf-bk-card-x" onClick={onClose} aria-label="Close the card">
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
        <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </button>
  );
}

/** What a highlight means here, and what to do about it. */
function MarkCard({ m, action, onAct, onHear, onClose }: { m: BookMark; action: BookWordAction | null; onAct: (a: BookWordAction | null) => void; onHear: (w: string) => void; onClose: () => void }) {
  const head = m.word ?? m.quote;
  const dialect = m.kind === "dialect" || m.kind === "slang";
  const said = m.inDeck && !action ? "In your deck" : action ? ACTION_SAID[action] : null;
  return (
    <>
      <CardClose onClose={onClose} />
      <p className="cf-bk-tags">
        <span className={`is-${m.tier}`}>{m.tier === "must" ? "Must know" : "Nice to know"}</span>
        <span>{KIND_LABEL[m.kind]}</span>
        {m.keep && <span className="is-keep">Keep</span>}
      </p>
      <p className="cf-bk-head">
        <button className="cf-zh" onClick={() => (m.word && m.addable ? wordpage.openWordPage(m.word) : onHear(head))}>
          {head}
        </button>
        {m.pinyin && <span>{displayPinyin(m.pinyin)}</span>}
        <button className="cf-link" onClick={() => onHear(head)}>
          Hear it
        </button>
      </p>
      <p className="cf-bk-gloss">{m.gloss ?? "Not in the dictionary."}</p>
      {m.note && <p className="cf-bk-note">{m.note}</p>}
      {m.trouble && m.kind !== "trouble" ? <p className="cf-bk-note">Trouble: {m.trouble}</p> : m.trouble && <p className="cf-bk-note">{m.trouble}</p>}
      {dialect && !m.keep && <p className="cf-bk-note is-dim">Recognise it; no need for a card.</p>}
      {m.word && (
        <div className="cf-bk-acts">
          {said ? (
            <p>
              {said}
              {action && action !== "deck" && (
                <button className="cf-link" onClick={() => onAct(null)}>
                  Undo
                </button>
              )}
            </p>
          ) : (
            <>
              {m.addable && (
                <button className={m.keep ? "is-main" : ""} onClick={() => onAct("deck")}>
                  Add to deck
                </button>
              )}
              <button className={m.keep || !m.addable ? "" : "is-main"} onClick={() => onAct("bookOnly")}>
                Book only
              </button>
              <button onClick={() => onAct("known")}>Already know it</button>
            </>
          )}
        </div>
      )}
    </>
  );
}

/** A sentence tapped: its new words, hearing it, and the same part in the other version. */
function SentenceCard({
  s,
  marks,
  visible,
  onMark,
  other,
  peeking,
  onPeek,
  onHear,
  onClose,
}: {
  s: BookSentence;
  marks: BookMark[];
  visible: (i: number) => boolean;
  onMark: (i: number) => void;
  other: BookLevel | null;
  peeking: boolean;
  onPeek: () => void;
  onHear: () => void;
  onClose: () => void;
}) {
  const words = [...new Set(s.segs.flatMap((x) => (x.m !== undefined && visible(x.m) ? [x.m] : [])))];
  return (
    <>
      <CardClose onClose={onClose} />
      <p className="cf-bk-sent cf-zh">{zhOf(s)}</p>
      {words.length > 0 ? (
        <ul className="cf-bk-words">
          {words.map((i) => (
            <li key={i}>
              <button onClick={() => onMark(i)}>
                <b className="cf-zh">{marks[i].word ?? marks[i].quote}</b>
                <span>{marks[i].gloss}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cf-muted">No new words in this one.</p>
      )}
      <div className="cf-bk-acts">
        <button onClick={onHear}>Hear it</button>
        {other && (
          <button onClick={onPeek} aria-pressed={peeking}>
            {peeking ? "Hide" : "See"} this part in <span className="cf-zh">{short(other)}</span>
          </button>
        )}
      </div>
    </>
  );
}

/** Under the text: finishing this version, then the original after the easy one, or the questions and the next chapter after the original. */
function End({
  c,
  level,
  done,
  progress,
  offered,
  tapped,
  added,
  onDone,
  onAgain,
  onLevel,
  onOpen,
  onAnswer,
  onEnd,
}: {
  c: BookChapterView;
  level: BookLevel;
  done: boolean;
  progress: BookChapterView["progress"];
  offered: BookLevel[];
  tapped: string[];
  added: string[];
  onDone: () => void;
  onAgain: () => void;
  onLevel: (l: BookLevel) => void;
  onOpen: (id: number) => void;
  onAnswer: (q: number, grade: string) => void;
  onEnd: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const next = offered[offered.indexOf(level) + 1] ?? null;
  const p = progress[level];
  const last = level === QUESTIONS_AFTER || !next;
  const looked = tapped.filter((w) => !added.includes(w));
  return (
    <footer className="cf-bk-end">
      {!done ? (
        <button className="cf-btn" onClick={onDone}>
          I&apos;ve read <span className="cf-zh">&nbsp;{short(level)}</span>
        </button>
      ) : (
        <p className="cf-bk-done">
          <b>
            <span className="cf-zh">{short(level)}</span> read ✓
          </b>
          {p && p.times > 1 && <span>{fmt(p.times)} times</span>}
          <button className="cf-link" onClick={onAgain}>
            Read it again
          </button>
        </p>
      )}
      {done && next && (
        <button className="cf-btn" onClick={() => onLevel(next)}>
          Now read <span className="cf-zh">&nbsp;{short(next)}&nbsp;</span> from the top
        </button>
      )}
      {(looked.length > 0 || added.length > 0) && (
        <section>
          <h3>Words from this chapter</h3>
          <WordChips label="Added to your deck" words={added} />
          <WordChips label="Looked at" words={looked} />
        </section>
      )}
      {last && c.questions.length > 0 && (
        <section>
          <h3>Tell it back</h3>
          {done || asking ? (
            c.questions.map((q, i) => (
              <Question
                key={i}
                question={q}
                q={i}
                initial={c.retells.filter((r) => r.q === i)}
                canWrite
                check={async (answer) => {
                  const { retell } = await send<{ retell: Retell }>("books", { id: c.id, q: i, answer });
                  onAnswer(i, retell.grade);
                  return retell;
                }}
              />
            ))
          ) : (
            <p className="cf-muted">
              {fmt(c.questions.length)} questions once you&apos;ve read it.{" "}
              <button className="cf-link" onClick={() => setAsking(true)}>
                Show them now
              </button>
            </p>
          )}
        </section>
      )}
      {last && c.next && (
        <button className="cf-btn cf-btn-ghost" onClick={() => onOpen(c.next!.id)}>
          Next: <span className="cf-zh">&nbsp;{c.next.title}</span>
        </button>
      )}
      <Remove id={c.id} onGone={onEnd} />
    </footer>
  );
}

function WordChips({ label, words }: { label: string; words: string[] }) {
  if (!words.length) return null;
  return (
    <p className="cf-bk-chips">
      <span>{label}</span>
      {words.map((w) => (
        <button key={w} className="cf-lk-wchip cf-zh" onClick={() => wordpage.openWordPage(w)}>
          {w}
        </button>
      ))}
    </p>
  );
}

/** Taking a chapter out, asked twice: its notes and progress go with it. */
function Remove({ id, onGone }: { id: number; onGone: () => void }) {
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!sure)
    return (
      <button className="cf-link cf-bk-remove" onClick={() => setSure(true)}>
        Remove this chapter
      </button>
    );
  return (
    <div className="cf-bk-sure">
      <p>Its text, cards and progress go. Words you added to your deck stay.</p>
      <div className="cf-buttons">
        <button
          className="cf-btn cf-btn-danger"
          onClick={() =>
            void send("books", { id, delete: true }).then(
              () => (did("books", "remove", { item: `chapter:${id}` }), onGone()),
              (e) => setError(message(e)),
            )
          }
        >
          Remove it
        </button>
        <button className="cf-btn cf-btn-ghost" onClick={() => setSure(false)}>
          Keep it
        </button>
      </div>
      {error && <p className="cf-error">{error}</p>}
    </div>
  );
}
