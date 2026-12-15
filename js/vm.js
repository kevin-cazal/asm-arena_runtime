// La machine de l'arène : une mémoire partagée, deux programmes, un ordonnanceur.
//
// - La mémoire est une suite de cases (memorySize : 64, 128 ou 256), circulaire. Une case
//   contient un mot : un nombre, un opcode (SET, ST…) ou un opérande (r1, #42, @3, pc,
//   une étiquette devenue un décalage, le nom d'un appel système). Une instruction occupe
//   une case par mot : SET r1 #42 en occupe trois. Chaque case garde la couleur du
//   programme qui y a écrit en dernier (0 = personne).
// - Les adresses se comptent depuis le départ du programme (le point sur la grille) :
//   `@3` = la troisième case après la première. Un saut se compte en cases depuis
//   l'opcode en cours, ou vise une étiquette.
// - Au départ d'un programme (et à chaque redémarrage), ses registres contiennent :
//   r0 = sa couleur, r1 = la taille de son programme en cases (donc la première case
//   libre), r2 = son adresse de départ, r3 = 0. `pc` est le compteur ordinal, un registre
//   de plus : SET r1 pc le lit (compté depuis le départ), SET pc r1 saute.
// - `sr` est le registre d'état (status register) : Z (le dernier résultat vaut 0) et
//   N (il est négatif), posé par CMP, INC, DEC, ADD et SUB. JZ, JNZ, JLT, JGE sautent dessus.
// - Un programme qui exécute une case qui n'est pas un opcode plante, et aussi si une case
//   d'opérande contient un opcode. Si une case d'opérande contient un nombre (écrite par un
//   programme), l'instruction tourne avec ce nombre : une valeur là où on lit, l'adresse
//   d'une case là où on écrit, un décalage pour un saut, un numéro pour un appel système.
//   Un programme planté redémarre à sa position de départ après respawnDelay cycles, avec
//   son code d'origine.
// - Un opcode est aussi un nombre (Kevin, 15/12) : SET = −1, INC = −2, … dans l'ordre de la
//   table (CODE_OP). Lu avec LD il donne ce nombre ; écrit dans une case (ST, SET @N #-1), le
//   nombre est exécuté comme cet opcode. Un mot d'opérande (r1, pc, random) se lit −100 : ce
//   n'est ni une couleur ni un opcode.
// - Un programme occupe au plus un quart de la mémoire (tailleMax : 16, 32 ou 64 cases) ;
//   l'assembleur accepte le code, l'arène refuse de le poser.
// - Les départs : `departs: "fixe"` pose la couleur 1 en case 0 et la couleur 2 au milieu ;
//   `departs: "hasard"` tire les deux positions avec la graine du match, à au moins un quart
//   de mémoire l'une de l'autre, hors des murs et de la zone. Un match reste rejouable.
// - À la fin du match, un programme encore en cours, bloqué ou planté n'a pas atteint son
//   STP : il est fautif, ses cases ne comptent pas, et il perd contre un programme arrêté.
// - SYS nom : un appel système. Il coûte des cycles pendant lesquels le programme est
//   bloqué (il n'exécute rien, les autres continuent). random met un nombre dans r3
//   (générateur à graine : un match est rejouable), fork crée un clone qui exécute le
//   même code à partir de l'instruction suivante (r3 = 0 dans le clone, 1 dans
//   l'original), memset écrit r0 dans r2 cases à partir de l'adresse r1.
// - Une carte peut poser des murs (écrire dedans plante) et une zone à tenir : sa première
//   case est le verrou ; tant qu'une couleur l'a écrit (valeur non nulle), elle seule
//   écrit dans la zone, les autres écritures y sont refusées.
//
// Pas de dépendance : ce fichier tourne dans le navigateur et dans node --test.

export const TAILLES = { petite: 64, moyenne: 128, grande: 256 };

export const DEFAULTS = {
  memorySize: 128,
  columns: 16,
  registers: 4,
  cycles: 2000,
  respawnDelay: 20,
  traceLength: 12,
  seed: 1,            // la graine du générateur de SYS random ; la page en tire une par match
  maxProcs: 4,        // clones compris, par couleur
  memsetMax: 32,      // la bande la plus longue que SYS memset accepte
  murs: [],           // les cases où écrire plante
  zone: null,         // { debut, fin } : la zone à tenir, debut = la case du verrou
  departs: "fixe",    // "fixe" : cases 0 et taille/2 ; "hasard" : tirés avec la graine
};

// La taille maximale d'un programme : un quart de la mémoire.
export function tailleMax(size) {
  return Math.floor(size / 4);
}

// Les deux positions de départ. "fixe" : 0 et le milieu. "hasard" : deux cases tirées avec
// `rand`, à au moins un quart de mémoire l'une de l'autre (dans les deux sens), telles que
// les tailleMax cases qui suivent chaque départ ne touchent ni un mur ni la zone. Si rien
// ne convient après 200 tirages, les départs fixes.
export function departs(size, mode = "fixe", rand = null, { murs = [], zone = null } = {}) {
  if (mode !== "hasard" || !rand) return [0, size / 2];
  const quart = Math.floor(size / 4), bloc = tailleMax(size);
  const interdit = new Set(murs.map((m) => ((m % size) + size) % size));
  if (zone) for (let i = zone.debut; i <= zone.fin; i++) interdit.add(((i % size) + size) % size);
  const libre = (a) => { for (let i = 0; i < bloc; i++) if (interdit.has((a + i) % size)) return false; return true; };
  for (let essai = 0; essai < 200; essai++) {
    const a = Math.floor(rand() * size);
    const b = (a + quart + Math.floor(rand() * (size - 2 * quart + 1))) % size;
    if (libre(a) && libre(b)) return [a, b];
  }
  return [0, size / 2];
}

// Les appels système : leur numéro, le mot affiché par l'arène, leur coût en cycles.
// Le numéro de chaque opcode : −1 pour le premier de la table, −2 pour le suivant…
export const CODE_OP = {};
export const OP_DE_CODE = {};
// (rempli juste après INSTRUCTIONS)

export const SYSCALLS = {
  random: { num: 1, label: "aléatoire", cycles: () => 4 },
  fork: { num: 2, label: "clone", cycles: () => 20 },
  memset: { num: 3, label: "remplissage", cycles: (proc, opt) => 1 + Math.ceil(Math.min(Math.max(proc.regs[2], 0), opt.memsetMax) / 2) },
};

// mulberry32 : un générateur à graine, le même partout. Jamais Math.random dans le moteur.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Le jeu d'instructions ─────────────────────────────────────────────────
// `args` : ce que l'assembleur accepte à chaque place (r registre, # valeur, @ adresse,
// p pc, j saut, s appel système). `roles` : ce que l'exécution en fait : r = lu,
// w = écrit, rw = lu puis écrit, j = saut, s = appel. Un nombre trouvé dans une case
// d'opérande est pris tel quel : une valeur (r), une adresse de case (w, rw), un
// décalage (j), un numéro d'appel (s).
// `run(ctx, ...args)` ; ctx = { proc, get, set, flags, write, readNumber, jump, syscall }.

export const INSTRUCTIONS = {
  SET: { args: [["r", "@", "p"], ["r", "@", "#", "p"]], roles: ["w", "r"], run(c, dst, src) { c.set(dst, c.get(src)); } },
  INC: { args: [["r"]], roles: ["rw"], run(c, x) { c.set(x, c.get(x) + 1, true); } },
  DEC: { args: [["r"]], roles: ["rw"], run(c, x) { c.set(x, c.get(x) - 1, true); } },
  ADD: { args: [["r"], ["r", "#"]], roles: ["rw", "r"], run(c, x, y) { c.set(x, c.get(x) + c.get(y), true); } },
  SUB: { args: [["r"], ["r", "#"]], roles: ["rw", "r"], run(c, x, y) { c.set(x, c.get(x) - c.get(y), true); } },
  // CMP a b : pose sr sur a − b sans rien changer : Z si égaux, N si a < b.
  CMP: { args: [["r"], ["r", "#"]], roles: ["r", "r"], run(c, x, y) { c.flags(c.get(x) - c.get(y)); } },
  JMP: { args: [["j"]], roles: ["j"], run(c, off) { c.jump(off.value); } },
  JZ: { args: [["j"]], roles: ["j"], run(c, off) { if (c.proc.flags.z) c.jump(off.value); } },
  JNZ: { args: [["j"]], roles: ["j"], run(c, off) { if (!c.proc.flags.z) c.jump(off.value); } },
  JLT: { args: [["j"]], roles: ["j"], run(c, off) { if (c.proc.flags.n) c.jump(off.value); } },
  JGE: { args: [["j"]], roles: ["j"], run(c, off) { if (!c.proc.flags.n) c.jump(off.value); } },
  // ST rX rY : écrit rX à l'adresse (départ du programme + rY). LD rX rY : l'inverse.
  ST: { args: [["r"], ["r"]], roles: ["r", "r"], run(c, x, y) { c.write(c.get(y), c.get(x)); } },
  LD: { args: [["r"], ["r"]], roles: ["w", "r"], run(c, x, y) { c.set(x, c.readNumber(c.get(y))); } },
  STP: { args: [], roles: [], run(c) { c.proc.state = "stopped"; } },
  // SYS nom : l'appel système `nom` (random, fork, memset). Le programme est bloqué
  // le temps de l'appel ; l'effet arrive à la fin du blocage.
  SYS: { args: [["s"]], roles: ["s"], run(c, call) { c.syscall(call.value); } },
};
Object.keys(INSTRUCTIONS).forEach((op, k) => { CODE_OP[op] = -(k + 1); OP_DE_CODE[-(k + 1)] = op; });

// Les registres au départ d'un programme, et le libellé de chacun (ui.js l'affiche
// tant que le programme n'a pas écrit dans le registre).
export const REGISTER_LABELS = ["couleur", "taille", "départ", ""];

export class AssembleError extends Error {
  constructor(line, message) { super(message); this.line = line; }
}

// ─── L'assembleur ──────────────────────────────────────────────────────────
// Texte -> liste d'instructions { op, args: [{type, value}], line, cell }, `cell` étant la
// case de l'opcode depuis le départ du programme. Les étiquettes deviennent des décalages
// en cases. `JMP -5` et `JMP +3` restent possibles : des cases, pas des lignes.

export function assemble(source) {
  const lines = String(source).split(/\r?\n/);
  const items = []; // { op, rawArgs, line, cell }
  const labels = {};
  let cell = 0;
  for (let i = 0; i < lines.length; i++) {
    let text = lines[i];
    const semi = text.indexOf(";");
    if (semi >= 0) text = text.slice(0, semi);
    text = text.trim();
    if (!text) continue;
    const m = text.match(/^([A-Za-z_][\w]*):\s*(.*)$/);
    if (m) {
      const name = m[1].toLowerCase();
      if (labels[name] !== undefined) throw new AssembleError(i + 1, `L'étiquette « ${m[1]} » existe déjà.`);
      labels[name] = cell;
      text = m[2].trim();
      if (!text) continue;
    }
    const parts = text.split(/[\s,]+/).filter(Boolean);
    const op = parts[0].toUpperCase();
    if (op === "ISZ" || op === "ISN") {
      throw new AssembleError(i + 1, `« ${parts[0]} » n'existe plus : compare avec CMP (ou DEC, INC, ADD, SUB), puis saute avec JZ, JNZ, JLT ou JGE.`);
    }
    if (!INSTRUCTIONS[op]) throw new AssembleError(i + 1, `« ${parts[0]} » n'est pas une instruction.`);
    const spec = INSTRUCTIONS[op];
    if (parts.length - 1 !== spec.args.length) {
      throw new AssembleError(i + 1, `${op} attend ${spec.args.length} opérande${spec.args.length > 1 ? "s" : ""}, pas ${parts.length - 1}.`);
    }
    items.push({ op, rawArgs: parts.slice(1), line: i + 1, cell });
    cell += 1 + spec.args.length;
  }
  const program = items.map((it) => ({
    op: it.op, line: it.line, cell: it.cell,
    args: it.rawArgs.map((raw, k) => parseOperand(raw, INSTRUCTIONS[it.op].args[k], labels, it.cell, it.line)),
  }));
  program.taille = cell;
  return program;
}

// La taille d'un programme en cases.
export function tailleCode(program) {
  return program.taille ?? program.reduce((n, i) => n + 1 + i.args.length, 0);
}

function parseOperand(raw, allowed, labels, cell, line) {
  const lower = raw.toLowerCase();
  if (allowed.includes("j")) {
    if (/^[+-]\d+$/.test(raw)) return { type: "j", value: parseInt(raw, 10) };
    if (labels[lower] !== undefined) return { type: "j", value: labels[lower] - cell };
    throw new AssembleError(line, `« ${raw} » n'est ni une étiquette ni un décalage comme +2 ou -3.`);
  }
  const names = { r: "un registre", "#": "une valeur", "@": "une adresse", p: "pc", s: "le nom d'un appel système" };
  if (allowed.includes("s")) {
    if (SYSCALLS[lower]) return { type: "s", value: lower };
    throw new AssembleError(line, `« ${raw} » n'est pas un appel système : ${Object.keys(SYSCALLS).join(", ")}.`);
  }
  if (lower === "pc") {
    if (!allowed.includes("p")) throw new AssembleError(line, `« pc » : ici il faut ${allowed.map((a) => names[a]).join(" ou ")}.`);
    return { type: "p", value: 0 };
  }
  const prefix = raw[0];
  const num = parseInt(raw.slice(1), 10);
  if (!"r#@".includes(prefix) || Number.isNaN(num)) {
    throw new AssembleError(line, `« ${raw} » n'est pas un opérande : r0 (registre), #5 (valeur), @3 (adresse) ou pc.`);
  }
  if (!allowed.includes(prefix)) {
    throw new AssembleError(line, `« ${raw} » : ici il faut ${allowed.map((a) => names[a]).join(" ou ")}.`);
  }
  if (prefix === "r" && (num < 0 || num >= DEFAULTS.registers)) {
    throw new AssembleError(line, `Le registre « ${raw} » n'existe pas : r0 à r${DEFAULTS.registers - 1}.`);
  }
  return { type: prefix, value: num };
}

// Un opérande en texte, comme l'élève le tape.
export function texteOperande(a) {
  if (a.type === "j") return (a.value >= 0 ? "+" : "") + a.value;
  if (a.type === "p") return "pc";
  if (a.type === "s") return a.value;
  return a.type + a.value;
}
// Un mot de la mémoire en texte : un nombre, un opcode, un opérande. Un nombre qui est le
// numéro d'un opcode s'affiche comme cet opcode.
export function texteMot(w) {
  if (typeof w === "number") return OP_DE_CODE[w] || String(w);
  if (w && w.op) return w.op;
  if (w && w.arg) return texteOperande(w.arg);
  return String(w);
}
// Une instruction en texte (l'opcode et ses opérandes).
export function format(instr) {
  if (typeof instr === "number") return String(instr);
  if (instr.arg) return texteOperande(instr.arg);
  return [instr.op, ...(instr.args || []).map(texteOperande)].join(" ");
}

// ─── La machine ────────────────────────────────────────────────────────────

export class Arena {
  constructor(options = {}) {
    this.opt = { ...DEFAULTS, ...options };
    this.size = this.opt.memorySize;
    this.cells = new Array(this.size).fill(0);
    this.owner = new Uint8Array(this.size);
    this.murs = new Set((this.opt.murs || []).map((m) => this.wrap(m)));
    this.zone = this.opt.zone ? { debut: this.wrap(this.opt.zone.debut), fin: this.wrap(this.opt.zone.fin) } : null;
    this.procs = [];
    this.cycle = 0;
    this.finished = false;
    this.random = rng(this.opt.seed);
    // Les départs des deux couleurs : un générateur à part, pour que SYS random tire la
    // même suite quel que soit le mode de départ.
    this.starts = departs(this.size, this.opt.departs, rng((this.opt.seed ^ 0x5bd1e995) >>> 0), { murs: this.opt.murs || [], zone: this.opt.zone });
    this.events = []; // { cycle, color, kind, detail }
  }

  wrap(addr) { return ((addr % this.size) + this.size) % this.size; }

  // Pose un programme à son départ (this.starts) : couleur 1 ou 2, source assemblée.
  poser(color, program, name) {
    return this.spawn(color, program, this.starts[color - 1], name);
  }

  // Pose un programme : couleur 1 ou 2, source assemblée, position de départ. Un programme
  // plus grand qu'un quart de la mémoire est refusé.
  spawn(color, program, start, name) {
    if (tailleCode(program) > tailleMax(this.size)) {
      throw new Error(`Le programme occupe ${tailleCode(program)} cases ; ${tailleMax(this.size)} au plus dans une mémoire de ${this.size} cases.`);
    }
    const proc = {
      color, name: name || `programme ${color}`, program, start: this.wrap(start),
      pc: this.wrap(start), regs: new Array(this.opt.registers).fill(0), written: new Set(),
      flags: { z: false, n: false },
      state: "running", respawnAt: null, crashes: 0, trace: [], clone: false, block: null,
    };
    this.initRegs(proc);
    this.procs.push(proc);
    this.loadCode(proc);
    return proc;
  }

  // Les registres au départ : couleur, taille du programme (en cases), adresse de départ, 0.
  initRegs(proc) {
    proc.regs.fill(0);
    proc.regs[0] = proc.color;
    proc.regs[1] = tailleCode(proc.program);
    proc.regs[2] = proc.start;
    proc.written.clear();
    proc.flags = { z: false, n: false };
  }

  // Le compteur ordinal tel que le programme le lit : compté depuis son départ.
  pcOf(proc) {
    return this.wrap(proc.pc - proc.start);
  }

  // Le code en mémoire : l'opcode, puis une case par opérande.
  loadCode(proc) {
    for (const instr of proc.program) {
      const a = this.wrap(proc.start + instr.cell);
      this.cells[a] = { op: instr.op, line: instr.line };
      this.owner[a] = proc.color;
      instr.args.forEach((arg, k) => {
        const b = this.wrap(proc.start + instr.cell + 1 + k);
        this.cells[b] = { arg, line: instr.line };
        this.owner[b] = proc.color;
      });
    }
  }

  // Écrit un mot. Un mur refuse et fait planter l'auteur ; une zone tenue par une autre
  // couleur refuse sans planter. Renvoie faux quand rien n'est écrit.
  write(addr, value, color, proc = null) {
    const a = this.wrap(addr);
    if (this.murs.has(a)) {
      if (proc) this.crash(proc, `la case ${a} est un mur`);
      this.events.push({ cycle: this.cycle, color, kind: "mur", detail: a });
      return false;
    }
    if (this.zone && a > this.zone.debut && a <= this.zone.fin) {
      const verrou = this.cells[this.zone.debut];
      const tenu = typeof verrou === "number" && verrou !== 0 && this.owner[this.zone.debut] !== color;
      if (tenu) { this.events.push({ cycle: this.cycle, color, kind: "zone-refus", detail: a }); return false; }
    }
    this.cells[a] = value;
    this.owner[a] = color;
    return true;
  }

  score(color) {
    let n = 0;
    for (let i = 0; i < this.size; i++) if (this.owner[i] === color) n++;
    return n;
  }

  // Un cycle : chaque programme exécute une instruction, à tour de rôle.
  step() {
    if (this.finished) return;
    // Une copie de la liste : un clone créé pendant ce cycle n'exécute rien avant le suivant.
    for (const proc of [...this.procs]) this.stepProc(proc);
    this.cycle += 1;
    if (this.cycle >= this.opt.cycles) this.finish();
  }

  // La fin du match : un programme encore en cours, bloqué ou planté n'a pas atteint
  // son STP. Un clone mort (planté, sans redémarrage) est simplement parti.
  finish() {
    this.finished = true;
    for (const proc of this.procs) {
      if (proc.state !== "stopped" && proc.state !== "dead") {
        proc.state = "faulty";
        this.events.push({ cycle: this.cycle, color: proc.color, kind: "faulty" });
      }
    }
  }

  // Les programmes d'une couleur : l'original et ses clones.
  team(color) {
    return this.procs.filter((p) => p.color === color);
  }

  run(maxCycles = Infinity) {
    let n = 0;
    while (!this.finished && n < maxCycles) { this.step(); n++; }
  }

  // Lit les opérandes d'une instruction dans les cases qui suivent l'opcode. Renvoie
  // null après avoir fait planter le programme si une case ne convient pas.
  lireOperandes(proc, spec, pc) {
    const args = [];
    for (let k = 0; k < spec.args.length; k++) {
      const a = this.wrap(pc + 1 + k), w = this.cells[a], role = spec.roles[k], allowed = spec.args[k];
      if (typeof w === "number") {
        // un nombre écrit là par un programme : pris tel quel
        if (role === "r") args.push({ type: "#", value: w });
        else if (role === "w" || role === "rw") args.push({ type: "@", value: w });
        else if (role === "j") args.push({ type: "j", value: w });
        else {
          const nom = Object.keys(SYSCALLS).find((n) => SYSCALLS[n].num === w);
          if (!nom) { this.crash(proc, `la case ${a} contient ${w} : aucun appel système n'a ce numéro`); return null; }
          args.push({ type: "s", value: nom });
        }
        continue;
      }
      if (!w || !w.arg) { this.crash(proc, `la case ${a} contient ${texteMot(w)}, pas un opérande`); return null; }
      const t = w.arg.type;
      const ok = role === "r" ? "r@#p".includes(t) : role === "w" ? "r@p".includes(t) : role === "rw" ? "r@".includes(t) : role === "j" ? t === "j" : t === "s";
      if (!ok || (t === "r" && !allowed.includes("r") && role !== "r")) { this.crash(proc, `la case ${a} contient ${texteMot(w)} : pas un opérande de ${spec === INSTRUCTIONS.SYS ? "SYS" : "cette instruction"}`); return null; }
      args.push(w.arg);
    }
    return args;
  }

  stepProc(proc) {
    if (proc.state === "crashed") {
      if (this.cycle >= proc.respawnAt) this.respawn(proc);
      return;
    }
    if (proc.state === "blocked") {
      this.stepBlocked(proc);
      return;
    }
    if (proc.state !== "running") return;
    let word = this.cells[proc.pc];
    if (typeof word === "number" && OP_DE_CODE[word]) word = { op: OP_DE_CODE[word] };   // un numéro d'opcode écrit par un programme
    if (!word || typeof word !== "object" || !word.op || !INSTRUCTIONS[word.op]) {
      this.crash(proc, `la case ${proc.pc} contient ${texteMot(word)}, pas une instruction`);
      return;
    }
    const spec = INSTRUCTIONS[word.op];
    const pc = proc.pc;
    const args = this.lireOperandes(proc, spec, pc);
    if (!args) return;
    proc.trace.push({ cycle: this.cycle, addr: pc, text: [word.op, ...args.map(texteOperande)].join(" "), regs: proc.regs.slice(), flags: { ...proc.flags } });
    if (proc.trace.length > this.opt.traceLength) proc.trace.shift();
    let next = pc + 1 + args.length;
    const ctx = {
      proc,
      get: (a) => {
        if (a.type === "#") return a.value;
        if (a.type === "r") return proc.regs[a.value];
        if (a.type === "p") return this.wrap(pc - proc.start);
        return this.readNumberAt(proc.start + a.value);
      },
      set: (a, value, setFlags) => {
        if (a.type === "r") { proc.regs[a.value] = value; proc.written.add(a.value); }
        else if (a.type === "p") next = proc.start + value;
        else this.write(proc.start + a.value, value, proc.color, proc);
        if (setFlags) ctx.flags(value);
      },
      flags: (d) => { proc.flags = { z: d === 0, n: d < 0 }; },
      syscall: (name) => {
        const call = SYSCALLS[name];
        proc.state = "blocked";
        proc.block = { name, label: call.label, until: this.cycle + call.cycles(proc, this.opt), resume: this.wrap(pc + 1 + args.length), started: this.cycle };
        if (name === "memset") {
          proc.block.band = { addr: proc.regs[1], n: Math.min(Math.max(proc.regs[2], 0), this.opt.memsetMax), value: proc.regs[0], done: 0 };
        }
        this.events.push({ cycle: this.cycle, color: proc.color, kind: "syscall", detail: name });
      },
      write: (offset, value) => this.write(proc.start + offset, value, proc.color, proc),
      readNumber: (offset) => this.readNumberAt(proc.start + offset),
      jump: (offset) => { next = pc + offset; },
    };
    spec.run(ctx, ...args);
    if (proc.state === "running") proc.pc = this.wrap(next);
    else if (proc.state === "stopped") this.events.push({ cycle: this.cycle, color: proc.color, kind: "stop" });
  }

  // Un cycle d'un programme bloqué par un appel système. memset écrit deux cases par
  // cycle (une copie « DMA » : le programme n'y est pour rien) ; les autres appels font
  // leur effet à la fin du blocage.
  stepBlocked(proc) {
    const b = proc.block;
    if (b.band) {
      for (let k = 0; k < 2 && b.band.done < b.band.n; k++, b.band.done++) {
        this.write(proc.start + b.band.addr + b.band.done, b.band.value, proc.color, proc);
        if (proc.state !== "blocked") return;   // un mur a fait planter le programme
      }
    }
    if (this.cycle + 1 < b.until) return;
    if (b.name === "random") {
      proc.regs[3] = Math.floor(this.random() * this.size);
      proc.written.add(3);
    } else if (b.name === "fork") {
      this.fork(proc);
    }
    proc.state = "running";
    proc.pc = b.resume;
    proc.block = null;
  }

  // Le clone : même code, même départ, il continue à l'instruction qui suit SYS fork.
  // r3 vaut 0 dans le clone et 1 dans l'original (ce que fork rend à chacun).
  fork(proc) {
    if (this.team(proc.color).length >= this.opt.maxProcs) {
      proc.regs[3] = -1;
      proc.written.add(3);
      this.events.push({ cycle: this.cycle, color: proc.color, kind: "fork-refused" });
      return;
    }
    const child = {
      color: proc.color, name: `${proc.name} (clone)`, program: proc.program, start: proc.start,
      pc: proc.block.resume, regs: proc.regs.slice(), written: new Set(proc.written), flags: { ...proc.flags },
      state: "running", respawnAt: null, crashes: 0, trace: [], clone: true, block: null,
    };
    child.regs[3] = 0; child.written.add(3);
    proc.regs[3] = 1; proc.written.add(3);
    this.procs.push(child);
    this.events.push({ cycle: this.cycle, color: proc.color, kind: "fork" });
  }

  // Lire une case comme un nombre : un opcode vaut son numéro, un opérande −100.
  readNumberAt(addr) {
    const v = this.cells[this.wrap(addr)];
    if (typeof v === "number") return v;
    if (v && v.op) return CODE_OP[v.op];
    return -100;
  }

  crash(proc, detail) {
    if (proc.state === "crashed" || proc.state === "dead") return;
    proc.crashes += 1;
    this.events.push({ cycle: this.cycle, color: proc.color, kind: "crash", detail });
    if (proc.clone) {
      // Un clone ne redémarre pas : il meurt, l'original continue.
      proc.state = "dead";
      return;
    }
    proc.state = "crashed";
    proc.block = null;
    proc.respawnAt = this.cycle + this.opt.respawnDelay;
  }

  respawn(proc) {
    this.initRegs(proc);
    proc.pc = proc.start;
    proc.state = "running";
    proc.respawnAt = null;
    this.loadCode(proc);
    this.events.push({ cycle: this.cycle, color: proc.color, kind: "respawn" });
  }

  // Le score qui compte : 0 pour une couleur dont un programme est fautif (pas de STP
  // à la fin du match), clones compris.
  finalScore(color) {
    if (this.team(color).some((p) => p.state === "faulty")) return 0;
    return this.score(color);
  }

  // Le résultat du match : la couleur qui a le plus de cases, 0 si égalité. Une couleur
  // fautive perd contre une couleur qui a fini proprement, même à 0 case partout.
  winner() {
    const f1 = this.team(1).some((p) => p.state === "faulty"), f2 = this.team(2).some((p) => p.state === "faulty");
    if (f1 !== f2) return f1 ? 2 : 1;
    const s1 = this.finalScore(1), s2 = this.finalScore(2);
    return s1 === s2 ? 0 : s1 > s2 ? 1 : 2;
  }
}
