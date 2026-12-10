// Sebere všechny texty, které přehrávač u tréninku z bloků čte nahlas
// (úvody bloků pro různé počty lidí, organizační pauzy, kola, pevné hlášky).
// Výstup = JSON pole textů na stdout; dál ho zpracuje scripts/hlas-hanka.py.
//   npx tsx scripts/hlas-vety.ts > vety.json
import { BLOCK_DATA, generatePlan, oddNote, peopleNote, planToSegments, type PlanParams } from "../src/lib/trainer/blocks";

const texts = new Set<string>([
  "Střídejte se.", "V půlce se na znamení vyměníte.", "Celé kolo jeden, pak se vyměníte.",
  "Výměna rolí.", "Střídání.", "Hlasový trenér je připraven.",
]);
const add = (segs: ReturnType<typeof planToSegments>) => {
  for (const s of segs) {
    const t = s.kind === "work" ? `${s.spokenName}. ${s.voiceText ?? ""}` : s.voiceText ?? "";
    if (t.trim()) texts.add(t);
  }
};
const base: PlanParams = {
  delka: 60, lidi: 1, trener: false, uroven: "pokr", vybaveni: BLOCK_DATA.vybaveni.map((v) => v.id),
  rezim: "vlastni", co: ["lapy", "dvojice_stridani", "pytel"], sablona: "technika",
  vlastni: BLOCK_DATA.faze.map((f) => f.id), sampioni: false,
};
// každý blok pro 1–8 lidí s trenérem i bez
for (const blok of BLOCK_DATA.bloky) {
  for (let lidi = 1; lidi <= 8; lidi++) for (const trener of [false, true]) {
    const p = { ...base, lidi, trener };
    const it = { blok, faze: blok.faze, min: blok.delka, start: 0, lidiText: peopleNote(blok, p), lichy: oddNote(blok, p) };
    add(planToSegments({ items: [it], notes: [], total: blok.delka }, p));
  }
}
// celé plány: organizační pauzy, počty kol, výměny rolí
let seed = 1;
for (const rezim of ["lapypytel", "sablona", "vlastni"] as const)
  for (const sablona of BLOCK_DATA.sablony.map((s) => s.id))
    for (const lidi of [1, 2, 3, 4, 5, 6]) for (const trener of [false, true])
      for (const delka of [30, 45, 60, 75, 90]) for (let k = 0; k < 3; k++) {
        if (rezim !== "sablona" && sablona !== "technika") continue;
        const p = { ...base, rezim, sablona, lidi, trener, delka };
        add(planToSegments(generatePlan(p, seed++), p));
      }
process.stdout.write(JSON.stringify([...texts]));
