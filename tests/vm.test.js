import { test } from "node:test";
import assert from "node:assert/strict";
import { Arena, assemble, AssembleError, format, texteMot, tailleCode, tailleMax, departs, rng, CODE_OP } from "../js/vm.js";
import { BOTS } from "../js/bots.js";

const src = (...lines) => lines.join("\n");

test("assemble : syntaxe, étiquettes en cases, erreurs en français avec le numéro de ligne", () => {
  const p = assemble(src("; commentaire", "debut:", "SET r1 #2", "ST r0 r1", "INC r1", "JMP debut"));
  assert.equal(p.length, 4);
  assert.deepEqual(p.map((i) => i.cell), [0, 3, 6, 8]);        // une case par mot
  assert.equal(tailleCode(p), 10);
  assert.deepEqual(p[3].args[0], { type: "j", value: -8 });     // debut est 8 cases avant le JMP
  assert.equal(format(p[0]), "SET r1 #2");
  assert.equal(format(p[3]), "JMP -8");
  assert.throws(() => assemble("SET r1"), (e) => e instanceof AssembleError && e.line === 1 && /2 opérandes/.test(e.message));
  assert.throws(() => assemble("\nPAINT r0"), (e) => e.line === 2 && /n'est pas une instruction/.test(e.message));
  assert.throws(() => assemble("SET #3 r0"), (e) => /un registre ou une adresse/.test(e.message));
  assert.throws(() => assemble("JMP la"), (e) => /étiquette/.test(e.message));
  assert.throws(() => assemble("INC r7"), (e) => /n'existe pas/.test(e.message));
  assert.throws(() => assemble("ISZ r2"), (e) => /n'existe plus/.test(e.message));
});

test("le code occupe une case par mot ; SET @4 r0 peint la case qui suit un code de 4 cases", () => {
  const a = new Arena({ cycles: 10 });
  const p = a.spawn(1, assemble(src("SET @4 r0", "STP")), 0);
  assert.deepEqual([0, 1, 2, 3].map((i) => texteMot(a.cells[i])), ["SET", "@4", "r0", "STP"]);
  assert.equal(p.regs[1], 4);
  a.step(); a.step();
  assert.equal(a.cells[4], 1);
  assert.equal(a.owner[4], 1);
  assert.equal(a.score(1), 5);
  assert.equal(p.state, "stopped");
});

test("les adresses se comptent depuis le départ du programme ; pc avance d'une instruction entière", () => {
  const a = new Arena({ cycles: 10 });
  const p = a.spawn(1, assemble(src("SET @8 #7", "SET @9 r0", "STP")), 40);
  a.step();
  assert.equal(p.pc, 43);
  a.run(2);
  assert.equal(a.cells[48], 7);
  assert.equal(a.cells[49], 1);
  assert.equal(a.owner[48], 1);
});

test("la boucle avec un pointeur peint une ligne depuis la première case libre", () => {
  const a = new Arena({ cycles: 100 });
  const p = a.spawn(1, assemble(src("boucle:", "ST r0 r1", "INC r1", "JMP boucle")), 0);
  assert.equal(p.regs[1], 7);
  a.run(30);                                   // dix tours de trois cycles
  assert.equal(a.owner.slice(7, 17).every((o) => o === 1), true);
  assert.equal(a.score(1), 7 + 10);
});

test("une boucle qui fait le tour écrase son propre code : plantage, puis redémarrage", () => {
  const a = new Arena({ cycles: 2000, respawnDelay: 20 });
  const p = a.spawn(1, assemble(src("boucle:", "ST r0 r1", "INC r1", "JMP boucle")), 0);
  a.run(3 * 121 + 9);
  assert.equal(p.state, "crashed");
  assert.equal(p.crashes, 1);
  assert.ok(a.events.some((e) => e.kind === "crash" && /pas (une instruction|un opérande)/.test(e.detail)));
  while (!a.events.some((e) => e.kind === "respawn") && a.cycle < 1000) a.step();
  assert.equal(p.state, "running");
  assert.equal(texteMot(a.cells[0]), "ST");
  assert.deepEqual([p.regs[0], p.regs[1]], [1, 7]);   // juste après le redémarrage
});

test("un nombre écrit sur un opérande est pris tel quel : une valeur, une adresse, un décalage", () => {
  // ST r0 r1 dont le r1 (case 1) devient 9 : la case 9 est écrite, sans planter.
  const a = new Arena({ cycles: 10 });
  const p = a.spawn(1, assemble(src("ST r0 r1", "STP")), 0);
  a.cells[2] = 9; a.owner[2] = 2;
  a.run(2);
  assert.equal(a.cells[9], 1);
  assert.equal(p.state, "stopped");
  assert.equal(p.crashes, 0);
  // INC r2 dont le r2 devient 5 : la case 5 est incrémentée.
  const b = new Arena({ cycles: 10 });
  const q = b.spawn(1, assemble(src("INC r2", "STP")), 0);
  b.cells[1] = 5; b.cells[5] = 40;
  b.run(2);
  assert.equal(b.cells[5], 41);
  assert.equal(q.state, "stopped");
  // un opcode à la place d'un opérande : plantage
  const c = new Arena({ cycles: 10 });
  const r = c.spawn(1, assemble(src("SET r1 #3", "STP")), 0);
  c.cells[2] = { op: "STP", line: 0 };
  c.run(1);
  assert.equal(r.state, "crashed");
  assert.ok(c.events.some((e) => e.kind === "crash" && /pas un opérande/.test(e.detail)));
});

test("l'ordonnanceur : une instruction par cycle pour chaque programme, le match a une fin", () => {
  const a = new Arena({ cycles: 5 });
  const p1 = a.spawn(1, assemble(src("b:", "INC r1", "JMP b")), 0);
  const p2 = a.spawn(2, assemble(src("b:", "INC r1", "INC r1", "JMP b")), 64);
  a.run();
  assert.equal(a.finished, true);
  assert.equal(a.cycle, 5);
  assert.equal(p1.regs[1], 4 + 3);
  assert.equal(p2.regs[1], 6 + 4);
  assert.equal(p1.state, "faulty");
  assert.equal(a.winner(), 0);
});

test("les registres au départ : r0 couleur, r1 taille en cases, r2 départ, r3 0 ; les mêmes après un redémarrage", () => {
  const a = new Arena({ cycles: 500, respawnDelay: 5 });
  const p = a.spawn(2, assemble(src("INC r3", "SET r2 #9", "SET @0 #0", "JMP -8")), 64);
  assert.deepEqual(p.regs, [2, 10, 64, 0]);
  assert.deepEqual([...p.written], []);
  a.run(2);
  assert.deepEqual(p.regs, [2, 10, 9, 1]);
  assert.deepEqual([...p.written].sort(), [2, 3]);
  while (!a.events.some((e) => e.kind === "respawn") && a.cycle < 100) a.step();   // SET @0 #0 écrase son propre INC : plantage puis redémarrage
  assert.ok(p.crashes >= 1);
  assert.deepEqual(p.regs.slice(0, 3), [2, 10, 64]);
});

test("pc est un registre : SET r1 pc le lit depuis le départ, SET pc r1 saute", () => {
  const a = new Arena({ cycles: 50 });
  const p = a.spawn(1, assemble(src("SET r3 pc", "SET r1 #10", "SET pc r1", "STP", "INC r3", "STP")), 10);
  a.run(3);
  assert.equal(p.regs[3], 0);          // la première instruction est en pc 0
  assert.equal(a.pcOf(p), 10);         // SET pc r1 : le programme est sur sa case 10 (INC r3)
  a.run(2);
  assert.equal(p.regs[3], 1);
  assert.equal(p.state, "stopped");
  assert.throws(() => assemble("INC pc"), (e) => /ici il faut un registre/.test(e.message));
  assert.equal(format(assemble("SET pc r1")[0]), "SET pc r1");
});

test("un programme qui s'arrête garde ses cases ; un programme sans STP est fautif, compte 0 et perd", () => {
  const a = new Arena({ cycles: 60 });
  const p1 = a.spawn(1, assemble(src("SET r2 #5", "b:", "ST r0 r1", "INC r1", "DEC r2", "JNZ b", "STP")), 0);
  const p2 = a.spawn(2, assemble(src("b:", "ST r0 r1", "INC r1", "JMP b")), 64);
  a.run();
  assert.equal(p1.state, "stopped");
  assert.equal(p2.state, "faulty");
  assert.ok(a.score(2) > a.score(1));
  assert.equal(a.finalScore(2), 0);
  assert.equal(a.winner(), 1);
});

test("LD lit un nombre, CMP compare, et une boucle compte le territoire", () => {
  const a = new Arena({ cycles: 5000, memorySize: 256 });    // 39 cases de code : la grande mémoire
  const prog = src(
    "SET r1 #40", "SET r3 #10",
    "peindre:", "ST r0 r1", "INC r1", "DEC r3", "JNZ peindre",
    "SET r1 #0", "SET r3 #0",
    "compter:", "LD r2 r1", "CMP r2 r0", "JNZ suite", "INC r3",
    "suite:", "INC r1", "CMP r1 #128", "JNZ compter",
    "STP");
  const p = a.spawn(1, assemble(prog), 0);
  assert.equal(p.regs[1], 39);
  a.run();
  assert.equal(p.state, "stopped");
  assert.equal(p.crashes, 0);
  assert.equal(a.score(1), 39 + 10);
  assert.equal(p.regs[3], 10);          // les cases qui contiennent sa couleur ; son code se lit en nombres négatifs
});

test("CMP pose sr (Z, N) sans changer les registres ; INC, DEC, ADD, SUB le posent aussi ; JZ, JNZ, JLT, JGE sautent dessus", () => {
  const a = new Arena({ cycles: 100 });
  const p = a.spawn(1, assemble(src(
    "SET r1 #5", "CMP r1 #5", "JZ egal", "STP",
    "egal:", "CMP r1 #9", "JLT petit", "STP",
    "petit:", "SUB r1 #5", "JNZ non", "INC r3",
    "non:", "DEC r1", "JGE non2", "INC r3",
    "non2:", "STP")), 0);
  a.run(2);
  assert.deepEqual(p.flags, { z: true, n: false });
  assert.equal(p.regs[1], 5);
  a.run();
  assert.equal(p.state, "stopped");
  assert.equal(p.regs[3], 2);
  assert.deepEqual(p.flags, { z: false, n: false });
});

test("les trois bots s'assemblent et s'arrêtent sans planter (le bot 3 : devant un adversaire qui peint)", () => {
  for (const b of BOTS) {
    const a = new Arena({ cycles: 2000 });
    if (b.id === 3) a.spawn(1, assemble(src("SET r2 #20", "b:", "ST r0 r1", "INC r1", "DEC r2", "JNZ b", "STP")), 0, "élève");
    const p = a.spawn(2, assemble(b.source), 64, b.name);
    a.run();
    assert.equal(p.crashes, 0, b.name);
    assert.equal(p.state, "stopped", b.name);
  }
  const a2 = new Arena({ cycles: 2000 });
  const p2 = a2.spawn(2, assemble(BOTS[1].source), 64);
  a2.run();
  assert.equal(a2.score(2), 13 + 40);
});

test("le bot 3 sabote le code adverse : un élève naïf plante, un élève qui sabote d'abord gagne", () => {
  const naif = src("SET r2 #60", "b:", "ST r0 r1", "INC r1", "DEC r2", "JNZ b", "STP");
  const a = new Arena({ cycles: 2000 });
  const p = a.spawn(1, assemble(naif), 0, "élève");
  a.spawn(2, assemble(BOTS[2].source), 64, BOTS[2].name);
  a.run();
  assert.ok(p.crashes >= 1, "le saboteur écrase le code de l'élève");
  // la parade : écraser le code du bot en premier (il est à 64 cases du départ), puis peindre
  const parade = src("SET r1 #64", "SET r2 #16", "k:", "ST r0 r1", "INC r1", "DEC r2", "JNZ k", "SET r1 #34", "SET r2 #60", "p:", "ST r0 r1", "INC r1", "DEC r2", "JNZ p", "STP");
  const b = new Arena({ cycles: 2000 });
  const q = b.spawn(1, assemble(parade), 0, "élève");
  const bot = b.spawn(2, assemble(BOTS[2].source), 64, BOTS[2].name);
  b.run();
  assert.equal(q.state, "stopped");               // le saboteur redémarre et sabote encore : l'élève plante parfois, mais finit
  assert.ok(bot.crashes >= 1);
  assert.equal(b.winner(), 1, `${b.finalScore(1)} contre ${b.finalScore(2)}`);
});

test("un programme de référence bat les bots 1 et 2, en s'arrêtant avant la fin", () => {
  const eleve = src("SET r2 #60", "b:", "ST r0 r1", "INC r1", "DEC r2", "JNZ b", "STP");
  for (const b of BOTS.slice(0, 2)) {
    const a = new Arena({ cycles: 2000 });
    a.spawn(1, assemble(eleve), 0, "élève");
    a.spawn(2, assemble(b.source), 64, b.name);
    a.run();
    assert.equal(a.winner(), 1, `${b.name} : ${a.finalScore(1)} contre ${a.finalScore(2)}`);
    assert.equal(a.procs[0].state, "stopped", `${b.name} : l'élève s'arrête avant la fin`);
  }
});

test("SYS random : bloque 4 cycles, puis r3 reçoit un nombre ; même graine, même nombre", () => {
  const run = (seed) => {
    const a = new Arena({ cycles: 50, seed });
    const p = a.spawn(1, assemble(src("SYS random", "SET r2 r3", "STP")), 0);
    a.run(1);
    assert.equal(p.state, "blocked");
    assert.equal(p.block.label, "aléatoire");
    a.run(3);
    assert.equal(p.state, "running");
    assert.ok(p.written.has(3));
    a.run();
    assert.equal(p.state, "stopped");
    return p.regs[2];
  };
  assert.equal(run(7), run(7));
  assert.notEqual(run(7), run(8));
  assert.ok(run(7) >= 0 && run(7) < 128);
  assert.throws(() => assemble("SYS sleep"), (e) => /n'est pas un appel système/.test(e.message));
});

test("SYS memset : écrit r0 dans r2 cases à partir de r1, deux cases par cycle, le programme bloqué", () => {
  const a = new Arena({ cycles: 100 });
  const p = a.spawn(1, assemble(src("SET r1 #10", "SET r2 #6", "SYS memset", "STP")), 0);
  a.run(3);
  assert.equal(p.state, "blocked");
  assert.equal(p.block.until - p.block.started, 1 + 3);
  a.run(1);
  assert.deepEqual([...a.owner.slice(10, 16)], [1, 1, 0, 0, 0, 0]);
  a.run(3);
  assert.deepEqual([...a.owner.slice(10, 16)], [1, 1, 1, 1, 1, 1]);
  a.run();
  assert.equal(p.state, "stopped");
  assert.equal(a.score(1), 9 + 6);
  const b = new Arena({ cycles: 100, memsetMax: 5 });
  b.spawn(1, assemble(src("SET r1 #10", "SET r2 #50", "SYS memset", "STP")), 0);
  b.run();
  assert.equal(b.score(1), 9 + 5);
});

test("SYS fork : un clone après 20 cycles, r3 = 1 dans l'original et 0 dans le clone ; quatre programmes au plus", () => {
  const a = new Arena({ cycles: 2000 });
  const prog = src("SYS fork", "CMP r3 #0", "JNZ original", "SET r1 #40", "ADD r1 r3", "original:", "ST r0 r1", "INC r1", "ST r0 r1", "STP");
  const p = a.spawn(1, assemble(prog), 0);
  assert.equal(p.regs[1], 22);
  a.run(19);
  assert.equal(a.team(1).length, 1);
  assert.equal(p.state, "blocked");
  a.run(1);
  assert.equal(a.team(1).length, 2);
  const clone = a.team(1)[1];
  assert.equal(clone.clone, true);
  assert.equal(p.regs[3], 1);
  assert.equal(clone.regs[3], 0);
  assert.equal(clone.pc, 2);          // la case qui suit SYS fork
  a.run();
  assert.equal(p.state, "stopped");
  assert.equal(clone.state, "stopped");
  assert.equal(a.finalScore(1), 22 + 2 + 2);
  const b = new Arena({ cycles: 500 });
  const q = b.spawn(1, assemble(src("encore:", "SYS fork", "CMP r3 #0", "JGE encore", "STP")), 0);
  b.run();
  assert.equal(b.team(1).length, 4);
  assert.ok(b.events.some((e) => e.kind === "fork-refused"));
  assert.equal(q.state, "stopped");
});

test("un clone qui plante meurt sans redémarrer ; un clone encore en cours à la fin rend la couleur fautive", () => {
  const a = new Arena({ cycles: 60 });
  const p = a.spawn(1, assemble(src("SYS fork", "CMP r3 #0", "JZ clone", "STP", "clone:", "SET r1 #40", "boucle:", "ST r0 r1", "INC r1", "JMP boucle")), 0);
  a.run();
  const clone = a.team(1)[1];
  assert.equal(p.state, "stopped");
  assert.equal(clone.state, "faulty");
  assert.equal(a.finalScore(1), 0);
});

test("les murs font planter celui qui y écrit ; la zone à tenir refuse les écritures des autres", () => {
  const a = new Arena({ cycles: 50, murs: [10] });
  const p = a.spawn(1, assemble(src("SET @10 r0", "STP")), 0);
  a.run(1);
  assert.equal(p.state, "crashed");
  assert.ok(a.events.some((e) => e.kind === "crash" && /mur/.test(e.detail)));
  const b = new Arena({ cycles: 100, zone: { debut: 40, fin: 47 } });
  const p1 = b.spawn(1, assemble(src("SET @40 r0", "SET @41 r0", "STP")), 0);     // prend le verrou, écrit dans la zone
  const p2 = b.spawn(2, assemble(src("SET r1 #-22", "ST r0 r1", "STP")), 64);     // 64 − 22 = 42 : refusé, le verrou est à l'autre
  b.run();
  assert.equal(b.owner[40], 1);
  assert.equal(b.owner[41], 1);
  assert.equal(b.owner[42], 0);
  assert.ok(b.events.some((e) => e.kind === "zone-refus"));
  assert.equal(p1.state, "stopped"); assert.equal(p2.state, "stopped");
});

test("la mémoire a trois tailles ; le bot part toujours du milieu", () => {
  for (const size of [64, 128, 256]) {
    const a = new Arena({ cycles: 2000, memorySize: size });
    const p = a.spawn(1, assemble(src("boucle:", "ST r0 r1", "INC r1", "JMP boucle")), 0);
    a.run(3 * (size - 7) + 9);
    assert.equal(p.crashes, 1, `taille ${size} : le tour de la mémoire écrase le code`);
  }
});

test("un programme occupe au plus un quart de la mémoire : 16, 32 ou 64 cases", () => {
  assert.deepEqual([64, 128, 256].map(tailleMax), [16, 32, 64]);
  const gros = assemble(Array.from({ length: 6 }, () => "SET r1 #1").join("\n"));   // 18 cases
  assert.throws(() => new Arena({ memorySize: 64 }).spawn(1, gros, 0), /18 cases ; 16 au plus/);
  new Arena({ memorySize: 128 }).spawn(1, gros, 0);                                    // 32 au plus : accepté
  for (const b of BOTS) assert.ok(tailleCode(assemble(b.source)) <= tailleMax(128), b.name);
});

test("départs : fixes en 0 et au milieu ; au hasard, à un quart de mémoire au moins, hors des murs et de la zone, rejouables", () => {
  assert.deepEqual(departs(128, "fixe"), [0, 64]);
  const murs = [40, 41, 42], zone = { debut: 90, fin: 100 };
  for (let seed = 1; seed < 60; seed++) {
    const [a, b] = departs(128, "hasard", rng(seed), { murs, zone });
    const d = Math.min((b - a + 128) % 128, (a - b + 128) % 128);
    assert.ok(d >= 32, `graine ${seed} : ${a} et ${b} trop proches`);
    for (const s of [a, b]) for (let i = 0; i < 32; i++) {
      const c = (s + i) % 128;
      assert.ok(!murs.includes(c) && !(c >= 90 && c <= 100), `graine ${seed} : le code de ${s} touche un mur ou la zone`);
    }
    assert.deepEqual(departs(128, "hasard", rng(seed), { murs, zone }), [a, b]);   // la même graine, les mêmes départs
  }
  const x = new Arena({ memorySize: 128, seed: 7, departs: "hasard" }), y = new Arena({ memorySize: 128, seed: 7, departs: "hasard" });
  assert.deepEqual(x.starts, y.starts);
  assert.notDeepEqual(x.starts, [0, 64]);
  const p = x.poser(1, assemble("SET @4 r0\nSTP"));
  assert.equal(p.start, x.starts[0]);
  assert.equal(p.regs[2], x.starts[0]);
});

test("le bot 3 cherche l'adversaire quand les départs sont au hasard, et s'arrête", () => {
  let plantages = 0;
  for (const seed of [11, 12, 13, 14, 15]) {
    const a = new Arena({ memorySize: 128, seed, departs: "hasard", cycles: 2000 });
    const e = a.poser(1, assemble("SET r2 #60\nb:\nST r0 r1\nINC r1\nDEC r2\nJNZ b\nSTP"));
    const b = a.poser(2, assemble(BOTS[2].source));
    a.run();
    assert.equal(b.state, "stopped", `graine ${seed} : le saboteur ${b.state}`);
    plantages += e.crashes;      // (son score varie : un élève qui peint 60 cases peut écraser son code)
  }
  assert.ok(plantages >= 3, `l'élève naïf a planté ${plantages} fois sur cinq matchs`);   // un élève qui finit avant l'arrivée du saboteur ne plante pas
});

test("un opcode est un nombre : LD le lit, un programme peut écrire un JMP qui s'exécute ; un opérande se lit −100", () => {
  const a = new Arena({ cycles: 200 });
  // le code : LD r2 r1 lit la case 0 (le LD lui-même, −13) ; puis un JMP −7 écrit en cases 20 et 21 (+0 : il boucle sur lui-même)
  const p = a.spawn(1, assemble(src("SET r1 #0", "LD r2 r1", "SET @20 #-7", "SET @21 #0", "SET pc r3", "STP")), 0);
  assert.equal(CODE_OP.SET, -1); assert.equal(CODE_OP.STP, -14);
  a.step(); a.step();
  assert.equal(p.regs[2], CODE_OP.SET);                       // la case 0 est un SET : −1
  assert.equal(a.readNumberAt(1), -100);                      // la case 1 est l'opérande r1
  assert.equal(a.readNumberAt(2), -100);                      // la case 2 est l'opérande #0 : un mot d'opérande, pas un nombre écrit
  a.step(); a.step();
  assert.equal(a.cells[20], -7); assert.equal(texteMot(a.cells[20]), "JMP");
  p.regs[3] = 20; a.step();                                   // SET pc r3 : saute sur le JMP écrit
  a.step(); a.step();
  assert.equal(p.state, "running"); assert.equal(p.pc, 20);   // JMP +0 : il tourne sur place, sans planter
  assert.equal(p.crashes, 0);
});
