// Recording what the owner does in the app (app/api/chongfuxi/activity.ts):
// `did(...)` anywhere in a screen. Events wait a few seconds and go together,
// so a tap never waits on the network; what is left goes when the app is put
// away, and what can't be sent (offline) is kept on the device for next time.
// Nothing is recorded for a visitor: ChongfuxiApp turns it on for the owner.

import type { Activity } from "./api";

const KEEP = "chongfuxi-activity";
/** Sent this long after the first event waiting, or at once when this many wait. */
const WAIT_MS = 8000;
const SEND_AT = 40;
/** Kept on the device at most while there is no connection; the oldest go first. */
const KEEP_MAX = 1000;
/** Taken by the server in one go (activity.ts BATCH_MAX). */
const BATCH = 200;

let on = false;
let waiting: Activity[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let sending = false;

const keep = () => {
  try {
    if (waiting.length) localStorage.setItem(KEEP, JSON.stringify(waiting.slice(-KEEP_MAX)));
    else localStorage.removeItem(KEEP);
  } catch {
    // No room, or no storage: what is waiting stays in memory.
  }
};

async function flush(leaving = false) {
  clearTimeout(timer);
  timer = undefined;
  if (!on || sending || !waiting.length) return;
  const batch = waiting.slice(0, BATCH);
  sending = true;
  keep();
  try {
    const res = await fetch("/api/chongfuxi/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: batch }),
      // The page may be going away: let the request outlive it.
      keepalive: leaving,
    });
    // Refused for good (signed out, or no storage): not worth keeping. A server error is tried again later.
    if (res.ok || (res.status >= 400 && res.status < 500)) waiting = waiting.slice(batch.length);
  } catch {
    // Offline: kept for the next time.
  } finally {
    sending = false;
    keep();
  }
}

/** Record that the owner did something. Cheap: call it from any handler. */
export function did(screen: string, act: string, more: Omit<Activity, "at" | "screen" | "act"> = {}) {
  if (!on) return;
  waiting.push({ at: Date.now(), screen, act, ...more });
  if (waiting.length >= SEND_AT) void flush();
  else timer ??= setTimeout(() => void flush(), WAIT_MS);
}

/** Start recording (the owner is signed in). Returns what stops it. */
export function startRecording(): () => void {
  on = true;
  try {
    waiting = [...(JSON.parse(localStorage.getItem(KEEP) ?? "[]") as Activity[]), ...waiting];
  } catch {
    // Nothing kept that can be read.
  }
  if (waiting.length) void flush();
  const away = () => document.visibilityState === "hidden" && void flush(true);
  document.addEventListener("visibilitychange", away);
  return () => {
    document.removeEventListener("visibilitychange", away);
    void flush(true);
    on = false;
  };
}

const HAN = /^[\u3400-\u9fff\u{20000}-\u{323af}]{1,4}$/u;
const TONED = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i;
/** What a tap is called: its label, or its words, cut short. */
const nameOf = (el: Element) => (el.getAttribute("aria-label") ?? el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60);

/**
 * Every tap on something pressable, in whichever screen is up: what was
 * tapped and where, by its label, never what was typed. A tap on a Chinese
 * word is recorded under that word. Books records its own, saying more
 * (`[data-records]`), so its taps aren't taken twice. Swipes aren't taps:
 * where one answers a card, the answer is in the review log.
 */
export function watchTaps(screen: () => string): () => void {
  const tapped = (e: MouseEvent) => {
    const el = e.target instanceof Element ? e.target.closest("button, a, summary, select, input[type=checkbox], input[type=radio], [role=button]") : null;
    if (!el || el.closest("[data-records]")) return;
    const label = nameOf(el);
    if (!label) return;
    // A word: Chinese alone, or first with its reading after it; not a title that happens to start with some.
    const first = label.split(" ")[0];
    const zh = HAN.test(first) && (first === label || TONED.test(label)) ? first : null;
    // What it was in: a sheet or a dialog has a name, and so do most sections.
    const part = el.closest("[role=dialog][aria-label], section[aria-label], [role=group][aria-label]")?.getAttribute("aria-label");
    did(screen(), "tap", { ...(zh ? { word: zh } : {}), detail: { label, ...(part ? { in: part.slice(0, 60) } : {}) } });
  };
  document.addEventListener("click", tapped, true);
  return () => document.removeEventListener("click", tapped, true);
}
