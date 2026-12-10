// Nahraný hlas (Hanka, ElevenLabs) po větách: public/hlas/<otisk>.mp3 + index.json
// { věta: otisk }. Generuje scripts/hlas-hanka.py – dělení na věty musí být stejné jako tam.

export function vety(text: string): string[] {
  const t = (text || "").replace(/&/g, " a ");
  return (t.match(/[^.!?:]+[.!?:]*/g) || [])
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter((s) => s.replace(/[ .!?:]/g, "").length > 0);
}

let index: Record<string, string> | null = null;
let loading: Promise<Record<string, string>> | null = null;

/** Index nahraných vět (načte se jednou; při chybě prázdný = vše čte prohlížeč). */
export function hlasIndex(): Promise<Record<string, string>> {
  if (index) return Promise.resolve(index);
  if (!loading) {
    loading = fetch("/hlas/index.json")
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}))
      .then((j: Record<string, string>) => (index = j));
  }
  return loading;
}

// Anglické boxerské výrazy podle výslovnosti (český hlas by četl „jab“ po písmenech).
// Stejný seznam je ve scripts/hlas-hanka.py (ANGLICTINA).
const ANGLICTINA: [RegExp, string][] = [
  [/\bworld's greatest stretch/gi, "vórlds grejtest streč"],
  [/\bhollow body hold/gi, "holou body hould"],
  [/\bslip and rip/gi, "slip end rip"],
  [/\bwillie bag/gi, "vily beg"],
  [/\bjab/gi, "džeb"],
  [/\bfeint/gi, "fejnt"],
  [/\broll/gi, "roul"],
  [/\bshuffle/gi, "šafl"],
  [/\bparry/gi, "pery"],
  [/\bplank/gi, "plenk"],
  [/\bfinisher/gi, "fynyšr"],
  [/\bskipping/gi, "skipynk"],
  [/\bkettlebell/gi, "ketlbel"],
  [/\bsparring/gi, "sparynk"],
];

/** Text pro hlas prohlížeče – přepis anglických výrazů podle výslovnosti. */
export function vyslovnost(text: string): string {
  let t = text;
  for (const [re, b] of ANGLICTINA) t = t.replace(re, (m) => (m[0] === m[0].toUpperCase() ? b[0].toUpperCase() + b.slice(1) : b));
  return t;
}

export const hlasUrl = (h: string) => `/hlas/${h}.mp3`;
