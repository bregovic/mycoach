"""Namluví pokyny tréninku z bloků hlasem Hanka (ElevenLabs) po větách → public/hlas/*.mp3 + index.json.

Přehrávač rozdělí text na věty (stejně jako sentences() níž) a každou větu, která je
v index.json, přehraje z MP3; chybějící přečte hlas prohlížeče.

    npx tsx scripts/hlas-vety.ts > vety.json
    python -I scripts/hlas-hanka.py vety.json [--pocet]
Klíč: ~/.elevenlabs-klic.txt (nikdy do repa).
"""
import hashlib, json, os, re, subprocess, sys, time, urllib.request, urllib.error, concurrent.futures as cf

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(os.path.expanduser("~"), ".cache", "mycoach-hanka") + os.sep   # syrové MP3 mimo repo
OUT = os.path.join(ROOT, "public", "hlas") + os.sep
FF = r"C:/Users/Wendulka/Documents/Webhry/Quizz/backup/x/sound/Origin2/ffmpeg.exe"
VOICE = "12CHcREbuPdJY02VY7zT"  # Hanka
CISLO = {"1": "jedna", "2": "dva", "3": "tři", "4": "čtyři", "5": "pět", "6": "šest"}
POCTY = ["", "jedna", "dva", "tři", "čtyři", "pět", "šest", "sedm", "osm", "devět", "deset", "jedenáct", "dvanáct",
         "třináct", "čtrnáct", "patnáct", "šestnáct", "sedmnáct", "osmnáct", "devatenáct", "dvacet"]


def sentences(text):
    """Stejné dělení jako v src/lib/trainer/hlas.ts (vety)."""
    text = re.sub(r"&", " a ", text or "")
    return [re.sub(r"\s+", " ", s).strip() for s in re.findall(r"[^.!?:]+[.!?:]*", text) if s.strip(" .!?:")]


def key(s):
    return hashlib.md5(s.encode("utf8")).hexdigest()[:12]


# výslovnost: přejatá slova čte čeština tvrdě (ti → ty, di → dy); v textu zůstává pravopis
PRON = [("trénink", "trénynk"), ("direkt", "dyrekt"), ("medicinbal", "medycynbal"), ("statick", "statyck"),
        ("taktick", "taktyck"), ("pivot", "pyvot"), ("drill", "dril")]
# anglické boxerské výrazy čte česky po písmenech (jab → „jab“) → přepis podle výslovnosti;
# stejný seznam je v src/lib/trainer/hlas.ts (ANGLICTINA) pro hlas prohlížeče
ANGLICTINA = [(r"\bworld's greatest stretch", "vórlds grejtest streč"), (r"\bhollow body hold", "holou body hould"),
              (r"\bslip and rip", "slip end rip"), (r"\bwillie bag", "vily beg"), (r"\bjab", "džeb"),
              (r"\bfeint", "fejnt"), (r"\broll", "roul"), (r"\bshuffle", "šafl"), (r"\bparry", "pery"),
              (r"\bplank", "plenk"), (r"\bfinisher", "fynyšr"), (r"\bskipping", "skipynk"),
              (r"\bkettlebell", "ketlbel"), (r"\bsparring", "sparynk")]


def spoken(s):
    for a, b in ANGLICTINA:
        s = re.sub(a, lambda m: b.capitalize() if m.group(0)[0].isupper() else b, s, flags=re.I)
    for a, b in PRON:
        s = re.sub(a, lambda m: b.capitalize() if m.group(0)[0].isupper() else b, s, flags=re.I)
    # kombinace čísly: 1-2-3b-2 → „jedna dva tři na tělo dva“ (čárka až mezi kombinacemi)
    def combo(m):
        return " ".join(CISLO[x[0]] + (" na tělo" if x.endswith("b") else "") for x in (y.strip() for y in m.group(0).split("-")))
    s = re.sub(r"(?<![\d,])[1-6]b?(?:\s*-\s*[1-6]b?)+(?![\d])", combo, s)
    s = re.sub(r"([1-6])b", lambda m: CISLO[m.group(1)] + " na tělo", s)
    s = re.sub(r"\s*\(\s*\d+\s*\)", "", s)                      # „Každý zvlášť (4)“ – počet je vidět na displeji
    s = re.sub(r"(\d+(?:,\d+)?)\s*–\s*(\d+(?:,\d+)?)", lambda m: f"{m.group(1)} až {m.group(2)}", s)  # rozsah 3–4
    s = re.sub(r"^(Kolo) (\d+)\.$", lambda m: f"Kolo {POCTY[int(m.group(2))] if int(m.group(2)) < len(POCTY) else m.group(2)}.", s)
    s = s.replace("→", ",").replace(";", ",").replace(" + ", " a ").replace("×", "krát").replace(" / ", ", ")
    s = re.sub(r"\s+,", ",", s)
    return re.sub(r"\s+", " ", s).strip()


texts = json.load(open(sys.argv[1], encoding="utf-8"))
todo = {}
for t in texts:
    for s in sentences(t):
        todo[s] = key(spoken(s))  # jiná výslovnost = nový soubor
missing = sorted({h: s for s, h in todo.items() if not os.path.exists(RAW + h + ".mp3")}.items())
print("vět:", len(todo), "chybí:", len(missing), "znaků k namluvení:", sum(len(spoken(s)) for _, s in missing))
if "--ukazka" in sys.argv:
    for s in list(todo)[:400]:
        if spoken(s) != s:
            print(" ", s, "→", spoken(s))
if "--pocet" in sys.argv or "--ukazka" in sys.argv:
    raise SystemExit
KEY = open(os.path.expanduser(r"~/.elevenlabs-klic.txt"), encoding="utf-8-sig").read().strip()
os.makedirs(RAW, exist_ok=True)
os.makedirs(OUT, exist_ok=True)
fails = []


def gen(item):
    h, s = item
    body = {"text": spoken(s), "model_id": "eleven_multilingual_v2", "language_code": "cs",
            "voice_settings": {"stability": 0.55, "similarity_boost": 0.8, "style": 0.15, "speed": 1.0}}
    for a in range(5):
        r = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128",
                                   data=json.dumps(body).encode(), headers={"xi-api-key": KEY, "Content-Type": "application/json"})
        try:
            open(RAW + h + ".mp3", "wb").write(urllib.request.urlopen(r, timeout=90).read())
            return
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503):
                time.sleep(3 * (a + 1)); continue
            fails.append((s, e.code, e.read().decode()[:150])); return
        except Exception:
            time.sleep(3)
    fails.append((s, "retries"))


with cf.ThreadPoolExecutor(4) as ex:
    list(ex.map(gen, missing))
print("chyby:", fails[:5])


def conv(h):
    src, dst = RAW + h + ".mp3", OUT + h + ".mp3"
    if os.path.exists(dst) and os.path.getmtime(dst) > os.path.getmtime(src):
        return
    r = subprocess.run([FF, "-hide_banner", "-nostats", "-i", src, "-af", "volumedetect", "-f", "null", "-"],
                       capture_output=True, text=True, errors="replace").stderr
    mean = float(re.search(r"mean_volume: (-?[\d.]+) dB", r).group(1))
    peak = float(re.search(r"max_volume: (-?[\d.]+) dB", r).group(1))
    gain = min(-18.0 - mean, -1.0 - peak + 8)
    subprocess.run([FF, "-hide_banner", "-loglevel", "error", "-y", "-i", src, "-map_metadata", "-1",
                    "-af", f"volume={gain:.2f}dB,alimiter=limit=0.89:attack=2:release=40",
                    "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "56k", dst], check=True)


have = {s: h for s, h in todo.items() if os.path.exists(RAW + h + ".mp3")}
with cf.ThreadPoolExecutor(8) as ex:
    list(ex.map(conv, set(have.values())))
# staré soubory, které už žádná věta nepoužívá, pryč
for f in os.listdir(OUT):
    if f.endswith(".mp3") and f[:-4] not in set(have.values()):
        os.remove(OUT + f)
json.dump(have, open(OUT + "index.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print("hotovo, v indexu:", len(have))
