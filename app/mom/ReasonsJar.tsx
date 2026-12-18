"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import s from "./mom.module.css";
import { CLOSER, FROM, MOM, PHOTO_EVERY, PHOTOS, REASONS, SAMPLE, SONG } from "./reasons";
import { playChord, unlockAudio } from "./strings";

const KEY = "mom-jar-seen-v1", SKEY = "mom-jar-sound";

// Spotify's iFrame API, typed just as far as this page uses it.
type SpotifyController = { play(): void; pause(): void; addListener(ev: "playback_update", cb: (e: { data?: { isPaused?: boolean } }) => void): void };
type SpotifyApi = { createController(el: HTMLElement, o: { uri: string; width: string; height: number }, cb: (c: SpotifyController) => void): void };
declare global { interface Window { onSpotifyIframeApiReady?: (api: SpotifyApi) => void } }
const PAPER = ["#fff4d6", "#ffd9ea", "#d4f3ec", "#e6ddff", "#ffe1d6"];
const rnd = (i: number) => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
const TOTAL = REASONS.length + (CLOSER ? 1 : 0);
const clean = (v: unknown) => (Array.isArray(v) ? v.filter((t): t is string => REASONS.includes(t) || t === CLOSER) : []);

type MotionPerm = { requestPermission?: () => Promise<"granted" | "denied"> };
type Card = { text: string; meta: string; paper: string; key: number; photo: [string, string] | null };

// Which photo, if any, comes out with note n
const photoFor = (n: number): [string, string] | null =>
  !PHOTOS.length || n < 2 || n >= TOTAL || n % PHOTO_EVERY !== 2 % PHOTO_EVERY ? null : PHOTOS[Math.floor((n - 2) / PHOTO_EVERY) % PHOTOS.length];
const preload = (n: number) => { const p = photoFor(n); if (p) { const i = new Image(); i.src = p[0]; } };

const STARS = Array.from({ length: 90 }, (_, i) => ({ x: rnd(i) * 1000, y: rnd(i + 200) * 690, r: 0.8 + rnd(i + 400) * 1.8, o: 0.35 + rnd(i + 600) * 0.6 }));
const PINES = Array.from({ length: 34 }, (_, i) => { const x = i * 30 + rnd(i + 50) * 18, h = 38 + rnd(i + 90) * 46; return `M${x.toFixed(1)} ${(724 - h).toFixed(1)} L${(x + h * 0.28).toFixed(1)} 724 H${(x - h * 0.28).toFixed(1)}Z`; });
const FIREFLIES = [[14, 120, 3, -8, -14, 0], [188, 88, 2.5, 10, -10, 1.2], [192, 200, 3, 6, -16, 2.4], [8, 210, 2.5, -10, -8, 3.1], [170, 20, 2, 12, -6, 0.7], [26, 30, 2, -12, -10, 1.9]];

export default function ReasonsJar() {
  const [seen, setSeen] = useState<string[]>([]);
  const [card, setCard] = useState<Card | null>(null);
  const [hint, setHint] = useState("Tap the jar");
  const [moonSays, setMoonSays] = useState(false);
  const moonT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const seenRef = useRef<string[]>([]);
  const busy = useRef(false);
  const jarRef = useRef<HTMLButtonElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const againRef = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  const [sound, setSound] = useState(true);
  const soundRef = useRef(true);
  const spotRef = useRef<SpotifyController | null>(null);
  const songPlaying = useRef(false);
  const songTried = useRef(false);
  const spotEl = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!SONG) return;
    window.onSpotifyIframeApiReady = (api) => {
      if (!spotEl.current) return;
      api.createController(spotEl.current, { uri: SONG, width: "100%", height: 80 }, (c) => {
        spotRef.current = c;
        c.addListener("playback_update", (e) => { songPlaying.current = !!e.data && !e.data.isPaused; });
      });
    };
    const sc = document.createElement("script");
    sc.src = "https://open.spotify.com/embed/iframe-api/v1";
    sc.async = true;
    document.head.appendChild(sc);
  }, []);
  const startSong = () => {
    if (songTried.current || !spotRef.current || !soundRef.current) return;
    songTried.current = true;
    try { spotRef.current.play(); } catch {}
  };
  const total = TOTAL;

  useEffect(() => {
    try { const v = clean(JSON.parse(localStorage.getItem(KEY) || "[]")); seenRef.current = v; setSeen(v); preload(v.length + 1); } catch {}
    try { const on = localStorage.getItem(SKEY) !== "off"; soundRef.current = on; setSound(on); } catch {}
    const unlock = () => { if (soundRef.current) unlockAudio(); };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  const draw = useCallback(() => {
    if (busy.current || !total) return;
    busy.current = true;
    setCard(null);
    let cur = seenRef.current.length >= total ? [] : seenRef.current;
    const pool = REASONS.filter((t) => !cur.includes(t));
    const text = pool.length ? pool[Math.floor(Math.random() * pool.length)] : CLOSER;
    cur = [...cur, text];
    seenRef.current = cur;
    setSeen(cur);
    try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch {}
    const n = cur.length;
    const paper = PAPER[(n - 1) % PAPER.length];
    const show = () => {
      setCard({ text, paper, key: Date.now(), photo: photoFor(n), meta: n === total ? `${total} of ${total}, one for every year. \u2764\ufe0f ${FROM}` : `${n} of ${total}` });
      busy.current = false;
      for (let k = 1; k <= PHOTO_EVERY; k++) preload(n + k);
    };
    navigator.vibrate?.(25);
    startSong();
    if (soundRef.current && !songPlaying.current) playChord();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fl = flyRef.current, jar = jarRef.current;
    if (still || !fl?.animate || !jar) return show();
    jar.classList.remove(s.wobble); void jar.offsetWidth; jar.classList.add(s.wobble);
    fl.style.background = paper;
    fl.animate(
      [
        { opacity: 1, transform: "translate(-50%,50px) scale(.45) rotate(0deg)" },
        { opacity: 1, transform: "translate(-50%,-120px) scale(1) rotate(-18deg)", offset: 0.5 },
        { opacity: 0, transform: "translate(-50%,-20px) scale(1.7) rotate(8deg)" },
      ],
      { duration: 760, easing: "cubic-bezier(.3,.7,.3,1)" }
    ).onfinish = show;
  }, [total]);

  useEffect(() => { if (card) againRef.current?.focus({ preventScroll: true }); }, [card]);

  // Shake detection
  const listening = useRef(false);
  const listen = useCallback(() => {
    if (listening.current) return;
    listening.current = true;
    let lx: number | null = null, ly = 0, lz = 0, last = 0, got = false;
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x == null || a.y == null || a.z == null) return;
      got = true;
      if (lx !== null) {
        const d = Math.abs(a.x - lx) + Math.abs(a.y - ly) + Math.abs(a.z - lz);
        if (d > 28 && Date.now() - last > 1300) { last = Date.now(); draw(); }
      }
      lx = a.x; ly = a.y; lz = a.z;
    };
    window.addEventListener("devicemotion", onMotion);
    setTimeout(() => { if (!got) setHint("Tap the jar for another"); }, 2500);
  }, [draw]);

  const needsAsk = () => typeof DeviceMotionEvent !== "undefined" && typeof (DeviceMotionEvent as unknown as MotionPerm).requestPermission === "function";

  useEffect(() => {
    const touch = matchMedia("(pointer: coarse)").matches;
    if (!touch) return setHint("Tap the jar");
    if (needsAsk()) setHint("Tap the jar, then shake your phone for more");
    else if ("DeviceMotionEvent" in window) { setHint("Shake your phone or tap the jar"); listen(); }
    else setHint("Tap the jar for another");
  }, [listen]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setCard(null); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const toggleSound = () => {
    const on = !soundRef.current;
    soundRef.current = on; setSound(on);
    if (on) unlockAudio();
    else if (spotRef.current && songPlaying.current) spotRef.current.pause();
    try { localStorage.setItem(SKEY, on ? "on" : "off"); } catch {}
  };

  const onJar = async () => {
    if (soundRef.current) unlockAudio();
    if (needsAsk() && !asked.current) {
      asked.current = true;
      try {
        const r = await (DeviceMotionEvent as unknown as MotionPerm).requestPermission!();
        if (r === "granted") { listen(); setHint("Shake your phone or tap the jar"); } else setHint("Tap the jar for another");
      } catch { setHint("Tap the jar for another"); }
    }
    draw();
  };

  const onMoon = () => {
    setMoonSays(true);
    clearTimeout(moonT.current);
    moonT.current = setTimeout(() => setMoonSays(false), 4200);
  };

  const left = total - seen.length;
  const rows = Math.max(1, Math.ceil(left / 5));
  const h = Math.min(15, 140 / rows);

  return (
    <div className={s.root}>
      <svg className={s.scene} viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <defs>
          <linearGradient id="mom-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d0b29" /><stop offset=".72" stopColor="#2f2a74" /></linearGradient>
          <linearGradient id="mom-lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#21437a" /><stop offset="1" stopColor="#0c1638" /></linearGradient>
        </defs>
        <rect width="1000" height="1000" fill="url(#mom-sky)" />
        <g fill="#fff4e2">{STARS.map((t, i) => <circle key={i} cx={t.x.toFixed(0)} cy={t.y.toFixed(0)} r={t.r.toFixed(1)} opacity={t.o.toFixed(2)} />)}</g>
        <path d="M0 700 Q120 610 260 650 T520 640 T780 620 T1000 660 V720 H0Z" fill="#26225f" />
        <g fill="#161443">{PINES.map((d, i) => <path key={i} d={d} />)}</g>
        <g transform="translate(300 648)"><path d="M0 0 L22 -18 L44 0 V24 H0Z" fill="#161443" /><rect x="15" y="6" width="10" height="9" fill="#ffc845" /></g>
        <rect y="716" width="1000" height="284" fill="url(#mom-lake)" />
        <g fill="#ffc860" opacity=".5">
          <rect x="440" y="740" width="120" height="4" rx="2" /><rect x="462" y="764" width="76" height="4" rx="2" /><rect x="426" y="790" width="148" height="4" rx="2" opacity=".7" /><rect x="474" y="818" width="52" height="4" rx="2" opacity=".6" /><rect x="450" y="848" width="100" height="3" rx="1.5" opacity=".45" />
        </g>
        <path d="M0 930 Q250 880 500 905 T1000 890 V1000 H0Z" fill="#0b0a24" />
      </svg>

      <button className={s.moon} onClick={onMoon} aria-label="The moon">
        <svg viewBox="-110 -110 220 220" aria-hidden="true">
          <defs><radialGradient id="mom-halo"><stop offset=".5" stopColor="#fff1c9" stopOpacity=".25" /><stop offset="1" stopColor="#fff1c9" stopOpacity="0" /></radialGradient></defs>
          <circle r="110" fill="url(#mom-halo)" />
          <circle r="62" fill="#fff1c9" />
          <path d="M0 -62 A62 62 0 0 1 0 62 A76 76 0 0 0 0 -62Z" fill="#f2dca6" opacity=".55" />
          <circle cx="-20" cy="-18" r="10" fill="#f0d99f" opacity=".7" /><circle cx="18" cy="22" r="13" fill="#f0d99f" opacity=".6" /><circle cx="22" cy="-24" r="5" fill="#f0d99f" opacity=".7" />
        </svg>
      </button>
      {moonSays && <p className={s.says} aria-live="polite">Happy birthday, {MOM}. Love, the Moon</p>}

      <main className={s.main}>
        <section className={s.sec} aria-labelledby="mom-title">
          <h1 id="mom-title" className={s.h1}>Happy birthday, {MOM}</h1>
          <p className={s.sub}>This jar holds {total} reasons I love you, one for every year.</p>
          <div className={s.stage}>
            <div className={s.glow} />
            <button ref={jarRef} className={s.jar} onClick={onJar} aria-label="Open the jar for a note">
              <svg viewBox="0 -24 200 284" aria-hidden="true">
                <defs>
                  <clipPath id="mom-inside"><path d="M42 70 Q31 79 31 98 V228 Q31 245 50 245 H150 Q169 245 169 228 V98 Q169 79 158 70 Z" /></clipPath>
                  <linearGradient id="mom-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe3a8" stopOpacity=".22" /><stop offset="1" stopColor="#ffb860" stopOpacity=".42" /></linearGradient>
                </defs>
                <ellipse cx="100" cy="253" rx="78" ry="8" fill="#000" opacity=".35" />
                <path d="M44 54 H156 V66 Q172 76 172 98 V228 Q172 248 150 248 H50 Q28 248 28 228 V98 Q28 76 44 66 Z" fill="url(#mom-glass)" />
                <g clipPath="url(#mom-inside)">
                  {Array.from({ length: left }, (_, i) => {
                    const x = 44 + (i % 5) * 26 + rnd(i) * 8;
                    const y = 226 - Math.floor(i / 5) * h - rnd(i + 7) * 5;
                    const a = (rnd(i + 3) - 0.5) * 70;
                    return (
                      <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(0)})`}>
                        <rect x="-13" y="-7" width="26" height="14" rx="2" fill={PAPER[i % PAPER.length]} stroke="rgba(42,33,96,.25)" />
                        <path d="M-11 -4.8h22M-11 -2.4h22M-11 0h22M-11 2.4h22M-11 4.8h22" stroke="rgba(42,33,96,.22)" strokeWidth=".5" />
                      </g>
                    );
                  })}
                </g>
                <path d="M44 54 H156 V66 Q172 76 172 98 V228 Q172 248 150 248 H50 Q28 248 28 228 V98 Q28 76 44 66 Z" fill="none" stroke="#fff4e2" strokeOpacity=".85" strokeWidth="3" />
                <path d="M45 104 V212" stroke="#fff" strokeOpacity=".7" strokeWidth="7" strokeLinecap="round" />
                <path d="M58 92 V104" stroke="#fff" strokeOpacity=".5" strokeWidth="4" strokeLinecap="round" />
                <rect x="38" y="30" width="124" height="24" rx="7" fill="#6e3d20" />
                <rect x="38" y="30" width="124" height="7" rx="3.5" fill="#a0612f" />
                <rect x="40" y="52" width="120" height="17" fill="#fff4d6" />
                <path d="M40 55h120M40 58h120M40 61h120M40 64h120M40 67h120" stroke="#2a2160" strokeOpacity=".45" strokeWidth=".9" />
                <g fill="#2a2160"><ellipse cx="52" cy="64" rx="2.6" ry="1.9" transform="rotate(-20 52 64)" /><ellipse cx="63" cy="61" rx="2.6" ry="1.9" transform="rotate(-20 63 61)" /><ellipse cx="74" cy="58" rx="2.6" ry="1.9" transform="rotate(-20 74 58)" /><ellipse cx="85" cy="61" rx="2.6" ry="1.9" transform="rotate(-20 85 61)" /><ellipse cx="98" cy="64" rx="2.6" ry="1.9" transform="rotate(-20 98 64)" /><ellipse cx="109" cy="58" rx="2.6" ry="1.9" transform="rotate(-20 109 58)" /></g>
                <path d="M54.3 63.4 V55 M65.3 60.4 V52 M76.3 57.4 V49 M87.3 60.4 V52 M100.3 63.4 V55 M111.3 57.4 V49" stroke="#2a2160" strokeWidth="1.1" />
                <path d="M140 60 C118 38 108 80 140 60 Z M140 60 C162 38 172 80 140 60 Z M138 62 L128 92 L134 88 L138 95 Z M142 62 L153 91 L147 88 L143 95 Z" fill="#fff4d6" stroke="#2a2160" strokeOpacity=".5" strokeWidth="1.2" strokeLinejoin="round" />
                <circle cx="140" cy="60" r="3.4" fill="#ffd9ea" stroke="#2a2160" strokeOpacity=".5" strokeWidth="1" />
                <path d="M94 12 h-9 M94 23 h-9 M106 17 h9 M106 27 h9" stroke="#3b1f10" strokeWidth="3" strokeLinecap="round" />
                <circle cx="83" cy="12" r="3.6" fill="#3b1f10" /><circle cx="83" cy="23" r="3.6" fill="#3b1f10" /><circle cx="117" cy="17" r="3.6" fill="#3b1f10" /><circle cx="117" cy="27" r="3.6" fill="#3b1f10" />
                <rect x="94" y="3" width="12" height="29" rx="3" fill="#8a4b26" />
                <rect x="97.5" y="7" width="5" height="22" rx="2" fill="#2b150a" />
                <circle cx="100" cy="-6" r="10" fill="#9c5d33" />
                <path d="M100 4 C88 4 88 -15 100 -15 C109 -15 109 -4 101 -4 C96.5 -4 96.5 -9.5 100.5 -9.5" fill="none" stroke="#4a2512" strokeWidth="2" strokeLinecap="round" />
                <path d="M92.5 -11 A9 9 0 0 1 104 -15.2" fill="none" stroke="#e0a066" strokeOpacity=".7" strokeWidth="1.5" strokeLinecap="round" />
                {FIREFLIES.map(([cx, cy, r, x, y, d], i) => (
                  <circle key={i} className={s.ff} cx={cx} cy={cy} r={r} style={{ ["--x" as string]: `${x}px`, ["--y" as string]: `${y}px`, ["--d" as string]: `${d}s` }} />
                ))}
              </svg>
            </button>
            <div ref={flyRef} className={s.flyer} />
          </div>
          <p className={s.hint}>{hint}</p>
          <p className={`${s.small} ${s.left}`}>{left ? `${left} of ${total} notes left in the jar` : "The jar is empty. Tap or shake to fill it back up."}</p>
          {SONG && <div className={s.song}><div ref={spotEl} /></div>}
          <button className={s.snd} onClick={toggleSound} aria-pressed={sound}>{sound ? "Sound on" : "Sound off"}</button>
          {SAMPLE && <p className={s.small}>Sample notes for now. {FROM}&apos;s real ones go here.</p>}
          <p className={s.sign}>{"\u2764\ufe0f"} {FROM}</p>
        </section>
        {/* A second section (the photo map) can go here later. */}
      </main>

      {card && (
        <div className={s.card} role="dialog" aria-modal="true" aria-labelledby="mom-note" onClick={(e) => { if (e.target === e.currentTarget) setCard(null); }}>
          {card.photo && (
            <figure key={`p${card.key}`} className={s.pol}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={card.photo[0]} alt={card.photo[1]} width={600} height={600} />
              <figcaption>{card.photo[1]}</figcaption>
            </figure>
          )}
          <article key={card.key} className={s.note} style={{ ["--paper" as string]: card.paper }}>
            <p id="mom-note" aria-live="polite" className={card.text.length > 120 ? s.long : undefined}>{card.text}</p>
            <p className={s.meta}>{card.meta}</p>
            <div className={s.row}>
              <button ref={againRef} className={`${s.b} ${s.b1}`} onClick={draw}>Another one</button>
              <button className={`${s.b} ${s.b2}`} onClick={() => setCard(null)}>Put it back</button>
            </div>
          </article>
        </div>
      )}
    </div>
  );
}
