"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { Trainer } from "./trainer";
import {
  BLOCK_DATA, HOME_EQUIPMENT, LP_PARTS, blockText, generatePlan, orgPauses, planToSegments, reroll,
  type Level, type Plan, type PlanItem, type PlanParams,
} from "@/lib/trainer/blocks";
import { CISLA_UDERU, pojmyIn } from "@/lib/trainer/pojmy";
import { completeBlockTraining, logBlockTrainingStart } from "@/lib/actions/trainings";

const card = "rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6";
const label = "text-xs font-medium uppercase tracking-wide text-zinc-500";
const chip = (on: boolean) =>
  `rounded-lg border px-3 py-1.5 text-sm transition ${on ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"}`;

const ALL_EQ = BLOCK_DATA.vybaveni.map((v) => v.id);
// pomůcky, které v oddíle běžně jsou – ostatní pod „Další pomůcky“
const COMMON_EQ = ["svihadlo", "cinky", "pytel", "lapy", "zebrik", "chranic"];
const LEVELS: [Level, string][] = [["zac", "Začátečník"], ["mirne", "Mírně pokročilý"], ["pokr", "Pokročilý"]];
const STORE = "mycoach-bloky-params-v2";

const DEFAULTS: PlanParams = {
  delka: 25, lidi: 2, trener: false, uroven: "mirne", vybaveni: COMMON_EQ,
  rezim: "lapypytel", co: ["lapy", "pytel"], sablona: "technika", vlastni: ["rozcvicka", "lapy", "pytel", "zklidneni"], sampioni: false,
};

const fazeName = (id: string) => BLOCK_DATA.faze.find((f) => f.id === id)?.nazev ?? id;
const mm = (min: number) => `${Math.floor(min / 60) ? Math.floor(min / 60) + " h " : ""}${min % 60} min`;

function BlockDetail({ it, p }: { it: PlanItem; p: PlanParams }) {
  const t = blockText(it, p);
  const all = [it.blok.nazev, t.popis, ...t.body, ...it.blok.varianty].join(" ");
  const pj = pojmyIn(all);
  return (
    <div className="mt-2 text-sm text-zinc-700">
      <ul className="list-disc pl-5">{t.body.map((b) => <li key={b}>{b}</li>)}</ul>
      {it.blok.varianty.length ? <p className="mt-1 text-zinc-500">Varianty: {it.blok.varianty.join(" · ")}</p> : null}
      {it.lichy ? <p className="mt-1 text-amber-700">{it.lichy}</p> : null}
      {pj.cisla || pj.pojmy.length ? (
        <div className="mt-2 rounded-lg bg-zinc-50 px-3 py-2 text-[13px] text-zinc-600">
          <b className="text-zinc-800">Pojmy</b>
          {pj.cisla ? <p className="mt-1">{CISLA_UDERU}</p> : null}
          {pj.pojmy.map((x) => <p key={x.t} className="mt-1"><b>{x.t}</b> – {x.d}</p>)}
        </div>
      ) : null}
      {it.blok.zdroj?.url ? <a className="mt-1 inline-block text-xs text-zinc-500 underline" href={it.blok.zdroj.url} target="_blank" rel="noopener noreferrer">Zdroj: {it.blok.zdroj.nazev}</a> : null}
    </div>
  );
}

export function BlockPlanner({ userName, cues, recentRuns }: { userName: string; cues?: Record<string, string[]>; recentRuns: string[][] }) {
  const [p, setP] = useState<PlanParams>(DEFAULTS);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [ver, force] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [moreEq, setMoreEq] = useState(false);
  const logId = useRef<Promise<string> | null>(null);

  // poslední nastavení si pamatuj v prohlížeči
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || "null");
      // jednorázově po načtení (localStorage na serveru není, proto ne v useState)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (s && typeof s === "object") setP({ ...DEFAULTS, ...s });
    } catch { /* nevadí */ }
  }, []);
  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* nevadí */ } }, [p]);

  const set = <K extends keyof PlanParams>(k: K, v: PlanParams[K]) => { setP((x) => ({ ...x, [k]: v })); setPlan(null); };
  const toggle = (k: "vybaveni" | "vlastni" | "co", id: string) =>
    set(k, p[k].includes(id) ? p[k].filter((x) => x !== id) : [...p[k], id]);

  const build = () => setPlan(generatePlan(p, Date.now() % 2147483647, recentRuns));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pauses = useMemo(() => (plan ? orgPauses(plan, p) : []), [plan, p, ver]);
  const segments = useMemo(() => (plan && playing ? planToSegments(plan, p) : []), [plan, p, playing]);
  const orgMin = Math.round(pauses.reduce((a, x) => a + x.sec, 0) / 60);
  const recent = useMemo(() => new Set(recentRuns.slice(0, 3).flat()), [recentRuns]);
  const tpl = BLOCK_DATA.sablony.find((s) => s.id === p.sablona);
  const lp = p.rezim === "lapypytel";
  const title = lp ? "Lapy a pytel" : p.rezim === "sablona" && tpl ? tpl.nazev : "Trénink z bloků";
  const canBuild = lp ? p.co.length > 0 : p.rezim !== "vlastni" || p.vlastni.length > 0;

  if (playing && plan) {
    return (
      <Trainer
        userName={userName}
        cues={cues}
        preset={{ title, sportSlug: "box", segments }}
        onBack={() => setPlaying(false)}
        onStart={() => {
          logId.current = logBlockTrainingStart({
            title,
            durationMin: plan.total + orgMin,
            blockIds: plan.items.map((i) => i.blok.id),
            params: { ...p, vybaveni: p.vybaveni.length === ALL_EQ.length ? "vse" : p.vybaveni },
          }).catch(() => "");
        }}
        onComplete={(t) => {
          void logId.current?.then((id) => { if (id) void completeBlockTraining(id, t.durationMin, t.rounds); }).catch(() => {});
        }}
        presetIntro={<>Ahoj <b>{userName}</b>. Před každým blokem hlas přečte, co se dělá, a kombinace uvidíš během kola na obrazovce. {lp ? "U lap ve dvojici se po každém kole hlásí výměna rolí." : "Kola, pauzy i přípravu (bandáže, pití, přesun) odpočítá sám."}</>}
      />
    );
  }

  return (
    <main className="min-h-dvh overflow-x-hidden bg-gradient-to-b from-zinc-50 to-zinc-100/40">
      <header className="sticky top-0 z-20 border-b border-zinc-200/80 bg-white/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/dashboard" className="transition hover:opacity-80"><Brand /></Link>
          <Link href="/dashboard" className="text-sm text-zinc-500 transition hover:text-zinc-900">← Přehled</Link>
        </div>
      </header>
      <section className="mx-auto max-w-4xl space-y-5 px-3 py-4 sm:px-6 sm:py-8">
        <div className={card}>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Boxerský trénink</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={chip(lp)} onClick={() => set("rezim", "lapypytel")}>Lapy a pytel</button>
            <button className={chip(!lp)} onClick={() => set("rezim", "sablona")}>Celý trénink</button>
          </div>
          <p className="mt-2 text-sm text-zinc-500">
            {lp
              ? "Jen hlavní část: kombinace na lapách, když si je navzájem držíte, a práce na pytli – od jednoduchého ke složitějšímu. Švihadlo, stínový box a sparing si uděláte jako obvykle."
              : "Celý trénink od rozcvičky po zklidnění, včetně připomínek na bandáže, pití a přesun."}
          </p>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <div className="flex justify-between"><span className={label}>{lp ? "Délka hlavní části" : "Délka"}</span><b className="text-sm">{p.delka} min</b></div>
              <input className="mt-2 w-full accent-zinc-900" type="range" min={lp ? 10 : 15} max={lp ? 60 : 120} step={5} value={p.delka} onChange={(e) => set("delka", Number(e.target.value))} />
            </div>
            <div>
              <div className="flex justify-between"><span className={label}>Počet lidí</span><b className="text-sm">{p.lidi}</b></div>
              <input className="mt-2 w-full accent-zinc-900" type="range" min={1} max={12} step={1} value={p.lidi} onChange={(e) => set("lidi", Number(e.target.value))} />
              {p.lidi === 1 && lp ? <p className="mt-1 text-xs text-zinc-500">Sám: jen pytel (lapy potřebují parťáka).</p> : null}
            </div>
          </div>

          {lp ? (
            <div className="mt-5">
              <span className={label}>Co chcete dělat</span>
              <div className="mt-2 flex flex-wrap gap-2">
                {LP_PARTS.map(([id, t]) => <button key={id} className={chip(p.co.includes(id))} onClick={() => toggle("co", id)}>{t}</button>)}
              </div>
            </div>
          ) : (
            <>
              <div className="mt-5">
                <span className={label}>Typ tréninku</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {BLOCK_DATA.sablony.map((s) => (
                    <button key={s.id} title={s.popis} className={chip(p.rezim === "sablona" && p.sablona === s.id)}
                      onClick={() => { setP((x) => ({ ...x, rezim: "sablona", sablona: s.id, ...(s.id === "doma" ? { vybaveni: HOME_EQUIPMENT } : {}) })); setPlan(null); }}>
                      {s.nazev}
                    </button>
                  ))}
                  <button className={chip(p.rezim === "vlastni")} onClick={() => set("rezim", "vlastni")}>Vybrat části sám</button>
                </div>
                {p.rezim === "sablona" && tpl ? <p className="mt-2 text-sm text-zinc-500">{tpl.popis}</p> : null}
                {p.rezim === "vlastni" ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {BLOCK_DATA.faze.map((f) => <button key={f.id} className={chip(p.vlastni.includes(f.id))} onClick={() => toggle("vlastni", f.id)}>{f.nazev}</button>)}
                  </div>
                ) : null}
              </div>
              <div className="mt-5">
                <span className={label}>Pomůcky, které máte</span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {BLOCK_DATA.vybaveni.filter((v) => COMMON_EQ.includes(v.id) || moreEq).map((v) => (
                    <button key={v.id} className={`${chip(p.vybaveni.includes(v.id))} !px-2 !py-1 !text-xs`} onClick={() => toggle("vybaveni", v.id)}>{v.nazev}</button>
                  ))}
                  <button className="px-2 py-1 text-xs text-zinc-500 underline" onClick={() => setMoreEq(!moreEq)}>{moreEq ? "Méně" : "Další pomůcky…"}</button>
                </div>
              </div>
            </>
          )}

          <details className="mt-5 text-sm text-zinc-700">
            <summary className="cursor-pointer text-zinc-500">Další nastavení</summary>
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap gap-2">
                {LEVELS.map(([k, t]) => <button key={k} className={chip(p.uroven === k)} onClick={() => set("uroven", k)}>{t}</button>)}
              </div>
              <label className="flex items-center gap-2"><input type="checkbox" checked={p.trener} onChange={(e) => set("trener", e.target.checked)} /> Lapy drží trenér</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={p.sampioni} onChange={(e) => set("sampioni", e.target.checked)} /> Přednost blokům podle šampionů</label>
              <Link href="/trening/kola" className="block text-zinc-500 underline">Rychlá kola (původní generátor)</Link>
            </div>
          </details>

          <button className="mt-6 w-full rounded-xl bg-zinc-900 px-5 py-3 text-base font-medium text-white transition hover:bg-zinc-800 disabled:opacity-40"
            disabled={!canBuild} onClick={build}>
            {plan ? "Sestavit jiný" : "Sestavit trénink"}
          </button>
        </div>

        {plan ? (
          <div className={card}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-zinc-900">Plán</h2>
              <span className="text-sm text-zinc-500">{mm(plan.total)}{orgMin ? ` + pauzy a přesuny ${orgMin} min` : ""}</span>
            </div>
            <p className="mt-2 text-[13px] text-zinc-500">{CISLA_UDERU} Klikni na blok pro podrobnosti a vysvětlení pojmů.</p>
            {plan.notes.map((n) => <p key={n} className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{n}</p>)}
            <ol className="mt-4 space-y-2">
              {plan.items.map((it, i) => (
                <li key={it.blok.id + i}>
                  {pauses.filter((x) => x.before === i).map((x) => (
                    <div key={x.name} className="mb-2 rounded-lg border border-dashed border-zinc-300 px-3 py-1.5 text-sm text-zinc-500">⏸ {x.name} · {Math.round((x.sec / 60) * 10) / 10} min</div>
                  ))}
                  <div className="rounded-xl border border-zinc-200 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <button className="text-left" onClick={() => setOpen(open === it.blok.id ? null : it.blok.id)}>
                        <span className="text-xs uppercase tracking-wide text-zinc-500">{fazeName(it.faze)} · {it.min} min</span>
                        <b className="block text-zinc-900">{it.blok.nazev}</b>
                        <span className="text-sm text-zinc-500">{blockText(it, p).popis}</span>
                        <span className="block text-xs text-zinc-400">{it.blok.format} · {it.lidiText}{recent.has(it.blok.id) ? " · nedávno" : ""}</span>
                      </button>
                      <button className="shrink-0 rounded-lg border border-zinc-300 px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-100"
                        onClick={() => { reroll(plan, i, p, Date.now() % 2147483647); force((x) => x + 1); }}>
                        Jiný blok
                      </button>
                    </div>
                    {open === it.blok.id ? <BlockDetail it={it} p={p} /> : null}
                  </div>
                </li>
              ))}
            </ol>
            <button className="mt-5 w-full rounded-xl bg-red-600 px-5 py-3 text-base font-medium text-white transition hover:bg-red-500"
              disabled={!plan.items.length} onClick={() => setPlaying(true)}>
              ▶ Pokračovat k tréninku
            </button>
          </div>
        ) : null}
      </section>
    </main>
  );
}
