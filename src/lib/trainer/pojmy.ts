// Vysvětlivky boxerských pojmů z bloků (hlavně anglicismy a číslování úderů).
// U bloku se ukáže jen to, co se v jeho textu opravdu vyskytuje.

export interface Pojem { t: string; d: string; re: RegExp }

export const CISLA_UDERU =
  "Čísla úderů: 1 = přední direkt (jab), 2 = zadní direkt, 3 = přední hák, 4 = zadní hák, 5 = přední zvedák, 6 = zadní zvedák. " +
  "Písmeno b za číslem = úder na tělo (3b = přední hák na tělo). Pro praváka je přední ruka levá.";

export const POJMY: Pojem[] = [
  { t: "Jab", d: "přední direkt – rychlý přímý úder přední rukou, nastavuje vzdálenost", re: /\bjab/i },
  { t: "Direkt", d: "přímý úder nataženou rukou; zadní direkt jde z rotace kyčlí", re: /direkt/i },
  { t: "Hák", d: "úder ze strany v oblouku, loket zhruba ve výšce pěsti", re: /\bhák|háky|háku/i },
  { t: "Zvedák", d: "úder zespodu nahoru (na bradu nebo na tělo)", re: /zvedák/i },
  { t: "Feint (fint)", d: "klamný pohyb – naznačíš úder ramenem, rukou nebo krokem, soupeř zareaguje a ty udeříš jinam", re: /feint|fint/i },
  { t: "Slip", d: "malý úhyb hlavou do strany těsně kolem přímého úderu, kolena lehce pokrčená", re: /slip/i },
  { t: "Roll", d: "podšlápnutí pod hákem – pokrčíš kolena a hlavou opíšeš písmeno U pod úderem", re: /\broll/i },
  { t: "Shoulder roll", d: "krytí ramenem – brada schovaná za předním ramenem, úder sklouzne po rameni (styl Mayweathera)", re: /shoulder roll/i },
  { t: "Parry", d: "odražení přímého úderu dlaní kousek stranou, hned vracíš úder", re: /parry/i },
  { t: "Pull (pull counter)", d: "lehké stažení trupu dozadu z dosahu úderu a okamžitá kontra zadní rukou", re: /\bpull/i },
  { t: "Kontra", d: "úder hned po soupeřově úderu nebo během něj, když se otevře", re: /kontr/i },
  { t: "Kryt", d: "rukavice u obličeje, lokty u těla; úder chytíš do rukavice nebo na předloktí", re: /\bkryt/i },
  { t: "Pivot", d: "otočení na špičce přední nohy (zadní noha jde do strany), dostaneš se do úhlu", re: /pivot/i },
  { t: "Úhel", d: "postavení mírně stranou soupeře – ty dosáhneš, on hůř", re: /úhl|úhel/i },
  { t: "Odchod z linie", d: "po kombinaci nezůstat přímo před soupeřem – krok nebo pivot stranou", re: /z linie|odchod/i },
  { t: "Punch-out", d: "nonstop rovné údery co nejrychleji po celou dobu úseku", re: /punch-out/i },
  { t: "Burnout", d: "závěr kola nonstop do únavy, ale s udrženou technikou", re: /burnout/i },
  { t: "Burst", d: "krátký výbuch maximální rychlosti uprostřed technického kola", re: /burst/i },
  { t: "Drill", d: "nácvik jednoho pohybu nebo kombinace stále dokola", re: /drill/i },
  { t: "EMOM", d: "každou minutu na začátku daný počet opakování, zbytek minuty pauza", re: /emom/i },
  { t: "Duck", d: "podřep pod úderem (hlava dolů, záda rovná)", re: /\bduck/i },
  { t: "Stick and move", d: "zasáhni direktem a hned se pohni pryč", re: /stick and/i },
  { t: "Mitt work", d: "práce na lapách (lapy = trenérské lapy na ruce držitele)", re: /mitt/i },
  { t: "Mexický hák", d: "zdvojený přední hák – nejdřív na tělo, hned na hlavu", re: /mexick/i },
  { t: "Kronk", d: "slavná tělocvična v Detroitu (Emanuel Steward), styl s dlouhým průrazným jabem", re: /kronk/i },
  { t: "Boj zblízka", d: "vzdálenost, kde se hodí jen krátké háky a zvedáky", re: /zblízka/i },
  { t: "Vzdálenost", d: "zvenku = na délku direktu, střední = háky a direkty, zblízka = krátké údery", re: /vzdálenost/i },
];

/** Pojmy, které se v textu vyskytují; číslování úderů, když text obsahuje kombinace čísly. */
export function pojmyIn(text: string): { cisla: boolean; pojmy: Pojem[] } {
  return {
    cisla: /\b[1-6]b?\s*[-–]\s*[1-6]/.test(text),
    pojmy: POJMY.filter((p) => p.re.test(text)),
  };
}
