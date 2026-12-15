import { test } from "node:test";
import assert from "node:assert/strict";
import { Arena, assemble, AssembleError, LIBRE, tailleCode, tailleMax } from "../js/vm.js";

const src = (...lines) => lines.join("\n");
const libre = () => new Arena({ libre: true, memorySize: LIBRE.TAILLE, columns: LIBRE.COLONNES, cycles: Infinity });
const ecran = (a) => { let s = ""; for (let i = 0; i < LIBRE.TEXTE_COLS * LIBRE.TEXTE_LIGNES; i++) { const v = a.cells[LIBRE.TEXTE + i]; s += v ? String.fromCharCode(v) : " "; } return s; };
const ligne = (a, n) => ecran(a).slice(n * LIBRE.TEXTE_COLS, (n + 1) * LIBRE.TEXTE_COLS).trimEnd();

test("TXT et NUM posent des nombres ; une étiquette donne leur adresse ; les noms TEXTE, TUILES… valent leur case", () => {
  const p = assemble(src("SET r1 #message", "SET r2 #TEXTE", "STP", "message:", 'TXT "Hi!"', "NUM 3 -1 4"));
  assert.equal(tailleCode(p), 3 + 3 + 1 + 4 + 3);
  assert.deepEqual(p[3].data, [72, 105, 33, 0]);
  assert.deepEqual(p[0].args[1], { type: "#", value: 7, etiquette: true });   // message est en case 7, comptée depuis le code
  assert.deepEqual(p[1].args[1], { type: "#", value: LIBRE.TEXTE });
  assert.throws(() => assemble("TXT Bonjour"), (e) => e instanceof AssembleError && /guillemets/.test(e.message));
  assert.throws(() => assemble("NUM a"), (e) => /nombres/.test(e.message));
  assert.equal(tailleMax(LIBRE.TAILLE), 2048);
});

test("mode libre : le code est posé en PROG, les adresses se comptent depuis 0, r1 est la première case libre", () => {
  const a = libre();
  const p = a.poserLibre(assemble(src("SET @5 r0", "ST r0 r1", "STP", 'TXT "ok"')));
  assert.equal(p.base, LIBRE.PROG); assert.equal(p.pc, LIBRE.PROG); assert.equal(p.start, 0);
  assert.equal(p.regs[1], LIBRE.PROG + 7 + 3); assert.equal(p.regs[2], 0);
  assert.equal(a.cells[LIBRE.PROG + 7], 111);                            // le k de "ok"
  a.step(); a.step(); a.step();
  assert.equal(a.cells[5], 1);                                          // @5 : la case 5, pas 2053
  assert.equal(a.cells[LIBRE.PROG + 10], 1);                            // ST r0 r1 : la première case libre
  assert.equal(p.state, "stopped");
});

test("SYS ecrisc et ecrisn écrivent au curseur ; 10 va à la ligne ; en bas l'écran remonte", () => {
  const a = libre();
  const p = a.poserLibre(assemble(src("SET r1 #message", "boucle:", "LD r0 r1", "CMP r0 #0", "JZ fin", "SYS ecrisc", "INC r1", "JMP boucle",
                                      "fin:", "SET r0 #10", "SYS ecrisc", "SET r0 #-42", "SYS ecrisn", "STP", "message:", 'TXT "Bonjour"')));
  a.run(500);
  assert.equal(p.state, "stopped"); assert.equal(p.crashes, 0);
  assert.equal(ligne(a, 0), "Bonjour"); assert.equal(ligne(a, 1), "-42");
  assert.equal(a.curseur, LIBRE.TEXTE_COLS + 3);
  // 30 lignes : les cinq premières sont parties
  const b = libre();
  b.poserLibre(assemble(src("SET r2 #30", "l:", "SET r0 r2", "SYS ecrisn", "SET r0 #10", "SYS ecrisc", "DEC r2", "JNZ l", "STP")));
  b.run(2000);
  assert.equal(ligne(b, 0), "24"); assert.equal(ligne(b, 23), "1"); assert.equal(ligne(b, 24), "");   // la dernière ligne a défilé
});

test("SYS lisc attend une touche, SYS lisn un nombre puis Entrée, SYS image la prochaine image", () => {
  const a = libre();
  const p = a.poserLibre(assemble(src("SYS lisc", "SET r1 r3", "SYS lisn", "SET r2 r3", "SYS image", "STP")));
  a.run(10);
  assert.equal(p.state, "blocked"); assert.equal(p.block.attente, "touche");
  a.touche(65); a.run(10);
  assert.equal(p.regs[1], 65); assert.equal(a.cells[LIBRE.CLAVIER], 0);
  assert.equal(p.block.attente, "nombre");
  for (const ch of "12") a.touche(ch.charCodeAt(0));
  a.touche(8); a.touche(51); a.touche(10);                                // 1, 2, efface, 3, Entrée : 13
  a.run(10);
  assert.equal(p.regs[2], 13); assert.equal(ligne(a, 0), "13");
  assert.equal(p.block.attente, "image");
  a.run(10); assert.equal(p.state, "blocked");
  a.image(); a.run(10);
  assert.equal(p.state, "stopped");
});

test("les touches tenues sont des bits dans TOUCHES ; un appel d'écran dans un match plante", () => {
  const a = libre();
  a.tenues(1 | 16);
  const p = a.poserLibre(assemble(src("SET r1 #TOUCHES", "LD r2 r1", "STP")));
  a.run(5);
  assert.equal(p.regs[2], 17);
  const m = new Arena({ cycles: 10 });
  const q = m.spawn(1, assemble("SYS ecrisc\nSTP"), 0);
  m.run(); assert.ok(q.crashes >= 1);
});
