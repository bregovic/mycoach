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

export const hlasUrl = (h: string) => `/hlas/${h}.mp3`;
