import { test } from "node:test";
import assert from "node:assert/strict";
import { jouer, rencontre, classement, premierTour } from "../js/match.js";

const src = (...l) => l.join("\n");
const LIGNE = (n) => src(`SET r2 #${n}`, "b:", "ST r0 r1", "INC r1", "DEC r2", "JNZ b", "STP");
const A = { id: "a", name: "Alice", source: LIGNE(50) };
const B = { id: "b", name: "Bob", source: LIGNE(20) };
const C = { id: "c", name: "Chloé", source: src("STP") };

test("un match est déterministe : même enregistrement, même résultat", () => {
  const r1 = jouer({ a: A, b: B, seed: 42 });
  const r2 = jouer({ a: A, b: B, seed: 42 });
  assert.deepEqual(r1, r2);
  assert.equal(r1.winner, 1);
  assert.equal(r1.scoreA, 13 + 50);
  assert.equal(r1.scoreB, 13 + 20);
  // la taille de la mémoire est un paramètre du match
  const petit = jouer({ a: A, b: B, size: 64, seed: 1 });
  assert.equal(petit.scoreA + petit.scoreB <= 64, true);
});

test("une rencontre = deux matchs échangés ; points 3 / 1 / 0, puis les cases", () => {
  const aller = { result: jouer({ a: A, b: B, seed: 1 }) };
  const retour = { result: jouer({ a: B, b: A, seed: 2 }) };
  const bilan = rencontre([aller, retour], "a", "b");
  assert.equal(bilan.a.points, 6);
  assert.equal(bilan.b.points, 0);
  assert.equal(bilan.gagnant, "a");
  const nul = rencontre([{ result: jouer({ a: A, b: A, seed: 1 }) }, { result: jouer({ a: A, b: A, seed: 2 }) }], "x", "y");
  assert.equal(nul.x.points, nul.y.points);
});

test("le classement et le premier tour du tableau final", () => {
  const joueurs = [A, B, C, { id: "d", name: "Dan", source: null }];
  const paires = [["a", "b"], ["a", "c"], ["b", "c"]];
  const rencontres = paires.map(([x, y]) => {
    const jx = joueurs.find((j) => j.id === x), jy = joueurs.find((j) => j.id === y);
    const matchs = [{ result: jouer({ a: jx, b: jy, seed: 3 }) }, { result: jouer({ a: jy, b: jx, seed: 4 }) }];
    return { bilan: rencontre(matchs, x, y) };
  });
  const c = classement(joueurs, rencontres);
  assert.deepEqual(c.map((p) => p.name), ["Alice", "Bob", "Chloé", "Dan"]);
  assert.equal(c[0].points, 12);
  assert.equal(c[3].programme, false);
  assert.deepEqual(premierTour(c), [["a", "b"]]);     // trois programmes : une finale à deux
  const huit = Array.from({ length: 9 }, (_, i) => ({ id: "p" + i, name: "P" + i, programme: true, rencontres: 1, points: 9 - i, cases: 0 }));
  assert.deepEqual(premierTour(huit), [["p0", "p7"], ["p3", "p4"], ["p1", "p6"], ["p2", "p5"]]);
});
