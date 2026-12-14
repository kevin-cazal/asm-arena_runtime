// Un match et un tournoi, sans écran : utilisé par le serveur du tournoi (Node) et par
// le rejeu dans le navigateur. Tout est déterministe : un match se résume à son
// enregistrement (les deux programmes, la taille, les cycles, la graine).
import { Arena, assemble } from "./vm.js";

// Joue un match : `a` a la couleur 1, `b` la couleur 2 ; les départs suivent `departs`
// ("fixe" : 0 et le milieu ; "hasard" : tirés avec la graine).
// Le résultat porte aussi la courbe des cases (tous les 200 cycles), le cycle du dernier
// changement de tête (`decisif`, −1 s'il n'y en a pas eu) et la mémoire finale (`owners`).
export function jouer({ a, b, size = 128, cycles = 2000, seed = 1, murs = [], zone = null, departs = "fixe" }, surCycle = null) {
  const arena = new Arena({ memorySize: size, cycles, seed, murs, zone, departs });
  arena.poser(1, assemble(a.source), a.name);
  arena.poser(2, assemble(b.source), b.name);
  const suivi = new Suivi(arena);
  while (!arena.finished) {
    arena.step();
    suivi.cycle();
    if (surCycle) surCycle(arena);
  }
  return { ...resultat(arena), ...suivi.bilan() };
}

// Ce qui se passe pendant un match : qui mène, et quand ça bascule.
export class Suivi {
  constructor(arena, pas = 200) {
    this.arena = arena; this.pas = pas;
    this.tete = 0; this.decisif = -1; this.bascules = [];
    this.courbe = [[0, arena.score(1), arena.score(2)]];
  }
  cycle() {
    const a = this.arena, s1 = a.score(1), s2 = a.score(2);
    const tete = s1 === s2 ? 0 : s1 > s2 ? 1 : 2;
    if (tete !== this.tete && tete !== 0) { this.tete = tete; this.decisif = a.cycle; this.bascules.push([a.cycle, tete]); }
    else if (tete === 0 && this.tete !== 0) { this.tete = 0; }
    if (a.cycle % this.pas === 0 || a.finished) this.courbe.push([a.cycle, s1, s2]);
  }
  bilan() {
    return { decisif: this.decisif, bascules: this.bascules, courbe: this.courbe, owners: Array.from(this.arena.owner).join(""), starts: this.arena.starts.slice() };
  }
}

export function resultat(arena) {
  const etat = (c) => arena.team(c).map((p) => p.state).join("+");
  const sys = (c) => arena.events.filter((e) => e.kind === "syscall" && e.color === c).length;
  return {
    scoreA: arena.finalScore(1), scoreB: arena.finalScore(2),
    casesA: arena.score(1), casesB: arena.score(2),
    winner: arena.winner(), etatA: etat(1), etatB: etat(2),
    crashesA: arena.team(1).reduce((n, p) => n + p.crashes, 0),
    crashesB: arena.team(2).reduce((n, p) => n + p.crashes, 0),
    syscallsA: sys(1), syscallsB: sys(2),
  };
}

// Un petit visage de 8 × 8 tiré d'un texte (le code source d'un programme) : symétrique,
// le même texte donne le même visage. Renvoie 32 bits (4 colonnes × 8 lignes, miroir).
export function empreinte(texte) {
  let h = 2166136261;
  for (let i = 0; i < texte.length; i++) { h ^= texte.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let h2 = h ^ 0x9e3779b9;
  h2 = Math.imul(h2 ^ (h2 >>> 15), 2246822507) >>> 0; h2 = Math.imul(h2 ^ (h2 >>> 13), 3266489909) >>> 0;
  return ((h >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
}

// Une rencontre = deux matchs, positions échangées. Points : 3 par match gagné, 1 par
// match nul. `matchs` : [aller (x chez lui), retour (y chez lui)].
export function rencontre(matchs, x, y) {
  const [aller, retour] = matchs;
  const pts = (res, moi) => (res.winner === 0 ? 1 : res.winner === moi ? 3 : 0);
  const px = pts(aller.result, 1) + pts(retour.result, 2);
  const py = pts(aller.result, 2) + pts(retour.result, 1);
  const cx = aller.result.scoreA + retour.result.scoreB;
  const cy = aller.result.scoreB + retour.result.scoreA;
  return { [x]: { points: px, cases: cx }, [y]: { points: py, cases: cy }, gagnant: px === py ? (cx === cy ? null : cx > cy ? x : y) : px > py ? x : y };
}

// Le classement de la poule : points, puis cases, puis nom.
export function classement(joueurs, rencontres) {
  const t = {};
  for (const j of joueurs) t[j.id] = { id: j.id, name: j.name, points: 0, cases: 0, rencontres: 0, gagnees: 0, programme: !!j.source };
  for (const r of rencontres) {
    for (const id of Object.keys(r.bilan)) {
      if (id === "gagnant" || !t[id]) continue;
      t[id].points += r.bilan[id].points;
      t[id].cases += r.bilan[id].cases;
      t[id].rencontres += 1;
      if (r.bilan.gagnant === id) t[id].gagnees += 1;
    }
  }
  return Object.values(t).sort((p, q) => q.points - p.points || q.cases - p.cases || p.name.localeCompare(q.name, "fr"));
}

// Le tableau final : les N premiers (8, 4 ou 2 selon le nombre de programmes), têtes de
// série croisées (1 contre N, 2 contre N−1…). Renvoie les paires du premier tour.
export function premierTour(classe) {
  const n = classe.filter((p) => p.programme && p.rencontres > 0).length;
  const taille = n >= 8 ? 8 : n >= 4 ? 4 : n >= 2 ? 2 : 0;
  const tetes = classe.filter((p) => p.programme && p.rencontres > 0).slice(0, taille).map((p) => p.id);
  if (taille === 8) return [[tetes[0], tetes[7]], [tetes[3], tetes[4]], [tetes[1], tetes[6]], [tetes[2], tetes[5]]];
  if (taille === 4) return [[tetes[0], tetes[3]], [tetes[1], tetes[2]]];
  if (taille === 2) return [[tetes[0], tetes[1]]];
  return [];
}
