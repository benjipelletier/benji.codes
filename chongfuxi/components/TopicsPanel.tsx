"use client";

// Topics: fluency by subject (app/api/chongfuxi/topics.ts, lib/topics.ts; the
// owner: "track fluency for sub topics, ultra specific… with a nice way to
// view and explore the topic"; mockup:
// https://claude.ai/artifact/DeuzxCG5gr2ZA357XALcmi). Under Cards › Lists,
// beside the word lists. The topics, each with understand and say and a bar
// per tier; a topic or subtopic opens as a page: its figures, a sunburst of
// what is under it (a tap on a slice opens it), the missing words costing
// it most, its words by tier coloured by how well each is known, the
// subtopics under it and Grow a level.

import { useCallback, useEffect, useMemo, useState } from "react";
import type { TopicListed, TopicNode, TopicTree, TopicWord } from "@chongfuxi/lib/api";
import { get, send } from "@chongfuxi/lib/client";
import { displayPinyin } from "@chongfuxi/lib/hanzi";
import { routeParam, useRouteParam } from "@chongfuxi/lib/route";
import { TIERS } from "@chongfuxi/lib/topics";
import * as wordpage from "@chongfuxi/lib/wordpage";
import { BackStep, Loading, fmt, message, type Shell } from "./shared";

const pct = (x: number) => `${Math.floor(x * 100)}%`;
/** Fluency's colour: 98% and up ready (green), then the accent, a pale accent, and amber below 75%. */
const shade = (x: number | null) => (x === null ? "var(--cf-rule)" : x >= 0.98 ? "#0f9d76" : x >= 0.9 ? "#2f5bea" : x >= 0.75 ? "#9cb0f0" : "#f0b24a");

function Ring({ value, color, label }: { value: number; color: string; label: string }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  return (
    <span className="cf-tp-ring">
      <svg width="50" height="50" viewBox="0 0 50 50" role="img" aria-label={`${label} ${pct(value)}`}>
        <circle cx="25" cy="25" r={r} fill="none" stroke="var(--cf-rule)" strokeWidth="5" />
        <circle cx="25" cy="25" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${value * c} ${c}`} transform="rotate(-90 25 25)" />
        <text x="25" y="29" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="currentColor">
          {pct(value)}
        </text>
      </svg>
      <small>{label}</small>
    </span>
  );
}

function TierBars({ tiers }: { tiers: Array<number | null> }) {
  return (
    <span className="cf-tp-tiers">
      {TIERS.map((name, t) => (
        <span key={name}>
          <i>
            <b style={{ width: tiers[t] === null ? 0 : pct(tiers[t]!), background: shade(tiers[t]) }} />
          </i>
          <small>
            {name} {tiers[t] === null ? "–" : pct(tiers[t]!)}
          </small>
        </span>
      ))}
    </span>
  );
}

/** What is under a node as a sunburst: its subtopics, then theirs; each slice shaded by fluency, a tap opening it. */
function Sunburst({ tree, node, by, onOpen }: { tree: TopicTree; node: TopicNode; by: "understand" | "say"; onOpen: (id: number) => void }) {
  const kidsOf = (id: number) => tree.nodes.filter((n) => n.parent === id);
  const kids = kidsOf(node.id);
  const leaves = (n: TopicNode) => Math.max(1, kidsOf(n.id).length);
  const total = kids.reduce((s, k) => s + leaves(k), 0);
  const pt = (r: number, a: number) => [r * Math.sin(a), -r * Math.cos(a)];
  const arc = (r0: number, r1: number, a0: number, a1: number) => {
    const big = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = pt(r1, a0);
    const [x1, y1] = pt(r1, a1);
    const [x2, y2] = pt(r0, a1);
    const [x3, y3] = pt(r0, a0);
    const f = (n: number) => n.toFixed(1);
    // A whole ring (one slice) is two halves, as one arc can't close on itself.
    if (a1 - a0 >= 2 * Math.PI - 1e-6) return `${arc(r0, r1, a0, a0 + Math.PI)}${arc(r0, r1, a0 + Math.PI, a1)}`;
    return `M${f(x0)} ${f(y0)}A${r1} ${r1} 0 ${big} 1 ${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}A${r0} ${r0} 0 ${big} 0 ${f(x3)} ${f(y3)}Z`;
  };
  const per = (2 * Math.PI) / total;
  const slices: Array<{ id: number; d: string; fill: string; label: string }> = [];
  const labels: Array<{ id: number; x: number; y: number; zh: string; dark: boolean }> = [];
  let a = 0;
  for (const k of kids) {
    const a0 = a;
    const a1 = a + per * leaves(k);
    const v = k.figures.words ? k.figures[by] : null;
    slices.push({ id: k.id, d: arc(50, 100, a0, a1), fill: shade(v), label: `${k.zh} ${k.en}, ${v === null ? "no words" : pct(v)}` });
    if (a1 - a0 > 0.45) {
      const [x, y] = pt(75, (a0 + a1) / 2);
      labels.push({ id: k.id, x, y: y + 4, zh: k.zh.length > 4 ? `${k.zh.slice(0, 3)}…` : k.zh, dark: v !== null && v >= 0.9 });
    }
    const grand = kidsOf(k.id);
    for (const g of grand) {
      const gv = g.figures.words ? g.figures[by] : null;
      slices.push({ id: g.id, d: arc(102, 150, a, a + per), fill: shade(gv), label: `${g.zh} ${g.en}, ${gv === null ? "no words" : pct(gv)}` });
      a += per;
    }
    if (!grand.length) a += per;
  }
  return (
    <figure className="cf-tp-sun">
      <svg width="320" height="320" viewBox="-160 -160 320 320" role="img" aria-label={`What is under ${node.zh} ${node.en}, shaded by how much you ${by === "say" ? "can say" : "understand"}`}>
        {slices.map((s) => (
          <path key={s.id} d={s.d} fill={s.fill} stroke="var(--cf-bg)" strokeWidth="2" onClick={() => onOpen(s.id)} style={{ cursor: "pointer" }}>
            <title>{s.label}</title>
          </path>
        ))}
        <circle r="48" fill="var(--cf-surface)" stroke="var(--cf-rule)" />
        <text y="-3" textAnchor="middle" fontSize="18" fontWeight="700" fill="currentColor" fontFamily="var(--cf-zh)">
          {node.zh.length > 4 ? `${node.zh.slice(0, 3)}…` : node.zh}
        </text>
        <text y="17" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--cf-ink-soft)">
          {pct(node.figures[by])}
        </text>
        {labels.map((l) => (
          <text key={l.id} x={l.x} y={l.y} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={l.dark ? "#ffffff" : "#1b1f2a"} style={{ pointerEvents: "none" }} fontFamily="var(--cf-zh)">
            {l.zh}
          </text>
        ))}
      </svg>
      <figcaption className="cf-tp-key">
        <span><i style={{ background: "#0f9d76" }} />98%+</span>
        <span><i style={{ background: "#2f5bea" }} />90–98</span>
        <span><i style={{ background: "#9cb0f0" }} />75–90</span>
        <span><i style={{ background: "#f0b24a" }} />under 75</span>
      </figcaption>
    </figure>
  );
}

const STANDING_LABEL: Record<TopicWord["standing"], string> = { say: "can say", understand: "understand", learning: "learning", missing: "not yet" };

/** A topic or subtopic as a page. */
function NodePage({
  tree,
  node,
  canWrite,
  onOpen,
  onChanged,
  onRemoved,
}: {
  tree: TopicTree;
  node: TopicNode;
  canWrite: boolean;
  onOpen: (id: number) => void;
  onChanged: () => void;
  onRemoved: () => void;
}) {
  const [by, setBy] = useState<"understand" | "say">("understand");
  const [busy, setBusy] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const kids = tree.nodes.filter((n) => n.parent === node.id);
  const trail: TopicNode[] = [];
  for (let n: TopicNode | undefined = tree.nodes.find((x) => x.id === node.parent); n; n = tree.nodes.find((x) => x.id === n!.parent)) trail.unshift(n);
  const act = async (key: string, body: Record<string, unknown>, after: () => void) => {
    setBusy(key);
    setError(null);
    try {
      await send(key.startsWith("w:") ? "word" : "topics", body);
      after();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  };
  const addWord = (w: string) => act(`w:${w}`, { word: w, action: "add" }, () => setAdded((s) => new Set(s).add(w)));
  const byTier = TIERS.map((name, t) => ({ name, t, words: node.words.filter((w) => w.tier === t) })).filter((x) => x.words.length);
  return (
    <div className="cf-tp-page">
      {trail.length > 0 && (
        <p className="cf-tp-trail">
          {trail.map((n) => (
            <button key={n.id} className="cf-link" onClick={() => onOpen(n.id)}>
              <span className="cf-zh">{n.zh}</span> ›
            </button>
          ))}
        </p>
      )}
      <h2 className="cf-tp-h">
        <span className="cf-zh">{node.zh}</span> <small>{node.en}</small>
      </h2>
      <section className="cf-tp-figs">
        <span>
          <b style={{ color: "var(--cf-read)" }}>{pct(node.figures.understand)}</b>
          <small>Understand</small>
        </span>
        <span>
          <b style={{ color: "var(--cf-recall)" }}>{pct(node.figures.say)}</b>
          <small>Say</small>
        </span>
        <span>
          <b>{fmt(node.figures.words)}</b>
          <small>Words</small>
        </span>
      </section>
      <p className="cf-muted cf-tp-about">
        Predicted from its words, the common ones counting most. Measuring it on real texts on the subject, and checks of what you can follow and say, come next.
      </p>

      {kids.length > 0 && (
        <>
          <div className="cf-tp-toggle" role="group" aria-label="Shade the map by">
            <button className={by === "understand" ? "is-on" : ""} aria-pressed={by === "understand"} onClick={() => setBy("understand")}>
              Understand
            </button>
            <button className={by === "say" ? "is-on" : ""} aria-pressed={by === "say"} onClick={() => setBy("say")}>
              Say
            </button>
          </div>
          <Sunburst tree={tree} node={node} by={by} onOpen={onOpen} />
        </>
      )}

      {error && <p className="cf-error">{error}</p>}
      {node.costly.length > 0 && (
        <section>
          <h3 className="cf-h3">Costing you most</h3>
          <p className="cf-muted cf-tp-sub">The commonest words here you don&apos;t have yet.</p>
          <ul className="cf-tp-costly">
            {node.costly.map((w) => (
              <li key={w.word}>
                <button className="cf-tp-wordbtn" onClick={() => wordpage.openWordPage(w.word)}>
                  <b className="cf-zh">{w.word}</b>
                  {w.pinyin && <span>{displayPinyin(w.pinyin)}</span>}
                  {w.gloss && <small>{w.gloss}</small>}
                </button>
                {canWrite &&
                  (added.has(w.word) ? (
                    <span className="cf-tp-added">✓ In deck</span>
                  ) : (
                    <button className="cf-link" disabled={busy !== null} onClick={() => void addWord(w.word)}>
                      {busy === `w:${w.word}` ? "…" : "+ Deck"}
                    </button>
                  ))}
              </li>
            ))}
          </ul>
        </section>
      )}

      {byTier.length > 0 && (
        <section>
          <h3 className="cf-h3">Words, by depth</h3>
          <p className="cf-tp-legend">
            <span><i className="is-say" />Can say</span>
            <span><i className="is-understand" />Understand</span>
            <span><i className="is-learning" />Learning</span>
            <span><i className="is-missing" />Not yet</span>
          </p>
          {byTier.map((t) => {
            const f = node.figures.tiers[t.t];
            return (
              <div key={t.name} className="cf-tp-tier">
                <p>
                  <b>{t.name}</b>
                  <small>{t.words.length === 1 ? "1 word" : `${fmt(t.words.length)} words`}</small>
                  <span>{f === null ? "" : pct(f)}</span>
                </p>
                <div className="cf-tp-chips">
                  {t.words.map((w) => (
                    <button
                      key={w.word}
                      className={`cf-tp-chip is-${added.has(w.word) ? "learning" : w.standing} cf-zh`}
                      onClick={() => wordpage.openWordPage(w.word)}
                      title={`${w.pinyin ? displayPinyin(w.pinyin) : ""} ${w.gloss ?? ""} · ${STANDING_LABEL[w.standing]}`}
                    >
                      {w.word}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </section>
      )}

      <section>
        <h3 className="cf-h3">Deeper</h3>
        <ul className="cf-muse-tools cf-tp-kids">
          {kids.map((k) => (
            <li key={k.id}>
              <button onClick={() => onOpen(k.id)}>
                <b>
                  <span className="cf-zh">{k.zh}</span> <small>{k.en}</small>
                </b>
                <span className="cf-tp-uv" style={{ color: "var(--cf-read)" }}>{pct(k.figures.understand)}</span>
                <span className="cf-tp-uv" style={{ color: "var(--cf-recall)" }}>{pct(k.figures.say)}</span>
                <i aria-hidden="true">›</i>
              </button>
            </li>
          ))}
          {canWrite && (
            <li>
              <button disabled={busy !== null} onClick={() => void act("grow", { grow: node.id }, onChanged)}>
                <b className="cf-tp-grow">{busy === "grow" ? "Growing a level… (up to a minute)" : "+ Grow a level"}</b>
              </button>
            </li>
          )}
        </ul>
      </section>

      {canWrite && (
        <p className="cf-tp-remove">
          {asking ? (
            <>
              <span className="cf-muted">Remove {node.zh} and everything under it? Your cards stay.</span>
              <button className="cf-link" onClick={() => setAsking(false)}>
                Keep it
              </button>
              <button className="cf-link is-danger" disabled={busy !== null} onClick={() => void act("remove", { remove: node.id }, onRemoved)}>
                Remove
              </button>
            </>
          ) : (
            <button className="cf-link" onClick={() => setAsking(true)}>
              Remove {node.parent === null ? "this topic" : "this subtopic"}
            </button>
          )}
        </p>
      )}
    </div>
  );
}

/** The topics, and the one open (its root and the node shown, in the address so a reload comes back). */
export function TopicsPanel({ shell }: { shell: Shell }) {
  const [topics, setTopics] = useState<TopicListed[] | null>(null);
  const [rootId, setRootId] = useState<number | null>(() => Number(routeParam("topic")) || null);
  const [path, setPath] = useState<number[]>(() => {
    const n = Number(routeParam("node"));
    return n ? [n] : [];
  });
  const [tree, setTree] = useState<TopicTree | null>(null);
  const [typed, setTyped] = useState("");
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useRouteParam("topic", rootId === null ? null : String(rootId));
  useRouteParam("node", path.length ? String(path[path.length - 1]) : null);

  const loadList = useCallback(() => {
    get<{ topics: TopicListed[] }>("topics")
      .then((r) => setTopics(r.topics))
      .catch((e) => setError(message(e)));
  }, []);
  useEffect(loadList, [loadList]);
  const loadTree = useCallback((id: number) => {
    get<{ topic: TopicTree }>("topics", { id })
      .then((r) => setTree(r.topic))
      .catch((e) => setError(message(e)));
  }, []);
  useEffect(() => {
    if (rootId !== null) loadTree(rootId);
    else setTree(null);
  }, [rootId, loadTree]);
  // A word added anywhere (its page too) moves the figures.
  useEffect(() => wordpage.onChange(() => (rootId !== null ? loadTree(rootId) : loadList())), [rootId, loadTree, loadList]);

  const node = useMemo(() => {
    if (!tree) return null;
    const id = path.length ? path[path.length - 1] : tree.id;
    return tree.nodes.find((n) => n.id === id) ?? tree.nodes.find((n) => n.id === tree.id) ?? null;
  }, [tree, path]);

  const build = async () => {
    const q = typed.trim();
    if (!q) return;
    setBuilding(true);
    setError(null);
    try {
      const r = await send<{ id: number }>("topics", { topic: q }, "POST", undefined, { timeoutMs: 125_000 });
      setTyped("");
      loadList();
      setPath([]);
      setRootId(r.id);
    } catch (e) {
      setError(message(e));
    } finally {
      setBuilding(false);
    }
  };
  const close = () => {
    setRootId(null);
    setPath([]);
    loadList();
  };

  if (rootId !== null) {
    return (
      <div className="cf-tp">
        {/* Back: up a level, then out of the topic. Put on once the topic is in, so on a reload they lie above Cards' own step. */}
        {tree && <BackStep onBack={close} />}
        {tree &&
          path.map((id, k) => <BackStep key={`${k}:${id}`} onBack={() => setPath((p) => p.slice(0, k))} />)}
        <button className="cf-link cf-tp-back" onClick={() => (path.length ? setPath((p) => p.slice(0, -1)) : close())}>
          ‹ {path.length ? "Up a level" : "Topics"}
        </button>
        {error && <p className="cf-error">{error}</p>}
        {!tree && !error && <Loading label="Measuring the topic…" />}
        {tree && node && (
          <NodePage
            key={node.id}
            tree={tree}
            node={node}
            canWrite={shell.canWrite}
            onOpen={(id) => {
              setPath((p) => [...p.filter((x) => x !== id), id]);
              window.scrollTo({ top: 0 });
            }}
            onChanged={() => loadTree(rootId)}
            onRemoved={() => (node.parent === null ? close() : (setPath((p) => p.slice(0, -1)), loadTree(rootId)))}
          />
        )}
      </div>
    );
  }

  return (
    <div className="cf-tp">
      {shell.canWrite && (
        <form
          className="cf-tp-new"
          onSubmit={(e) => {
            e.preventDefault();
            void build();
          }}
        >
          <label htmlFor="cf-tp-new">Track a topic</label>
          <span>
            <input
              id="cf-tp-new"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="basketball, renting a flat, 股市…"
              disabled={building}
              enterKeyHint="go"
            />
            <button className="cf-btn" type="submit" disabled={building || !typed.trim()}>
              {building ? "Building…" : "Build"}
            </button>
          </span>
        </form>
      )}
      <p className="cf-muted cf-tp-about">
        Each topic maps a subject&apos;s words from the commonest to the specialist, and measures how much of it you understand and can say. The common words count most.
      </p>
      {building && <Loading label="Mapping the subject… (up to a minute)" />}
      {error && <p className="cf-error">{error}</p>}
      {!topics && !error && <Loading label="Finding your topics…" />}
      {topics && !topics.length && !building && <p className="cf-muted">No topics yet. Type one above: anything from cooking to the stock market.</p>}
      <ul className="cf-tp-list">
        {(topics ?? []).map((t) => (
          <li key={t.id}>
            <button
              onClick={() => {
                setPath([]);
                setRootId(t.id);
                window.scrollTo({ top: 0 });
              }}
            >
              <span className="cf-tp-card-top">
                <span className="cf-tp-name">
                  <b className="cf-zh">{t.zh}</b>
                  <small>
                    {t.en} · {fmt(t.nodes)} subtopics · {fmt(t.figures.words)} words
                  </small>
                </span>
                <Ring value={t.figures.understand} color="var(--cf-read)" label="Understand" />
                <Ring value={t.figures.say} color="var(--cf-recall)" label="Say" />
              </span>
              <TierBars tiers={t.figures.tiers} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
