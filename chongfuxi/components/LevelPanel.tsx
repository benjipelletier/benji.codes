"use client";

// The owner's Mandarin level (the owner: "a tiering system that shows my
// general Mandarin level with milestones… estimate a CEFR level (A1 to C2)
// and also give each tier and milestone our own quirky names, all based on
// the vocab I know in the app"). A page in the header's menu: the tier held
// and its CEFR band, how far to the next, what holds it back when HSK 3.0's
// core does, the ladder of tiers, the core by level, and the milestones.
// The tiers and how a tier is placed are in lib/level.ts; the counts come
// from app/api/chongfuxi/level.ts.

import { useEffect, useState } from "react";
import type { LevelReport } from "@chongfuxi/lib/api";
import { get } from "@chongfuxi/lib/client";
import { BANDS, CORE_MILESTONES, CORE_SHARE, COUNT_MILESTONES, TIERS, cefrOf, coreHeld, type Named } from "@chongfuxi/lib/level";
import * as wordpage from "@chongfuxi/lib/wordpage";
import { Loading, fmt, message, type Shell } from "./shared";

const pct = (x: number) => `${Math.floor(x * 100)}%`;
const when = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

export function LevelPanel({ shell }: { shell: Shell }) {
  const [report, setReport] = useState<LevelReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    get<LevelReport>("level")
      .then(setReport)
      .catch((e) => setError(message(e)));
    // The counts move with every addition, which refreshes the summary.
  }, [shell.summary?.words]);

  if (error) return <p className="cf-error">{error}</p>;
  if (!report) return <Loading label="Weighing your words…" />;
  return (
    <div className="cf-panel cf-lv">
      <Hero r={report} />
      {report.held && <Held r={report} />}
      <Ladder r={report} />
      {report.hsk.length > 0 && <Core r={report} />}
      <Milestones r={report} />
      <p className="cf-lv-foot">
        An estimate from the words in your deck alone (suspended ones left out): listening, speaking and grammar aren&rsquo;t
        measured. Tiers are set by HSK 3.0&rsquo;s word counts, and a tier holds only once {pct(CORE_SHARE)} of HSK 3.0&rsquo;s
        words up to its level are known. CEFR has no official Chinese alignment; this uses the usual one (HSK 1 A1, 2 A2,
        3–4 B1, 5 B2, 6 C1, 7–9 C2).
      </p>
    </div>
  );
}

/** The tier held, its band, and the way to the next. */
function Hero({ r }: { r: LevelReport }) {
  const t = TIERS[r.tier];
  const band = BANDS[t.band];
  const { cefr, step } = cefrOf(r.tier);
  const steps = TIERS.filter((x) => x.band === t.band).length;
  const next = TIERS[r.tier + 1];
  const from = t.words;
  const toGo = next ? Math.max(0, next.words - r.known) : 0;
  const share = next ? Math.min(1, (r.known - from) / (next.words - from)) : 1;
  return (
    <section className={`cf-lv-hero is-b${t.band}`} aria-label="Your level">
      <div className="cf-lv-badge">
        <b>{cefr}</b>
        <small>
          {step} of {steps}
        </small>
      </div>
      <div className="cf-lv-name">
        <span className="cf-lv-band">
          <span className="cf-zh">{band.zh}</span> {band.en}
        </span>
        <h2 className="cf-zh">{t.zh}</h2>
        <span className="cf-lv-py">{t.pinyin}</span>
        <b className="cf-lv-en">{t.en}</b>
        <p>{t.line}</p>
      </div>
      <p className="cf-lv-can">{band.can}</p>
      <div className="cf-lv-stats">
        <span>
          <b>{fmt(r.known)}</b> words known
        </span>
        <span>
          <b>{fmt(r.solid)}</b> solid (3 weeks+)
        </span>
      </div>
      {next && (
        <div className={`cf-lv-next${toGo > 0 ? "" : " is-held"}`}>
          <div className="cf-lv-bar" role="img" aria-label={`${pct(share)} of the way to ${next.en}`}>
            <i style={{ width: `${share * 100}%` }} />
          </div>
          <small>
            {toGo > 0 ? (
              <>
                {fmt(toGo)} words to <span className="cf-zh">{next.zh}</span> {next.en}
              </>
            ) : (
              <>
                Enough words for <span className="cf-zh">{next.zh}</span> {next.en}: the core holds it back
              </>
            )}
            {TIERS[r.tier + 1].band !== t.band && ` · ${BANDS[TIERS[r.tier + 1].band].cefr}`}
          </small>
        </div>
      )}
    </section>
  );
}

/** What the core holds back: the tier the count alone would give, and the commonest words missing. */
function Held({ r }: { r: LevelReport }) {
  const h = r.held!;
  const would = TIERS[r.bySize];
  return (
    <section className="cf-lv-held">
      <h3 className="cf-h3">Held back by the core</h3>
      <p>
        Your {fmt(r.known)} words alone would make you <span className="cf-zh">{would.zh}</span> {would.en} ({cefrOf(r.bySize).cefr}), but only{" "}
        {`${pct(h.share)} of ${h.label}’s words are known, under the ${pct(CORE_SHARE)} it takes. ${fmt(h.need)} more of them and you’re up.`}
      </p>
      {h.words.length > 0 && (
        <>
          <small className="cf-lv-sub">The commonest missing</small>
          <ul className="cf-lv-missing">
            {h.words.map((w) => (
              <li key={w.word}>
                <button onClick={() => wordpage.openWordPage(w.word)} title={w.gloss ?? undefined}>
                  <b className="cf-zh">{w.word}</b>
                  {w.pinyin && <small>{w.pinyin}</small>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Every tier, by band: reached (with when), the one held, and those ahead. */
function Ladder({ r }: { r: LevelReport }) {
  return (
    <section className="cf-section">
      <h3 className="cf-h3">The ladder</h3>
      <ol className="cf-lv-ladder">
        {BANDS.map((b, bi) => (
          <li key={b.cefr} className={`cf-lv-rung-band is-b${bi}${TIERS[r.tier].band === bi ? " is-here" : ""}`}>
            <div className="cf-lv-band-h">
              <span className="cf-lv-chip">{b.cefr}</span>
              <span className="cf-zh">{b.zh}</span>
              <span>{b.en}</span>
            </div>
            <ol>
              {TIERS.map((t, i) => {
                if (t.band !== bi) return null;
                const state = i < r.tier ? "is-past" : i === r.tier ? "is-now" : "is-ahead";
                const got = r.reached[`tier:${i}`];
                return (
                  <li key={t.zh} className={`cf-lv-rung ${state}`}>
                    <span className="cf-lv-dot" aria-hidden="true" />
                    <span className="cf-lv-rung-name">
                      <b className="cf-zh">{t.zh}</b>
                      <span>{t.en}</span>
                    </span>
                    <small>
                      {i === r.tier ? "You’re here" : i < r.tier ? (got && !got.earlier ? when(got.at) : "✓") : `${fmt(t.words)} words`}
                    </small>
                  </li>
                );
              })}
            </ol>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** HSK 3.0's words by level, known against the bar. */
function Core({ r }: { r: LevelReport }) {
  return (
    <section className="cf-section">
      <h3 className="cf-h3">HSK 3.0 core</h3>
      <ul className="cf-lv-core">
        {r.hsk.map((h, i) => {
          const s = h.total ? h.known / h.total : 0;
          return (
            <li key={h.level} className={`cf-lv-hsk is-l${i + 1}`}>
              <span className="cf-lv-core-n">HSK {h.level}</span>
              <span className="cf-lv-core-bar" role="img" aria-label={`${fmt(h.known)} of ${fmt(h.total)} known`}>
                <i style={{ width: `${s * 100}%` }} />
                <em style={{ left: `${CORE_SHARE * 100}%` }} />
              </span>
              <small>
                {pct(s)}
                <span>
                  {" "}
                  {fmt(h.known)}/{fmt(h.total)}
                </span>
              </small>
            </li>
          );
        })}
      </ul>
      <p className="cf-lv-note">The mark is {pct(CORE_SHARE)}. A tier counts the levels up to its own together.</p>
    </section>
  );
}

function MilestoneTile({ m, got, left }: { m: Named; got?: { at: number; earlier: boolean }; left: string }) {
  return (
    <li className={`cf-lv-ms is-${m.kind}${got ? " is-got" : ""}${m.kind === "core" ? ` cf-lv-hsk is-l${m.key}` : ""}`}>
      <b className="cf-zh">{m.zh}</b>
      <span className="cf-lv-ms-en">{m.en}</span>
      <small>{got ? (got.earlier ? "✓ Reached" : `✓ ${when(got.at)}`) : left}</small>
      <p>{m.line}</p>
    </li>
  );
}

/** The named milestones: counts of words, then HSK 3.0's core up to each level. */
function Milestones({ r }: { r: LevelReport }) {
  const coreShare = (n: number) => {
    let total = 0;
    let known = 0;
    r.hsk.forEach((h, i) => {
      if (i < n) {
        total += h.total;
        known += h.known;
      }
    });
    return total ? known / total : null;
  };
  const counted = (m: Named) => r.reached[`count:${m.key}`] ?? (r.known >= m.at ? { at: 0, earlier: true } : undefined);
  const cored = (m: Named) => r.reached[`core:${m.key}`] ?? (coreHeld(r.hsk, m.at) ? { at: 0, earlier: true } : undefined);
  return (
    <section className="cf-section">
      <h3 className="cf-h3">Milestones</h3>
      <ul className="cf-lv-ms-grid">
        {COUNT_MILESTONES.map((m) => (
          <MilestoneTile key={m.key} m={m} got={counted(m)} left={`${fmt(m.at)} words · ${fmt(Math.max(0, m.at - r.known))} to go`} />
        ))}
      </ul>
      {r.hsk.length > 0 && (
        <ul className="cf-lv-ms-grid">
          {CORE_MILESTONES.map((m) => {
            const s = coreShare(m.at);
            return <MilestoneTile key={m.key} m={m} got={cored(m)} left={`${m.at >= 7 ? "HSK 1–9" : m.at === 1 ? "HSK 1" : `HSK 1–${m.at}`} · ${s === null ? "–" : pct(s)} of ${pct(CORE_SHARE)}`} />;
          })}
        </ul>
      )}
    </section>
  );
}
