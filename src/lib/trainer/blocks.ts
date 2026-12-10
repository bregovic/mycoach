// Boxerský trénink z bloků (src/data/box-bloky.json): plán po fázích → segmenty
// pro hlasový přehrávač. Vychází z uživatelova gen.js (materiály 29. 11. 2026),
// navíc: paměť posledních tréninků, organizační pauzy (bandáže, pití, přesun)
// a převod formátu bloku („3 × 3 min, pauza 1 min“) na kola s gongem.
import raw from "@/data/box-bloky.json";
import type { Segment } from "./types";

export type Level = "zac" | "mirne" | "pokr";
export type PeopleType = "jednotlivci" | "dvojice" | "trener" | "skupina";

export interface Block {
  id: string;
  faze: string;
  nazev: string;
  zatez: "technika" | "dynamika" | "sila" | "kondice" | "regenerace";
  intenzita: number;
  delka: number;
  delkaMin: number;
  delkaMax: number;
  format: string;
  lide: { typ: PeopleType; min: number; lichy: string | null };
  vybaveni: string[];
  uroven: Level | "vse";
  popis: string;
  body: string[];
  /** Mluvený úvod bloku (plynulý text pro hlas); bez něj se skládá z názvu, popisu a bodů. */
  hlas?: string;
  varianty: string[];
  zdroj: { nazev: string; url?: string } | null;
  inspirace: string | null;
}

export interface BlockData {
  faze: { id: string; nazev: string }[];
  vybaveni: { id: string; nazev: string }[];
  sablony: { id: string; nazev: string; popis: string; faze: [string, number][] }[];
  bloky: Block[];
}

export const BLOCK_DATA = raw as unknown as BlockData;

export interface PlanParams {
  delka: number; // minuty celkem, včetně organizačních pauz
  lidi: number;
  trener: boolean;
  uroven: Level;
  vybaveni: string[];
  rezim: "lapypytel" | "sablona" | "vlastni";
  co: string[]; // režim lapypytel: které části (lapy, dvojice_stridani, pytel)
  sablona: string;
  vlastni: string[]; // id fází
  sampioni: boolean; // přednost blokům inspirovaným šampiony
}

export interface PlanItem {
  blok: Block;
  faze: string;
  min: number;
  start: number;
  lidiText: string;
  lichy: string | null;
  navic?: boolean;
}

export interface Plan {
  items: PlanItem[];
  notes: string[];
  total: number; // minuty bloků (bez organizačních pauz)
}

const LEVEL: Record<Level, number> = { zac: 0, mirne: 1, pokr: 2 };
export const DEFAULT_W: Record<string, number> = {
  rozcvicka: 14, stinovy: 7, nohy: 7, vybusnost: 10, sila: 16, lapy: 15,
  dvojice_stridani: 12, dvojice_kola: 15, obrana: 10, specialni: 8, pytel: 18,
  sparing: 25, kondice: 12, core: 7, zklidneni: 8,
};

/** Domácí vybavení – předvolba pro trénink doma. */
export const HOME_EQUIPMENT = ["svihadlo", "cinky", "guma"];

function rngFrom(seed: number) {
  let s = (seed >>> 0) % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function eligible(b: Block, p: PlanParams): boolean {
  if (b.uroven !== "vse" && LEVEL[b.uroven] > LEVEL[p.uroven]) return false;
  if (!b.vybaveni.every((v) => p.vybaveni.includes(v))) return false;
  const n = p.lidi, t = b.lide.typ;
  if (t === "dvojice") return n >= 2;
  if (t === "trener") return n >= 2 || p.trener;
  if (t === "skupina") return n >= (b.lide.min || 1);
  return true;
}

const dv = (k: number) => (k === 1 ? "1 dvojice" : k < 5 ? `${k} dvojice` : `${k} dvojic`);
export function peopleNote(b: Block, p: PlanParams): string {
  const n = p.lidi, t = b.lide.typ;
  if (t === "jednotlivci") return n === 1 ? "Sám" : `Každý zvlášť (${n})`;
  if (t === "skupina") return `Celá skupina (${n})`;
  if (t === "trener" && p.trener && n === 1) return "S trenérem";
  if (t === "trener" && p.trener) {
    return n % 2 === 0 ? `${dv(n / 2)} drží lapy navzájem, trenér rotuje` : `Trenér drží jednomu, ostatní ${dv((n - 1) / 2)}`;
  }
  if (n === 2) return "1 dvojice";
  if (n % 2 === 0) return dv(n / 2);
  if (n === 3) return "1 trojice";
  return `${dv((n - 3) / 2)} + 1 trojice`;
}

export function oddNote(b: Block, p: PlanParams): string | null {
  const t = b.lide.typ;
  if (p.lidi % 2 === 1 && (t === "dvojice" || (t === "trener" && !p.trener))) {
    return b.lide.lichy || "Lichý počet: trojice s rotací po kole.";
  }
  return null;
}

// Hrubé štítky obsahu – aby po sobě nešly dva bloky o tomtéž (např. dvakrát háky).
const TAGS: [string, RegExp][] = [
  ["direkt", /\b(direkt|jab|1-2|zadní ruk)/i],
  ["hak", /\bhák|háky|háku/i],
  ["zvedak", /zvedák|zvedáky/i],
  ["telo", /na tělo|játra|solar/i],
  ["obrana", /úhyb|úklon|krytí|blok|slip|roll|parír/i],
  ["nohy", /nohy|krok|pivot|úkrok|footwork/i],
  ["kontra", /kontr/i],
];
function tags(b: Block): Set<string> {
  const t = `${b.nazev} ${b.popis} ${b.body.join(" ")}`;
  return new Set(TAGS.filter(([, re]) => re.test(t)).map(([k]) => k));
}
const tagCache = new Map<string, Set<string>>();
const tagsOf = (b: Block) => tagCache.get(b.id) ?? (tagCache.set(b.id, tags(b)), tagCache.get(b.id)!);
function overlap(a: Block, b: Block) {
  const A = tagsOf(a), B = tagsOf(b);
  let n = 0;
  for (const x of A) if (B.has(x)) n++;
  return n;
}

/** Režim „Lapy a pytel“: jen hlavní část tréninku, v tomto pořadí a poměru. */
export const LP_PARTS: [string, string, number][] = [
  ["lapy", "Lapy ve dvojici (navzájem si držíte)", 55],
  ["dvojice_stridani", "Nácviky ve dvojici bez lap", 25],
  ["pytel", "Pytel", 45],
];

function phasePlan(p: PlanParams, data: BlockData) {
  if (p.rezim === "lapypytel") return LP_PARTS.filter(([f]) => p.co.includes(f)).map(([faze, , w]) => ({ faze, w }));
  if (p.rezim === "sablona") {
    const t = data.sablony.find((s) => s.id === p.sablona) || data.sablony[0];
    return t.faze.map(([faze, w]) => ({ faze, w }));
  }
  return data.faze.map((f) => f.id).filter((f) => p.vlastni.includes(f)).map((faze) => ({ faze, w: DEFAULT_W[faze] || 10 }));
}

/** Skóre kandidáta: náhoda + tresty za opakování (stejná zátěž, obsah, nedávné tréninky). */
function score(c: Block, last: Block | null, rng: () => number, p: PlanParams, recent: Map<string, number>) {
  let s = rng();
  if (last && c.zatez === last.zatez) s -= 0.45;
  if (last && c.intenzita >= 4 && last.intenzita >= 4) s -= 0.35;
  if (last && overlap(c, last) >= 2) s -= 0.4;
  if (p.sampioni && c.inspirace) s += 0.5;
  const r = recent.get(c.id); // 0 = minulý trénink, 1 = předminulý…
  if (r !== undefined) s -= r < 3 ? 0.7 : 0.3;
  return s;
}

function pickBlocks(cands: Block[], budget: number, prev: Block | null, rng: () => number, used: Set<string>, p: PlanParams, recent: Map<string, number>) {
  const out: { blok: Block; min: number }[] = [];
  let rem = budget, last = prev;
  const minLen = Math.min(...cands.map((c) => c.delkaMin));
  let guard = 0;
  while (rem >= minLen && guard++ < 12) {
    const pool = cands.filter((c) => !used.has(c.id) && c.delkaMin <= rem);
    if (!pool.length) break;
    let best: Block | null = null, bestS = -1e9;
    for (const c of pool) {
      let s = score(c, last, rng, p, recent);
      if (c.delka > rem) s -= 0.25;
      if (s > bestS) { bestS = s; best = c; }
    }
    const b = best!;
    const d = Math.max(b.delkaMin, Math.min(b.delka, b.delkaMax, rem));
    out.push({ blok: b, min: d });
    used.add(b.id);
    rem -= d;
    last = b;
  }
  for (const it of out) {
    if (rem <= 0) break;
    const add = Math.min(rem, it.blok.delkaMax - it.min);
    it.min += add;
    rem -= add;
  }
  // v rámci fáze od lehčího k těžšímu (hlava a pata), regenerace mimo rozcvičku/zklidnění na konec
  const key = (it: { blok: Block }) =>
    it.blok.zatez === "regenerace" && it.blok.faze !== "rozcvicka" && it.blok.faze !== "zklidneni" ? 9 : it.blok.intenzita;
  out.sort((a, b) => key(a) - key(b));
  return { items: out, rem };
}

function generateRaw(p: PlanParams, data: BlockData, seed: number, recent: Map<string, number>): Plan {
  const rng = rngFrom(seed);
  const notes: string[] = [];
  let phases = phasePlan(p, data).map((x) => ({ ...x, cands: data.bloky.filter((b) => b.faze === x.faze && eligible(b, p)) }));
  const dropped = phases.filter((x) => !x.cands.length).map((x) => x.faze);
  if (dropped.length) {
    const names = dropped.map((id) => data.faze.find((f) => f.id === id)?.nazev || id);
    notes.push(`Vynecháno (pro zadaný počet lidí, úroveň nebo vybavení není vhodný blok): ${names.join(", ")}.`);
  }
  phases = phases.filter((x) => x.cands.length);
  if (!phases.length) return { items: [], notes: notes.concat("Žádná fáze nemá vhodné bloky – přidej vybavení nebo fáze."), total: 0 };
  const sumW = phases.reduce((a, x) => a + x.w, 0);
  const floorOf = (x: (typeof phases)[number]) => Math.max(3, Math.min(...x.cands.map((c) => c.delkaMin)));
  const alloc = phases.map((x) => Math.max(floorOf(x), Math.round((p.delka * x.w) / sumW)));
  let diff = p.delka - alloc.reduce((a, b) => a + b, 0);
  for (let i = 0; diff !== 0 && i < 200; i++) {
    // ubírá se tam, kde je nejvíc nad minimem fáze; přidává největší fázi
    const slack = alloc.map((a, k) => a - floorOf(phases[k]));
    const j = diff > 0 ? alloc.indexOf(Math.max(...alloc)) : slack.indexOf(Math.max(...slack));
    if (diff < 0 && slack[j] <= 0) break;
    alloc[j] += diff > 0 ? 1 : -1;
    diff += diff > 0 ? -1 : 1;
  }
  const used = new Set<string>();
  const items: PlanItem[] = [];
  let carry = 0;
  let prev: Block | null = null;
  phases.forEach((x, i) => {
    const r = pickBlocks(x.cands, alloc[i] + carry, prev, rng, used, p, recent);
    carry = r.rem;
    r.items.forEach((it) => {
      items.push({ ...it, faze: x.faze, start: 0, lidiText: "", lichy: null });
      prev = it.blok;
    });
  });
  if (carry > 0 && items.length) {
    const main = items.filter((it) => !["rozcvicka", "zklidneni"].includes(it.faze));
    const tgt = (main.length ? main : items).reduce((a, b) => (b.min > a.min ? b : a));
    tgt.min += carry;
    if (tgt.min > tgt.blok.delkaMax) tgt.navic = true;
  }
  items.forEach((it) => { it.lidiText = peopleNote(it.blok, p); it.lichy = oddNote(it.blok, p); });
  if (p.lidi % 2 === 1 && p.lidi > 1 && items.some((i) => i.lichy)) {
    notes.push(`Lichý počet (${p.lidi}): u párových drilů jedna trojice s rotací – návod je u každého bloku.`);
  }
  const plan = { items, notes, total: 0 };
  retime(plan);
  return plan;
}

/**
 * Sestaví plán tak, aby se do zadané délky vešly i organizační pauzy:
 * první průchod zjistí, kolik pauz vyjde, druhý dá blokům o to méně času.
 * `recent` = id bloků z posledních tréninků (index = jak dávno).
 */
export function generatePlan(p0: PlanParams, seed: number, recentRuns: string[][] = [], data = BLOCK_DATA): Plan {
  // v režimu lapy a pytel se počítá jen s lapami a pytlem, ať nevypadnou bloky na ostatní pomůcky
  const p = p0.rezim === "lapypytel" ? { ...p0, vybaveni: ["lapy", "pytel"] } : p0;
  if (swapsRoles(p)) {
    // lapy ve dvojici: blok musí pojmout aspoň dvě kola (každý jednou boxuje)
    data = { ...data, bloky: data.bloky.map((b) => b.faze !== "lapy" ? b
      : { ...b, delkaMin: Math.max(b.delkaMin, 6), delka: Math.max(b.delka, 7), delkaMax: Math.max(b.delkaMax, 9) }) };
  }
  const recent = new Map<string, number>();
  recentRuns.forEach((ids, i) => ids.forEach((id) => { if (!recent.has(id)) recent.set(id, i); }));
  const first = generateRaw(p, data, seed, recent);
  const overheadMin = Math.round(orgPauses(first, p).reduce((a, x) => a + x.sec, 0) / 60);
  if (!overheadMin || p.delka - overheadMin < 8) return first;
  const plan = generateRaw({ ...p, delka: p.delka - overheadMin }, data, seed, recent);
  return plan;
}

/** Lapy drží parťák → po kole se boxer a držitel vymění. */
export const swapsRoles = (p: PlanParams) => p.lidi >= 2 && !p.trener;

export function reroll(plan: Plan, idx: number, p0: PlanParams, seed: number, data = BLOCK_DATA): boolean {
  const p = p0.rezim === "lapypytel" ? { ...p0, vybaveni: ["lapy", "pytel"] } : p0;
  const it = plan.items[idx];
  const usedIds = new Set(plan.items.map((i) => i.blok.id));
  const prev = idx > 0 ? plan.items[idx - 1].blok : null;
  const cands = data.bloky.filter((b) => b.faze === it.faze && eligible(b, p) && !usedIds.has(b.id));
  if (!cands.length) return false;
  const rng = rngFrom(seed);
  let best: Block | null = null, bestS = -1e9;
  for (const c of cands) {
    let s = score(c, prev, rng, p, new Map());
    if (Math.abs(c.delka - it.min) > 4) s -= 0.2;
    if (s > bestS) { bestS = s; best = c; }
  }
  it.blok = best!;
  it.min = Math.max(best!.delkaMin, Math.min(it.min, best!.delkaMax + (it.navic ? 99 : 0)));
  it.lidiText = peopleNote(best!, p);
  it.lichy = oddNote(best!, p);
  retime(plan);
  return true;
}

export function retime(plan: Plan) {
  let t = 0;
  plan.items.forEach((it) => { it.start = t; t += it.min; });
  plan.total = t;
}

/* ---------- organizační pauzy ---------- */

// Fáze, kde se tluče do lap/pytle/partnera → bandáže a rukavice předem.
const GLOVES = new Set(["lapy", "pytel", "specialni", "dvojice_stridani", "dvojice_kola", "sparing"]);

export interface OrgPause { before: number; sec: number; name: string; voice: string }

export function orgPauses(plan: Plan, p: PlanParams): OrgPause[] {
  const out: OrgPause[] = [];
  const eq = (id: string) => BLOCK_DATA.vybaveni.find((v) => v.id === id)?.nazev.toLowerCase() || id;
  // jen hlavní část (lapy a pytel): bandáže a rozcvičku řešíte sami
  let gloves = p.rezim === "lapypytel", guards = p.rezim === "lapypytel", sinceDrink = 0;
  plan.items.forEach((it, i) => {
    const b = it.blok;
    if (i > 0 && sinceDrink >= 20) {
      out.push({ before: i, sec: 60, name: "Pauza na pití", voice: "Minuta pauza. Napijte se a vydýchejte." });
      sinceDrink = 0;
    }
    if (!gloves && GLOVES.has(it.faze)) {
      gloves = true;
      const sec = p.lidi > 1 ? 180 : 120;
      out.push({ before: i, sec, name: "Bandáže a rukavice", voice: `Teď si namotejte bandáže a nasaďte rukavice. Máte ${sec / 60} minuty.` });
    }
    if (!guards && b.vybaveni.includes("chranic")) {
      guards = true;
      out.push({ before: i, sec: 90, name: "Chrániče a přilby", voice: "Nasaďte chrániče zubů a přilby. Zkontrolujte se navzájem." });
    }
    const prevEq = i > 0 ? plan.items[i - 1].blok.vybaveni.filter((v) => v !== "chranic") : [];
    const newEq = b.vybaveni.filter((v) => v !== "chranic" && !prevEq.includes(v) && !(gloves && (v === "lapy" || v === "pytel") && out.some((o) => o.before === i)));
    if (i > 0 && newEq.length) {
      const here = out.filter((o) => o.before === i);
      const what = `Připravte si: ${newEq.map(eq).join(", ")}.`;
      if (here.length) here[here.length - 1].voice += " " + what;
      else out.push({ before: i, sec: 30, name: "Přesun a příprava", voice: `Přesun. ${what}` });
    }
    sinceDrink += it.min;
  });
  return out;
}

/* ---------- formát bloku → kola ---------- */

const num = (a: string, b?: string) => (b ? (Number(a) + Number(b)) / 2 : Number(a));
const sec = (n: number, unit: string) => Math.round(unit.startsWith("min") ? n * 60 : n);

/** Časovaná kola z textu formátu; null = blok na opakování (jeden úsek). */
export function parseRounds(format: string): { workSec: number; restSec: number } | null {
  const m = format.match(/(\d+)(?:\s*[–-]\s*(\d+))?\s*(?:kol[a]?|sérií|stanovišť|cviků|pozic)?\s*×\s*(\d+)(?:\s*[–-]\s*(\d+))?\s*(min|s)\b/);
  if (!m) {
    const k = format.match(/^(\d+)(?:\s*[–-]\s*(\d+))?\s*kol/);
    return k ? { workSec: 180, restSec: 60 } : null;
  }
  const workSec = sec(num(m[3], m[4]), m[5]);
  const r = format.match(/pauz[ay]\s*(\d+)(?:\s*[–-]\s*(\d+))?\s*(min|s)\b/) || format.match(/\/\s*(\d+)(?:\s*[–-]\s*(\d+))?\s*(min|s)\b/);
  const restSec = r ? sec(num(r[1], r[2]), r[3]) : workSec >= 120 ? 60 : workSec >= 45 ? 30 : 15;
  if (workSec < 10 || workSec > 600) return null;
  return { workSec, restSec };
}

/** Úvod bloku trvá podle délky pokynů (≈ 0,42 s na slovo + rezerva), 15–75 s. */
// Hanka mluví ~0,5 s na slovo + mezery mezi větami; přehrávač navíc pauzu podrží, dokud pokyn nedomluví.
const introSec = (text: string) => Math.min(75, Math.max(15, Math.round(text.split(/\s+/).length * 0.55) + 4));

/** Bez trenéra drží lapy parťák – v textech lap „trenér“ → „držitel lap“. */
export function holderText(text: string, it: PlanItem, p: PlanParams): string {
  if (p.trener || it.blok.lide.typ !== "trener") return text;
  // konec slova hlídá lookahead (\b v JS nezná diakritiku); „trenérský pás“ zůstane
  const forms: [RegExp, string][] = [
    [/([Tt])renérovi(?!\p{L})/gu, "držiteli lap"], [/([Tt])renérem(?!\p{L})/gu, "držitelem lap"],
    [/([Tt])renéra(?!\p{L})/gu, "držitele lap"], [/([Tt])renér(?!\p{L})/gu, "držitel lap"],
  ];
  let out = text;
  for (const [re, to] of forms) out = out.replace(re, (_m, t: string) => (t === "T" ? to[0].toUpperCase() + to.slice(1) : to));
  return out;
}

/** Popis bloku na obrazovku i do hlasu (bez trenéra s držitelem lap). */
export function blockText(it: PlanItem, p: PlanParams) {
  return { popis: holderText(it.blok.popis, it, p), body: it.blok.body.map((x) => holderText(x, it, p)) };
}

function spokenBlock(it: PlanItem, p: PlanParams, prev?: PlanItem): string {
  const b = it.blok;
  if (b.hlas) {
    const parts = [holderText(b.hlas, it, p)];
    // kdo s kým – jen co není jasné z textu (počty jsou vidět na displeji); u lap jen poprvé
    if (b.lide.typ === "trener" && !p.trener && p.lidi >= 2 && prev?.blok.lide.typ !== "trener") parts.push("Lapy si držíte navzájem.");
    if (it.lichy) parts.push("Při lichém počtu udělejte jednu trojici a po kole se prostřídejte.");
    return parts.join(" ");
  }
  const t = blockText(it, p);
  const parts = [b.nazev.replace(/\s*\([^)]*\)/g, ""), t.popis, ...t.body];
  if (it.lidiText && it.lidiText !== "Sám") parts.push(it.lidiText);
  if (it.lichy) parts.push(it.lichy);
  return parts.join(". ").replace(/\.\./g, ".").replace(/\s+/g, " ");
}

/** Plán → segmenty přehrávače: úvod bloku (pokyny), kola s pauzami, organizační pauzy. */
export function planToSegments(plan: Plan, p: PlanParams): Segment[] {
  const pauses = orgPauses(plan, p);
  const out: Segment[] = [];
  plan.items.forEach((it, i) => {
    const b = it.blok;
    const intro = spokenBlock(it, p, plan.items[i - 1]);
    const iSec = introSec(intro);
    // Pokyn k bloku zazní v pauze před ním: na začátku tréninku, v pauze na pití /
    // přesun, jinak v krátké pauze po předchozím bloku – žádné zvláštní „čekání“.
    const ops = pauses.filter((x) => x.before === i);
    const lead = i === 0 ? "Trénink začíná. První cvičení:" : ops.length ? "Další cvičení:" : "Pauza. Další cvičení:";
    ops.forEach((op, k) => {
      const last = k === ops.length - 1;
      out.push({ kind: "prepare", name: last ? `${op.name} · další: ${b.nazev}` : op.name,
        voiceText: last ? `${op.voice} ${lead} ${intro}` : op.voice,
        duration: last ? Math.max(op.sec, introSec(`${op.voice} ${intro}`) + 5) : op.sec, blockId: last ? b.id : undefined });
    });
    if (!ops.length) {
      out.push({ kind: "prepare", name: i === 0 ? `Příprava · ${b.nazev}` : `Pauza · další: ${b.nazev}`,
        voiceText: `${lead} ${intro}`, duration: iSec + (i === 0 ? 5 : 3), blockId: b.id });
    }
    const t = blockText(it, p);
    const screen = [t.popis, ...t.body].join(" · ");
    // lapy ve dvojici bez trenéra: po každém kole se držitel a boxer vymění
    const swap = it.faze === "lapy" && swapsRoles(p);
    const total = it.min * 60 - (ops.length ? 0 : iSec);
    const r = parseRounds(b.format);
    if (!r) {
      out.push({ kind: "work", name: b.nazev, spokenName: "Jdeme na to", voiceText: b.format, screenText: screen, duration: Math.max(60, total), roles: it.lidiText, blockId: b.id });
      return;
    }
    let n = Math.max(1, Math.round((total + r.restSec) / (r.workSec + r.restSec)));
    let work = r.workSec, rest = r.restSec;
    if (swap) {
      // každý z dvojice stejně kol; mezi koly jen výměna lap
      n = Math.max(2, 2 * Math.round(n / 2));
      rest = 30;
      work = Math.min(r.workSec, Math.max(60, Math.round((total - (n - 1) * rest) / n)));
    } else if (n > 1) rest = Math.min(r.restSec * 2, Math.max(10, Math.round(r.restSec * 0.5), Math.round((total - n * work) / (n - 1))));
    else work = Math.min(Math.round(r.workSec * 1.5), Math.max(Math.round(r.workSec * 0.5), total));
    for (let k = 1; k <= n; k++) {
      out.push({ kind: "work", name: b.nazev, spokenName: k === 1 ? "Start" : swap ? `Výměna rolí. Kolo ${k}` : `Kolo ${k}`, voiceText: "",
        screenText: screen, duration: work, blockId: b.id, roundNum: k, totalRoundsInPhase: n,
        roles: !swap ? it.lidiText : p.lidi % 2
          ? `${it.lidiText} · po kole se posuňte: boxer → drží lapy → (v trojici) pauza`
          : `${it.lidiText} · boxuje ${k % 2 ? "první" : "druhý"} z dvojice, ${k % 2 ? "druhý" : "první"} drží lapy` });
      if (k < n) out.push({ kind: "rest", name: "Pauza", duration: rest, blockId: b.id });
    }
  });
  out.push({ kind: "finish", name: "Konec tréninku", voiceText: "Trénink je u konce. Výborná práce.", duration: 5 });
  for (let i = 0; i < out.length; i++) {
    const nw = out.slice(i + 1).find((s) => s.kind === "work" || s.kind === "prepare");
    out[i].nextName = nw?.name;
  }
  return out;
}
