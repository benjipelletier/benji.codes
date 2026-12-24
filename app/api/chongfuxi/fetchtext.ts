// The Chinese text of a web page, for the text analyser: fetched on the
// server, its charset honoured (many Chinese sites are still GBK), and cut
// down to the lines of the page's body that carry Chinese, so menus, footers
// and scripts fall away. Owner only: it fetches whatever it is given.

/** Longest page read, in bytes. */
const PAGE_MAX = 4_000_000;
const TIMEOUT_MS = 15_000;
/** A line needs this many Han characters to be kept: menu items and labels have fewer. */
const LINE_MIN_HAN = 4;
/** A line this long is the story's own, not a menu's: a chapter runs from the first of them to the last. */
const PROSE_LINE = 20;

export class FetchError extends Error {}

/** A host that is this machine or a private network: not to be fetched. */
function isPrivate(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  // An IPv6 address: loopback, unique local or link local.
  if (h.includes(":")) return h === "::1" || /^(fc|fd|fe80)/.test(h);
  const ip = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!ip) return false;
  const [a, b] = [Number(ip[1]), Number(ip[2])];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export function checkUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new FetchError("That isn't a link.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new FetchError("Only http and https links can be read.");
  if (isPrivate(url.hostname)) throw new FetchError("That address can't be read from here.");
  return url;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ldquo: "“", rdquo: "”", hellip: "…", mdash: "—" };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const han = (s: string) => (s.match(/[㐀-鿿]/g) ?? []).length;

/**
 * The page's lines with Chinese in, from its article if it marks one, else
 * its body. In `prose` (a novel's chapter) a short line between longer ones
 * is somebody speaking (“嗯。”), so it stays.
 */
export function pageText(html: string, opts: { prose?: boolean } = {}): { title: string | null; text: string } {
  const title =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i)?.[1] ??
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ??
    null;
  let body = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|noscript|svg|template|iframe|nav|header|footer|aside|form)\b[\s\S]*?<\/\1>/gi, "");
  const article = body.match(/<article\b[\s\S]*?<\/article>/i)?.[0] ?? body.match(/<main\b[\s\S]*?<\/main>/i)?.[0];
  if (article && han(article) >= 200) body = article;
  const lines = decodeEntities(
    body
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/blockquote)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim());
  const long = lines.flatMap((l, i) => (han(l) >= PROSE_LINE ? [i] : []));
  const inside = (i: number) => !!opts.prose && long.length > 1 && i > long[0] && i < long[long.length - 1];
  const text = lines.filter((l, i) => han(l) >= LINE_MIN_HAN || (han(l) > 0 && inside(i))).join("\n");
  return { title: title ? decodeEntities(title).trim().slice(0, 200) : null, text };
}

/** Fetch a page and keep its Chinese text. */
export async function fetchPage(raw: string, opts: { prose?: boolean } = {}): Promise<{ title: string | null; text: string; url: string }> {
  const url = checkUrl(raw);
  let res: Response;
  try {
    res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.5",
        accept: "text/html,application/xhtml+xml",
      },
    });
  } catch {
    throw new FetchError("The page didn't answer.");
  }
  if (!res.ok) throw new FetchError(`The page answered ${res.status}.`);
  const bytes = new Uint8Array(await res.arrayBuffer()).slice(0, PAGE_MAX);
  // The charset: the header's, else the page's own meta, else UTF-8.
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 4096));
  const charset =
    res.headers.get("content-type")?.match(/charset=([\w-]+)/i)?.[1] ?? head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? "utf-8";
  let html: string;
  try {
    html = new TextDecoder(charset.toLowerCase()).decode(bytes);
  } catch {
    html = new TextDecoder("utf-8").decode(bytes);
  }
  const page = pageText(html, opts);
  if (han(page.text) < 10) throw new FetchError("No Chinese text found on that page.");
  return { ...page, url: url.toString() };
}

/** Longest PDF read, in bytes: a whole book fits. */
const PDF_MAX = 40_000_000;
const PDF_TIMEOUT_MS = 40_000;

/**
 * A link's Chinese text, whatever it is: a web page (as `fetchPage` reads it),
 * a PDF (its text layer, through unpdf; a scan with no text layer has none),
 * or plain text. For the catalogue's "Add a link".
 */
export async function fetchDocument(
  raw: string,
): Promise<{ title: string | null; text: string; url: string; format: "web" | "pdf" | "text"; pages: number | null }> {
  const url = checkUrl(raw);
  let res: Response;
  try {
    res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(PDF_TIMEOUT_MS),
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.5",
        accept: "text/html,application/xhtml+xml,application/pdf,text/plain;q=0.9,*/*;q=0.5",
      },
    });
  } catch {
    throw new FetchError("The link didn't answer.");
  }
  if (!res.ok) throw new FetchError(`The link answered ${res.status}.`);
  const type = res.headers.get("content-type") ?? "";
  const length = Number(res.headers.get("content-length")) || 0;
  if (length > PDF_MAX) throw new FetchError(`That file is ${Math.round(length / 1e6)} MB: ${PDF_MAX / 1e6} MB at most.`);
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await res.arrayBuffer());
  } catch {
    throw new FetchError("The link stopped answering part way.");
  }
  const isPdf = /application\/pdf/i.test(type) || new TextDecoder("latin1").decode(bytes.slice(0, 5)) === "%PDF-";
  if (isPdf) {
    if (bytes.length > PDF_MAX) throw new FetchError(`That file is over ${PDF_MAX / 1e6} MB.`);
    const { getDocumentProxy, extractText, getMeta } = await import("unpdf");
    let text: string;
    let pages: number;
    let title: string | null = null;
    try {
      const pdf = await getDocumentProxy(bytes);
      const meta = await getMeta(pdf).catch(() => null);
      const t = (meta?.info as Record<string, unknown> | undefined)?.Title;
      // Word's export names itself in the title ("Microsoft Word - 书名.doc").
      const clean = typeof t === "string" ? t.replace(/^Microsoft Word\s*-\s*/i, "").replace(/\.(docx?|pdf)$/i, "").trim() : "";
      title = clean ? clean.slice(0, 200) : null;
      const got = await extractText(pdf, { mergePages: true });
      text = Array.isArray(got.text) ? got.text.join("\n") : got.text;
      pages = got.totalPages;
    } catch {
      throw new FetchError("That PDF couldn't be read.");
    }
    // A PDF breaks its lines where the page does, words and all (怎么 / 样): joined again between Chinese.
    text = text.replace(/([㐀-鿿，、；：“‘《（])[ \t]*\n[ \t]*(?=[㐀-鿿，。、；：！？”’》）])/g, "$1");
    if (han(text) < 10) throw new FetchError("No Chinese text in that PDF (a scan has no text to read).");
    const name = decodeURIComponent(url.pathname.split("/").pop() ?? "").replace(/\.pdf$/i, "");
    return { title: title ?? (name || null), text, url: url.toString(), format: "pdf", pages };
  }
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 4096));
  const charset = type.match(/charset=([\w-]+)/i)?.[1] ?? head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? "utf-8";
  let decoded: string;
  try {
    decoded = new TextDecoder(charset.toLowerCase()).decode(bytes.slice(0, PAGE_MAX * 4));
  } catch {
    decoded = new TextDecoder("utf-8").decode(bytes.slice(0, PAGE_MAX * 4));
  }
  if (/text\/plain/i.test(type) || !/<[a-z!][\s\S]*>/i.test(decoded.slice(0, 2000))) {
    if (han(decoded) < 10) throw new FetchError("No Chinese text found at that link.");
    const name = decodeURIComponent(url.pathname.split("/").pop() ?? "").replace(/\.\w+$/, "");
    return { title: name || null, text: decoded, url: url.toString(), format: "text", pages: null };
  }
  const page = pageText(decoded);
  if (han(page.text) < 10) throw new FetchError("No Chinese text found on that page.");
  return { ...page, url: url.toString(), format: "web", pages: null };
}
