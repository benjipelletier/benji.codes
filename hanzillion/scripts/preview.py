"""Build local playtest pages for upcoming Hanzillion days.

    python3 hanzillion/scripts/preview.py            # every day file
    python3 hanzillion/scripts/preview.py 2026-12-22 # from that day on

Writes hanzillion/preview/index.html and one page per day (git-ignored).
Open index.html straight from disk: no server, nothing sent anywhere.
Playtest pages don't submit results or touch the real day's streak.
"""
import json, os, sys, html

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DAYS = os.path.join(ROOT, "days")
OUT = os.path.join(ROOT, "preview")

tpl = open(os.path.join(ROOT, "src", "page.html"), encoding="utf8").read()
files = sorted(f for f in os.listdir(DAYS) if f.endswith(".json"))
if len(sys.argv) > 1:
    files = [f for f in files if f[:10] >= sys.argv[1]]
os.makedirs(OUT, exist_ok=True)
rows = []
for i, f in enumerate(files):
    d = json.load(open(os.path.join(DAYS, f), encoding="utf8"))
    d["test"] = True
    if i + 1 < len(files):
        d["next"] = files[i + 1][:10] + ".html"
    data = json.dumps(d, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    open(os.path.join(OUT, f[:10] + ".html"), "w", encoding="utf8").write(tpl.replace("__DATA__", data))
    qs = " · ".join(html.escape(r.get("zh", "")) for r in d["rounds"])
    rows.append(f'<li><a href="{f[:10]}.html">No. {d["n"] + 1} · {f[:10]}</a><br><small>{qs}</small></li>')
open(os.path.join(OUT, "index.html"), "w", encoding="utf8").write(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
    '<title>Hanzillion playtest</title><style>body{font:16px system-ui;background:#16110d;color:#f1e3c8;'
    'max-width:640px;margin:24px auto;padding:0 16px}a{color:#f0b86e}li{margin:10px 0}small{color:#a8977c}</style>'
    "<h1>Hanzillion playtest</h1><ol>" + "".join(rows) + "</ol>")
print(f"{len(files)} days → {os.path.join(OUT, 'index.html')}")
