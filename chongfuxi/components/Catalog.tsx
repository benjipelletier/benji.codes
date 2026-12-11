"use client";

// The catalogue: things to read (and later watch), each guessed at a level
// for the owner from its first chapter (app/api/chongfuxi/catalog.ts). A page
// of its own from the header's menu (tab=catalog). 晋江文学城's library comes
// in by itself, nightly; a novel is levelled when it scrolls into view, a few
// at a time, and the level is worked out again against the deck each time it
// is listed. A search can ask 晋江 for titles the index lacks, and Explore
// browses 晋江's library live by pairing, era, type, status, a tag and order,
// for finding what one doesn't know to search for.
//
// Owner only: titles, blurbs and covers are other people's.

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { JJ_FACETS, JJ_SORTS, JJ_TAGS, type CatalogBand, type CatalogDetail, type CatalogItem, type CatalogPage, type CatalogSort, type CatalogStatus, type ExplorePage, type JjFacet } from "@chongfuxi/lib/api";
import { get, send } from "@chongfuxi/lib/client";
import { displayPinyin } from "@chongfuxi/lib/hanzi";
import { routeChoice, routeParam, useRouteParam } from "@chongfuxi/lib/route";
import { openWordPage } from "@chongfuxi/lib/wordpage";
import { Loading, Sheet, ago, fmt, message, type Shell } from "./shared";

type View = "open" | "explore" | "want" | "hidden";
type BandKey = CatalogBand | "unlevelled" | "all";

const BANDS: Array<{ key: BandKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "easy", label: "Easy" },
  // "Prep", not "With prep", so three chips fit a row at 360px.
  { key: "prep", label: "Prep" },
  { key: "stretch", label: "Stretch" },
  { key: "hard", label: "Hard" },
  { key: "unlevelled", label: "Not yet" },
];
const BAND_LABEL: Record<CatalogBand, string> = { easy: "Easy", prep: "With prep", stretch: "Stretch", hard: "Hard" };
const BAND_WHY: Record<CatalogBand, string> = {
  easy: "92% or more of its words known: read it as it is.",
  prep: "85–92% known: what prep is for.",
  stretch: "75–85% known: hard work, even with prep.",
  hard: "Under 75% known: not yet.",
};
const SORTS: Array<{ key: CatalogSort; label: string }> = [
  { key: "easy", label: "Easiest" },
  { key: "popular", label: "Popular" },
  { key: "new", label: "Newest" },
];
const VIEWS: Array<{ key: View; label: string }> = [
  { key: "open", label: "Browse" },
  { key: "explore", label: "Explore" },
  { key: "want", label: "Want" },
  { key: "hidden", label: "Not for me" },
];
/** Exploring 晋江: each facet's value ("" any), the one word, the order. */
type Ex = Record<JjFacet, string> & { keywords: string; sort: string };
const FACETS = Object.keys(JJ_FACETS) as JjFacet[];
const EX_ROUTE: Record<JjFacet, string> = { xx: "jxx", sd: "jsd", lx: "jlx", isfinish: "jfin" };
const SORT_FIRST = JJ_SORTS[0][0];
/** Tags shown before "More tags". */
const TAGS_SHOWN = 12;
/** Items levelled in one request, as they scroll into view. */
const LEVEL_AT_ONCE = 4;
const HAN = /[㐀-鿿]/;

const pct = (x: number) => `${Math.floor(x * 100)}%`;
/** 晋江's genre path without its first part ("原创-言情-近代现代-爱情" → "言情 · 近代现代"). */
const genreShort = (g: string | null) => (g ? g.split("-").slice(1, 3).join(" · ") : null);
const wan = (chars: number | null) => (chars ? (chars >= 10_000 ? `${Math.round(chars / 10_000)}万字` : `${fmt(chars)}字`) : null);

export function CatalogPanel({ shell }: { shell: Shell }) {
  const [view, setView] = useState<View>(() => routeChoice("cview", ["open", "explore", "want", "hidden"] as const) ?? "open");
  const [ex, setEx] = useState<Ex>(() => ({
    ...(Object.fromEntries(FACETS.map((f) => [f, routeChoice(EX_ROUTE[f], JJ_FACETS[f].values.map((v) => v[0])) ?? ""])) as Record<JjFacet, string>),
    keywords: routeParam("jkw") ?? "",
    sort: routeChoice("jsort", JJ_SORTS.map((v) => v[0])) ?? SORT_FIRST,
  }));
  const [band, setBand] = useState<BandKey>(() => routeChoice("cband", BANDS.map((b) => b.key)) ?? "all");
  const [sort, setSort] = useState<CatalogSort>(() => routeChoice("csort", ["easy", "popular", "new"] as const) ?? "easy");
  const [typed, setTyped] = useState(() => routeParam("cq") ?? "");
  const [q, setQ] = useState(typed);
  const [page, setPage] = useState<CatalogPage | null>(null);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(() => Number(routeParam("item")) || null);
  const [searching, setSearching] = useState<string | null>(null);
  const [searched, setSearched] = useState<{ q: string; found: number; added: number } | null>(null);
  const [filling, setFilling] = useState(false);
  const [source, setSource] = useState<string | null>(() => routeParam("csrc"));
  const [adding, setAdding] = useState(false);
  useRouteParam("cview", view === "open" ? null : view);
  useRouteParam("cband", band === "all" ? null : band);
  useRouteParam("csort", sort === "easy" ? null : sort);
  useRouteParam("cq", q || null);
  useRouteParam("csrc", exploringNot(view) && source ? source : null);
  useRouteParam("item", open ? String(open) : null);
  const exploring = view === "explore";
  useRouteParam("jxx", exploring && ex.xx ? ex.xx : null);
  useRouteParam("jsd", exploring && ex.sd ? ex.sd : null);
  useRouteParam("jlx", exploring && ex.lx ? ex.lx : null);
  useRouteParam("jfin", exploring && ex.isfinish ? ex.isfinish : null);
  useRouteParam("jkw", exploring && ex.keywords ? ex.keywords : null);
  useRouteParam("jsort", exploring && ex.sort !== SORT_FIRST ? ex.sort : null);
  /** A tag tapped on a book: explore 晋江 by it. */
  const exploreTag = (tag: string) => {
    setOpen(null);
    setEx((was) => ({ ...was, keywords: tag }));
    setView("explore");
    window.scrollTo({ top: 0 });
  };

  // The search waits for typing to stop.
  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 300);
    return () => clearTimeout(t);
  }, [typed]);

  const asked = useRef(0);
  const load = useCallback(
    (offset: number) => {
      const n = ++asked.current;
      setLoading(true);
      get<CatalogPage>("catalog", {
        q: q || undefined,
        band: band === "all" ? undefined : band,
        status: view,
        source: source ?? undefined,
        sort,
        offset: offset || undefined,
      })
        .then((p) => {
          if (n !== asked.current) return;
          setPage(p);
          setItems((was) => (offset ? [...was, ...p.items.filter((i) => !was.some((w) => w.id === i.id))] : p.items));
          setError(null);
        })
        .catch((e) => n === asked.current && setError(message(e)))
        .finally(() => n === asked.current && setLoading(false));
    },
    [q, band, view, sort, source],
  );
  useEffect(() => {
    if (!shell.canWrite || exploring) return;
    load(0);
  }, [load, shell.canWrite, exploring]);

  const { levelling, seen, unseen } = useLevelling(setItems);

  // ---- more as the foot comes into view.
  const foot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = foot.current;
    if (!el || !page?.more || exploring) return;
    const io = new IntersectionObserver((es) => es[0].isIntersecting && !loading && load(items.length), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [page, items.length, loading, load]);

  const searchJj = (text: string) => {
    setSearching(text);
    send<{ found: number; added: number }>("catalog", { search: text })
      .then((r) => {
        setSearched({ q: text, ...r });
        setBand("all");
        load(0);
      })
      .catch((e) => setError(message(e)))
      .finally(() => setSearching(null));
  };
  const fillNow = () => {
    setFilling(true);
    send("catalog", { crawl: true })
      .then(() => load(0))
      .catch((e) => setError(message(e)))
      .finally(() => setFilling(false));
  };
  const changed = (item: CatalogItem) => {
    // A mark moves an item out of the view it was in.
    setItems((was) => was.filter((w) => w.id !== item.id || (view === "open" ? ["new", "want"] : [view]).includes(item.status)).map((w) => (w.id === item.id ? item : w)));
  };

  if (!shell.canWrite) {
    return <p className="cf-muted cf-pad">The catalogue is Benji&apos;s only: its titles and blurbs are other people&apos;s.</p>;
  }

  const counts = page?.counts;
  const total = page?.sources.reduce((a, s) => a + s.count, 0) ?? 0;
  const canAskJj = HAN.test(q) && searched?.q !== q;

  return (
    <div className="cf-cat">
      <div className="cf-cat-head">
        <div className="cf-cat-head-row">
          <h2>Catalogue</h2>
          <button className="cf-link" onClick={() => setAdding(true)}>
            + Add a link
          </button>
        </div>
        <p className="cf-muted">
          {page ? `${fmt(total)} to read, each levelled against your words` : "Things to read, levelled for you"}
        </p>
      </div>
      {adding && (
        <AddLink
          onClose={() => setAdding(false)}
          onAdded={(id) => {
            setAdding(false);
            setView("open");
            setBand("all");
            setSource(null);
            load(0);
            setOpen(id);
          }}
        />
      )}

      <div className="cf-switch-bar">
        <div className="cf-switch" role="tablist" aria-label="Catalogue">
          {VIEWS.map((v) => (
            <button
              key={v.key}
              role="tab"
              aria-selected={view === v.key}
              className={`cf-switch-btn${view === v.key ? " is-on" : ""}`}
              onClick={() => {
                setView(v.key);
                window.scrollTo({ top: 0 });
              }}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {exploring ? (
        <Explore ex={ex} setEx={setEx} open={open} setOpen={setOpen} />
      ) : (
        <>
      <div className="cf-sfind cf-cat-find">
        <label className="cf-sfind-box">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            enterKeyHint="search"
            placeholder="Title, author, tag: 甜文, 悬疑…"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") setQ(typed.trim());
            }}
            aria-label="Search the catalogue"
          />
        </label>
      </div>
      {canAskJj && (
        <div className="cf-cat-jjs">
          <button className="cf-link cf-cat-jj" disabled={searching !== null} onClick={() => searchJj(q)}>
            {searching ? `Asking 晋江 for “${searching}”…` : `Titles on 晋江: “${q}”`}
          </button>
          <button className="cf-link cf-cat-jj" onClick={() => exploreTag(q.split(/[\s,，、]+/)[0])}>
            Explore by it ›
          </button>
        </div>
      )}
      {searched && searched.q === q && (
        <p className="cf-cat-note">
          晋江 found {fmt(searched.found)} for “{searched.q}”{searched.added ? `, ${fmt(searched.added)} new here` : ""}. They are levelled as they scroll into view.
        </p>
      )}

      {page && page.sources.length > 1 && (
        <div className="cf-cat-sources" role="radiogroup" aria-label="From">
          {[{ source: null as string | null, count: total }, ...page.sources].map((s) => (
            <button
              key={s.source ?? "all"}
              role="radio"
              aria-checked={source === s.source}
              className={`cf-cat-tag${source === s.source ? " is-on" : ""}`}
              onClick={() => setSource(s.source)}
            >
              {s.source === null ? "All" : s.source === "晋江文学城" ? "晋江" : s.source} <small>{short(s.count)}</small>
            </button>
          ))}
        </div>
      )}

      <div className="cf-cat-bands" role="tablist" aria-label="Level">
        {BANDS.map((b) => (
          <button
            key={b.key}
            role="tab"
            aria-selected={band === b.key}
            className={`cf-chip cf-cat-band is-${b.key}${band === b.key ? " is-on" : ""}`}
            onClick={() => setBand(b.key)}
          >
            {b.key !== "all" && <i aria-hidden="true" />}
            {b.label}
            <small>{counts ? short(counts[b.key]) : ""}</small>
          </button>
        ))}
      </div>

      <div className="cf-cat-sort" role="radiogroup" aria-label="Order">
        {SORTS.map((s) => (
          <button key={s.key} role="radio" aria-checked={sort === s.key} className={sort === s.key ? "is-on" : ""} onClick={() => setSort(s.key)}>
            {s.label}
          </button>
        ))}
      </div>

      {error && <p className="cf-error">{error}</p>}
      {!page && loading && <Loading label="Opening the catalogue…" />}
      {page && !items.length && !loading && (
        <div className="cf-cat-empty">
          {total === 0 ? (
            <>
              <p>Nothing here yet. 晋江文学城&apos;s library comes in by itself each night; or start it now.</p>
              <button className="cf-btn" disabled={filling} onClick={fillNow}>
                {filling ? "Fetching 晋江's library…" : "Fill it now"}
              </button>
            </>
          ) : (
            <p className="cf-muted">{view === "want" ? "Nothing marked yet: tap a book and Want to read." : view === "hidden" ? "Nothing hidden." : "Nothing matches."}</p>
          )}
        </div>
      )}

      <ul className="cf-cat-list">
        {items.map((item) => (
          <Row key={item.id} item={item} levelling={levelling.has(item.id)} onSeen={seen} onGone={unseen} onOpen={() => setOpen(item.id)} />
        ))}
      </ul>
      <div ref={foot} />
      {page && loading && items.length > 0 && <Loading label="More…" small />}

      {page?.crawl && (!source || source === "晋江文学城") && (
        <p className="cf-cat-crawl">
          From 晋江&apos;s library each night · last {ago(page.crawl.at)}: {fmt(page.crawl.report.indexed)} listed, {fmt(page.crawl.report.levelled)} levelled
        </p>
      )}

      {open !== null && <Detail id={open} onClose={() => setOpen(null)} onChanged={changed} onTag={exploreTag} />}
        </>
      )}
    </div>
  );
}

/** Levelling what scrolls into view, a few at a time, one request at a time. */
function useLevelling(setItems: Dispatch<SetStateAction<CatalogItem[]>>) {
  const waiting = useRef<Set<number>>(new Set());
  const busy = useRef(false);
  const [levelling, setLevelling] = useState<Set<number>>(new Set());
  const pump = useCallback(() => {
    if (busy.current || !waiting.current.size) return;
    const ids = [...waiting.current].slice(0, LEVEL_AT_ONCE);
    ids.forEach((id) => waiting.current.delete(id));
    busy.current = true;
    setLevelling((s) => new Set([...s, ...ids]));
    send<{ items: CatalogItem[] }>("catalog", { level: ids })
      .then((r) => setItems((was) => was.map((w) => r.items.find((x) => x.id === w.id) ?? w)))
      .catch(() => undefined)
      .finally(() => {
        busy.current = false;
        setLevelling((s) => new Set([...s].filter((x) => !ids.includes(x))));
        pump();
      });
  }, [setItems]);
  const seen = useCallback(
    (item: CatalogItem) => {
      if (item.known !== null || item.levelError || item.kind !== "novel") return;
      waiting.current.add(item.id);
      pump();
    },
    [pump],
  );
  const unseen = useCallback((id: number) => waiting.current.delete(id), []);
  return { levelling, seen, unseen };
}

/**
 * 晋江's library, asked live as its own 作品库 page filters it: pairing, era,
 * type, finished or not, one word (a tag, an author, a title) and its orders,
 * random too. 100 novels a page, the next as the foot comes into view; each
 * joins the index on the way and is levelled as it scrolls into view.
 */
function Explore({ ex, setEx, open, setOpen }: { ex: Ex; setEx: Dispatch<SetStateAction<Ex>>; open: number | null; setOpen: (id: number | null) => void }) {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [got, setGot] = useState<{ page: number; pages: number | null; more: boolean; hidden: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState(ex.keywords);
  const [pick, setPick] = useState<JjFacet | "sort" | null>(null);
  const [allTags, setAllTags] = useState(false);
  const { levelling, seen, unseen } = useLevelling(setItems);
  useEffect(() => setTyped(ex.keywords), [ex.keywords]);

  const asked = useRef(0);
  const load = useCallback(
    (page: number) => {
      const n = ++asked.current;
      setLoading(true);
      setError(null);
      send<ExplorePage>("catalog", { explore: { ...ex, page } })
        .then((p) => {
          if (n !== asked.current) return;
          setGot((was) => ({ page: p.page, pages: p.pages, more: p.more, hidden: (page > 1 && was ? was.hidden : 0) + p.hidden }));
          setItems((was) => (page > 1 ? [...was, ...p.items.filter((i) => !was.some((w) => w.id === i.id))] : p.items));
        })
        .catch((e) => n === asked.current && setError(message(e)))
        .finally(() => n === asked.current && setLoading(false));
    },
    [ex],
  );
  useEffect(() => {
    setItems([]);
    setGot(null);
    load(1);
  }, [load]);

  const foot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = foot.current;
    if (!el || !got?.more || error) return;
    const io = new IntersectionObserver((es) => es[0].isIntersecting && !loading && load(got.page + 1), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [got, loading, error, load]);

  const setWord = (w: string) => setEx((was) => ({ ...was, keywords: w.trim().split(/[\s,，、]+/)[0].slice(0, 30) }));
  const anySet = FACETS.some((f) => ex[f]) || !!ex.keywords || ex.sort !== SORT_FIRST;
  const tags = allTags ? JJ_TAGS : JJ_TAGS.slice(0, TAGS_SHOWN);
  const optsOf = (k: JjFacet | "sort"): ReadonlyArray<readonly [string, string, string]> =>
    k === "sort" ? JJ_SORTS : [["", "不限", "Any"], ...JJ_FACETS[k].values];
  const labelOf = (k: JjFacet | "sort") => (k === "sort" ? "Order" : JJ_FACETS[k].label);
  const changed = (item: CatalogItem) =>
    setItems((was) => (item.status === "hidden" ? was.filter((w) => w.id !== item.id) : was.map((w) => (w.id === item.id ? item : w))));

  return (
    <div className="cf-cat-ex">
      <p className="cf-cat-note">晋江&apos;s whole library, asked live. Pick what you like; each book is levelled as it scrolls into view.</p>
      <div className="cf-cat-facets">
        {[...FACETS, "sort" as const].map((k) => {
          const v = ex[k];
          const on = k === "sort" ? v !== SORT_FIRST : !!v;
          const shown = optsOf(k).find((o) => o[0] === v);
          return (
            <button key={k} className={`cf-cat-facet${on ? " is-on" : ""}`} onClick={() => setPick(k)} aria-label={`${labelOf(k)}: ${shown?.[2] ?? "Any"}`}>
              <small>{labelOf(k)}</small>
              <b>{shown && (on || k === "sort") ? shown[1] : "Any"}</b>
            </button>
          );
        })}
        {anySet && (
          <button className="cf-cat-facet is-clear" onClick={() => setEx({ xx: "", sd: "", lx: "", isfinish: "", keywords: "", sort: SORT_FIRST })}>
            <small>&nbsp;</small>
            <b>Clear all</b>
          </button>
        )}
      </div>

      <div className="cf-sfind cf-cat-find">
        <label className="cf-sfind-box">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            enterKeyHint="search"
            placeholder="One word: a tag, author, title…"
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              if (!e.target.value) setWord("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") setWord(typed);
            }}
            onBlur={() => typed.trim() !== ex.keywords && setWord(typed)}
            aria-label="Explore 晋江 by a word"
          />
        </label>
      </div>
      <div className="cf-cat-tagpick" role="group" aria-label="Tags">
        {tags.map((t) => (
          <button key={t} className={`cf-cat-tag${ex.keywords === t ? " is-on" : ""}`} aria-pressed={ex.keywords === t} onClick={() => setWord(ex.keywords === t ? "" : t)}>
            {t}
          </button>
        ))}
        {!allTags && (
          <button className="cf-cat-tag is-more" onClick={() => setAllTags(true)}>
            {JJ_TAGS.length - TAGS_SHOWN} more
          </button>
        )}
      </div>

      {got && (
        <p className="cf-cat-found">
          {got.pages && got.pages > 1 ? `About ${fmt(got.pages * 100)} novels` : `${fmt(items.length)} novel${items.length === 1 ? "" : "s"}`}
          {ex.sort === "9" ? ", in a random order" : ""}
          {got.hidden > 0 && ` · ${fmt(got.hidden)} you marked Not for me left out`}
        </p>
      )}
      {error && (
        <p className="cf-error">
          {error}{" "}
          <button className="cf-link" onClick={() => load(got && items.length ? got.page + 1 : 1)}>
            Try again
          </button>
        </p>
      )}
      {!got && loading && <Loading label="Asking 晋江…" />}
      {got && !items.length && !loading && <p className="cf-muted cf-cat-empty">晋江 has nothing for that. Try fewer filters or another word.</p>}

      <ul className="cf-cat-list">
        {items.map((item) => (
          <Row key={item.id} item={item} levelling={levelling.has(item.id)} onSeen={seen} onGone={unseen} onOpen={() => setOpen(item.id)} />
        ))}
      </ul>
      <div ref={foot} />
      {got && loading && <Loading label="Asking 晋江 for more…" small />}
      {got && !got.more && items.length > 0 && <p className="cf-cat-crawl">That&apos;s all 晋江 has for this.</p>}

      {pick && (
        <Sheet label={labelOf(pick)} onClose={() => setPick(null)}>
          <div className="cf-cat-opts">
            <h3>{labelOf(pick)}</h3>
            {optsOf(pick).map(([v, zh, en]) => {
              const on = ex[pick] === v;
              return (
                <button
                  key={v}
                  className={`cf-cat-opt${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  onClick={() => {
                    setEx((was) => ({ ...was, [pick]: v }));
                    setPick(null);
                  }}
                >
                  <b>{zh}</b>
                  <span>{en}</span>
                  {on && <i aria-hidden="true">✓</i>}
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
      {open !== null && (
        <Detail
          id={open}
          onClose={() => setOpen(null)}
          onChanged={changed}
          onTag={(t) => {
            setOpen(null);
            setWord(t);
            window.scrollTo({ top: 0 });
          }}
        />
      )}
    </div>
  );
}

const exploringNot = (v: View) => v !== "explore";

/** A link added by hand: a web page, a PDF of a book, a 晋江 novel. Read on the server and levelled now. */
function AddLink({ onClose, onAdded }: { onClose: () => void; onAdded: (id: number) => void }) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  const add = () => {
    if (!url.trim() || busy) return;
    setBusy(true);
    setError(null);
    send<{ id: number; added: boolean }>("catalog", { add: { url: url.trim(), title: title.trim() || undefined } }, "POST", undefined, { timeoutMs: 290_000 })
      .then((r) => onAdded(r.id))
      .catch((e) => setError(message(e)))
      .finally(() => setBusy(false));
  };
  return (
    <Sheet label="Add a link" onClose={onClose}>
      <form
        className="cf-cat-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <h3>Add a link</h3>
        <p className="cf-muted">A web page, a PDF of a book, a 晋江 novel. It&apos;s read now and levelled against your words; only its words are kept.</p>
        <label>
          <span>Link</span>
          <input ref={field} type="url" inputMode="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} disabled={busy} />
        </label>
        <label>
          <span>Title (optional)</span>
          <input type="text" placeholder="Taken from the page" value={title} onChange={(e) => setTitle(e.target.value)} disabled={busy} />
        </label>
        {error && <p className="cf-error">{error}</p>}
        <button className="cf-btn" type="submit" disabled={busy || !url.trim()}>
          {busy ? "Reading it…" : "Add and level"}
        </button>
        {busy && <p className="cf-muted cf-cat-add-wait">A whole book can take a minute.</p>}
      </form>
    </Sheet>
  );
}

/** 1,234 → 1.2k, so six counts fit on two rows of chips at 360px. */
const short = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

function Cover({ item, big = false }: { item: Pick<CatalogItem, "image" | "title" | "band">; big?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`cf-cat-cover${big ? " is-big" : ""} is-${item.band ?? "none"}`} aria-hidden="true">
      {item.image && !failed ? (
        // Covers are hotlinked from 晋江, which refuses a page it doesn't know as the referrer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        <b>{[...item.title].find((c) => HAN.test(c)) ?? item.title[0]}</b>
      )}
    </span>
  );
}

function Level({ item, levelling }: { item: CatalogItem; levelling: boolean }) {
  if (item.known !== null && item.band) {
    return (
      <span className={`cf-cat-level is-${item.band}`} title={BAND_WHY[item.band]}>
        <b>{pct(item.known)}</b>
        <small>{item.newWords !== null ? `${fmt(item.newWords)} new` : BAND_LABEL[item.band]}</small>
      </span>
    );
  }
  if (item.levelError) {
    return (
      <span className="cf-cat-level is-none" title={item.levelError}>
        <b>–</b>
        <small>can&apos;t level</small>
      </span>
    );
  }
  return (
    <span className={`cf-cat-level is-none${levelling ? " is-busy" : ""}`}>
      <b>{levelling ? "…" : "?"}</b>
      <small>{levelling ? "reading" : "not yet"}</small>
    </span>
  );
}

function Row({
  item,
  levelling,
  onSeen,
  onGone,
  onOpen,
}: {
  item: CatalogItem;
  levelling: boolean;
  onSeen: (i: CatalogItem) => void;
  onGone: (id: number) => void;
  onOpen: () => void;
}) {
  const el = useRef<HTMLLIElement>(null);
  const latest = useRef(item);
  latest.current = item;
  useEffect(() => {
    const node = el.current;
    if (!node || item.known !== null || item.levelError) return;
    // Levelled once it has stayed on screen a moment, so a fast fling past doesn't fetch everything.
    let t: ReturnType<typeof setTimeout> | null = null;
    const io = new IntersectionObserver((es) => {
      if (es[0].isIntersecting) t = setTimeout(() => onSeen(latest.current), 350);
      else {
        if (t) clearTimeout(t);
        onGone(latest.current.id);
      }
    });
    io.observe(node);
    return () => {
      io.disconnect();
      if (t) clearTimeout(t);
    };
  }, [item.known, item.levelError, onSeen, onGone]);
  const facts = [item.creator ?? (item.source !== "晋江文学城" ? item.source : null), genreShort(item.genre), item.finished === null ? null : item.finished ? "完结" : "连载", item.units ? `${fmt(item.units)}章` : wan(item.size)].filter(Boolean);
  return (
    <li ref={el}>
      <button className="cf-cat-row" onClick={onOpen}>
        <Cover item={item} />
        <span className="cf-cat-text">
          <span className="cf-cat-title">
            {item.title}
            {item.status === "want" && <i className="cf-cat-want" aria-label="Want to read">♥</i>}
          </span>
          <span className="cf-cat-facts">{facts.join(" · ")}</span>
          {item.pitch && <span className="cf-cat-pitch">{item.pitch}</span>}
        </span>
        <Level item={item} levelling={levelling} />
      </button>
    </li>
  );
}

function Detail({ id, onClose, onChanged, onTag }: { id: number; onClose: () => void; onChanged: (i: CatalogItem) => void; onTag: (tag: string) => void }) {
  const [item, setItem] = useState<CatalogDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);
  const [more, setMore] = useState(false);
  const fetchIt = useCallback(() => {
    get<{ item: CatalogDetail }>("catalog", { id })
      .then((r) => setItem(r.item))
      .catch((e) => setError(message(e)));
  }, [id]);
  useEffect(() => {
    let alive = true;
    get<{ item: CatalogDetail }>("catalog", { id })
      .then(async (r) => {
        if (!alive) return;
        setItem(r.item);
        // Not levelled yet: level it now, then show it again.
        if (r.item.known === null && !r.item.levelError && r.item.kind === "novel") {
          await send("catalog", { level: [id] }).catch(() => undefined);
          if (alive) fetchIt();
        }
      })
      .catch((e) => alive && setError(message(e)));
    return () => {
      alive = false;
    };
  }, [id, fetchIt]);

  const mark = (status: CatalogStatus) => {
    if (!item) return;
    setMarking(true);
    send("catalog", { id, status })
      .then(() => {
        const next = { ...item, status };
        setItem(next);
        onChanged(next);
      })
      .catch((e) => setError(message(e)))
      .finally(() => setMarking(false));
  };

  const facts = item
    ? [genreShort(item.genre), item.finished === null ? null : item.finished ? "完结" : "连载", item.units ? `${fmt(item.units)}章` : null, wan(item.size)].filter(Boolean)
    : [];
  const levelling = item && item.known === null && !item.levelError && item.kind === "novel";
  return (
    <Sheet label={item?.title ?? "A book"} onClose={onClose}>
      <div className="cf-cat-detail">
        {error && <p className="cf-error">{error}</p>}
        {!item && !error && <Loading label="Opening…" small />}
        {item && (
          <>
            <div className="cf-cat-d-top">
              <Cover item={item} big />
              <div>
                <h3>{item.title}</h3>
                {item.creator && <p className="cf-cat-d-by">{item.creator}</p>}
                <p className="cf-cat-facts">
                  {facts.map((f, i) => (
                    <span key={i}>{f}</span>
                  ))}
                </p>
                <p className="cf-cat-d-src">{item.source}</p>
              </div>
            </div>

            {item.known !== null && item.band ? (
              <div className={`cf-cat-meter is-${item.band}`}>
                <div className="cf-cat-meter-row">
                  <b>{pct(item.known)}</b>
                  <span>
                    <strong>{BAND_LABEL[item.band]}</strong> · of its words known, from {item.sample ?? "a sample"}
                  </span>
                </div>
                <div className="cf-cat-bar" aria-hidden="true">
                  <i style={{ width: `${item.known * 100}%` }} />
                  {/* The lines between bands: 75%, 85%, 92%. */}
                  {[0.75, 0.85, 0.92].map((x) => (
                    <u key={x} style={{ left: `${x * 100}%` }} />
                  ))}
                </div>
                <p className="cf-muted">
                  {item.words !== null && `${fmt(item.words)} words, `}
                  {item.newWords !== null && `${fmt(item.newWords)} different ones not known`}
                  {item.firstKnown !== null && Math.abs(item.firstKnown - item.known) >= 0.005 && ` · ${pct(item.firstKnown)} when first levelled`}
                </p>
              </div>
            ) : levelling ? (
              <Loading label="Reading chapter 1…" small />
            ) : item.levelError ? (
              <p className="cf-muted">Couldn&apos;t level it: {item.levelError}.</p>
            ) : null}

            <div className="cf-cat-actions">
              <a className="cf-btn" href={item.read} target="_blank" rel="noreferrer">
                Read on {item.source === "晋江文学城" ? "晋江" : item.source} ↗
              </a>
              <div className="cf-cat-marks">
                <button
                  className={`cf-link${item.status === "want" ? " is-on" : ""}`}
                  disabled={marking}
                  aria-pressed={item.status === "want"}
                  onClick={() => mark(item.status === "want" ? "new" : "want")}
                >
                  {item.status === "want" ? "♥ Want to read" : "♡ Want to read"}
                </button>
                <button className="cf-link is-quiet" disabled={marking} onClick={() => mark(item.status === "hidden" ? "new" : "hidden")}>
                  {item.status === "hidden" ? "Bring back" : "Not for me"}
                </button>
              </div>
            </div>

            {item.pitch && <p className="cf-cat-d-pitch">{item.pitch}</p>}
            {item.summary && (
              <div className={`cf-cat-d-intro${more ? " is-open" : ""}`}>
                <p>{item.summary}</p>
                {item.summary.length > 160 && (
                  <button className="cf-link" onClick={() => setMore(!more)}>
                    {more ? "Less" : "More"}
                  </button>
                )}
              </div>
            )}
            {item.tags.length > 0 && (
              <p className="cf-cat-tags">
                {item.tags.map((t) => (
                  <button key={t} onClick={() => onTag(t)} title={`Explore 晋江 for ${t}`}>
                    {t}
                  </button>
                ))}
              </p>
            )}
            {item.names.length > 0 && (
              <p className="cf-cat-names">
                <small>Characters, counted as known</small> {item.names.join("、")}
              </p>
            )}

            {item.newList.length > 0 && (
              <section className="cf-cat-new">
                <h4>New words, most said first</h4>
                <ul>
                  {item.newList.map((w) => (
                    <li key={w.word}>
                      <button onClick={() => openWordPage(w.word)}>
                        <b>{w.word}</b>
                        <span>
                          {w.pinyin && <i>{displayPinyin(w.pinyin)}</i>}
                          {w.gloss}
                        </span>
                        <small>×{w.count}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
