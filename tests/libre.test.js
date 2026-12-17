import { test } from "node:test";
import assert from "node:assert/strict";
import * as vm from "../js/vm.js";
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

test("SYS putc et putn écrivent au curseur ; 10 va à la ligne ; en bas l'écran remonte", () => {
  const a = libre();
  const p = a.poserLibre(assemble(src("SET r1 #message", "boucle:", "LD r0 r1", "CMP r0 #0", "JZ fin", "SYS putc", "INC r1", "JMP boucle",
                                      "fin:", "SET r0 #10", "SYS putc", "SET r0 #-42", "SYS putn", "STP", "message:", 'TXT "Bonjour"')));
  a.run(500);
  assert.equal(p.state, "stopped"); assert.equal(p.crashes, 0);
  assert.equal(ligne(a, 0), "Bonjour"); assert.equal(ligne(a, 1), "-42");
  assert.equal(a.curseur, LIBRE.TEXTE_COLS + 3);
  // 30 lignes : les cinq premières sont parties
  const b = libre();
  b.poserLibre(assemble(src("SET r2 #30", "l:", "SET r0 r2", "SYS putn", "SET r0 #10", "SYS putc", "DEC r2", "JNZ l", "STP")));
  b.run(2000);
  assert.equal(ligne(b, 0), "24"); assert.equal(ligne(b, 23), "1"); assert.equal(ligne(b, 24), "");   // la dernière ligne a défilé
});

test("SYS getc attend une touche, SYS getn un nombre puis Entrée, SYS vsync la prochaine image", () => {
  const a = libre();
  const p = a.poserLibre(assemble(src("SYS getc", "SET r1 r3", "SYS getn", "SET r2 r3", "SYS vsync", "STP")));
  a.run(10);
  assert.equal(p.state, "blocked"); assert.equal(p.block.attente, "touche");
  a.touche(65); a.run(10);
  assert.equal(p.regs[1], 65); assert.equal(a.cells[LIBRE.CLAVIER], 0);
  assert.equal(p.block.attente, "nombre");
  for (const ch of "12") a.touche(ch.charCodeAt(0));
  a.touche(8); a.touche(51); a.touche(10);                                // 1, 2, efface, 3, Entrée : 13
  a.run(10);
  assert.equal(p.regs[2], 13); assert.equal(ligne(a, 0), "13");
  assert.equal(p.block.attente, "vsync");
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
  const q = m.spawn(1, assemble("SYS putc\nSTP"), 0);
  m.run(); assert.ok(q.crashes >= 1);
});

test("BIN pose une ligne de bits ; SYS sprite peint les bits à 1 avec r0 à partir de la tuile r3, une ligne par case", () => {
  const a = libre();
  const p = a.poserLibre(assemble(src("SET r0 #10", "SET r1 #oiseau", "SET r2 #3", "SET r3 #TUILES", "ADD r3 #65", "SYS sprite", "SET r0 #0", "SYS sprite", "SET r0 #7", "ADD r3 #4", "SYS sprite", "STP",
                                      "oiseau:", "BIN 10000001", "BIN 01000010", "BIN 00111100")));
  assert.deepEqual(p.program[12].data, [129]);
  a.run(6);                                                       // jusqu'au premier SYS sprite (bloqué 4 cycles)
  assert.equal(p.state, "blocked"); assert.equal(p.block.label, "sprite");
  const tuile = (x, y) => a.cells[LIBRE.TUILES + y * 32 + x] || 0;
  assert.equal(tuile(1, 2), 10); assert.equal(tuile(8, 2), 10); assert.equal(tuile(2, 3), 10); assert.equal(tuile(3, 4), 10); assert.equal(tuile(2, 2), 0);
  a.run(100);
  assert.equal(p.state, "stopped");
  assert.equal(tuile(1, 2), 0);                                   // effacé avec la couleur 0
  assert.equal(tuile(5, 2), 7); assert.equal(tuile(12, 2), 7);     // redessiné 4 tuiles plus loin, en blanc
  assert.throws(() => assemble("BIN 0102"), (e) => /0 et 1/.test(e.message));
});

test("une disquette : SYS load la recopie à r1 ; SYS pipe relie putc de X à getc de Y, −1 à la fin", () => {
  const { imageProgramme } = vm;
  // X : écrit « abc » puis s'arrête ; Y : lit jusqu'à −1 et écrit chaque lettre en majuscule
  const X = imageProgramme(assemble(src("SET r1 #m", "b:", "LD r0 r1", "CMP r0 #0", "JZ f", "SYS putc", "INC r1", "JMP b", "f:", "STP", "m:", 'TXT "abc"')));
  const Y = imageProgramme(assemble(src("b:", "SYS getc", "CMP r3 #0", "JLT f", "SET r0 r3", "SUB r0 #32", "SYS putc", "JMP b", "f:", "STP")));
  const sans = libre();
  const p0 = sans.poserLibre(assemble("SYS load\nSTP")); sans.run(5);
  assert.equal(p0.regs[3], -1);                                        // pas de disquette
  // un OS qui charge X en 3000, Y en 4000, puis les relie par un tuyau
  const b = libre();
  const os = b.poserLibre(assemble(src("SET r1 #3000", "SYS load", "SET r1 #4000", "SYS load", "SET r1 #3000", "SET r2 #4000", "SYS pipe", "STP")));
  b.inserer({ nom: "X", mots: X }); b.run(13);                        // SET r1 (3 cycles) + le blocage du load (1 + 11), avant le deuxième load
  assert.equal(os.regs[3], X.length); assert.equal(b.cells[3000].op, "SET");
  b.retirer(); b.inserer({ nom: "Y", mots: Y }); b.run(60);
  assert.equal(os.state, "stopped");
  assert.equal(b.procs.length, 3);
  b.run(2000);
  assert.deepEqual(b.procs.slice(1).map((p) => p.state), ["stopped", "stopped"]);
  assert.equal(ligne(b, 0), "ABC");           // X n'a rien écrit à l'écran : tout est parti dans le tuyau
});
