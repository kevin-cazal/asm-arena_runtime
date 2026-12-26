// Le moniteur du PC (façon Wozmon), donné à l'élève (Kevin, 17/12 : « le moniteur est donné,
// l'élève s'en sert »). Il vit dans la machine (pas dans la mémoire) et parle par l'écran texte :
//   3000          la case 3000          3000.3010     les cases 3000 à 3010
//   3000: 5 7     dépose des nombres    3000: SET r1 #5 ; STP   dépose des instructions
//   3000R         lance ce qui est en 3000      L 3000   recopie la disquette insérée en 3000
//   P 3000 4000   lance 3000 et 4000 reliés par un tuyau (putc de l'un → getc de l'autre)
//   D disquette insérée · C efface l'écran · ? l'aide
// Les adresses sont en décimal, comme partout dans l'atelier.
import { assemble, AssembleError, imageProgramme, texteMot } from "../../js/vm.js";

// L'écran texte n'a que l'ASCII (codes 32 à 126) : les accents et les guillemets sont remplacés.
const ASCII = { "é": "e", "è": "e", "ê": "e", "à": "a", "ç": "c", "ù": "u", "û": "u", "î": "i", "ô": "o", "«": "\"", "»": "\"", "·": "-", "’": "'", "−": "-", "…": "...", "É": "E" };
export const ascii = (t) => [...t].map((ch) => ASCII[ch] ?? (ch.charCodeAt(0) > 126 && ch !== "\n" && ch !== "\b" ? "?" : ch)).join("");

export class Moniteur {
  // arena() : la machine en cours ; sur(evt) : ce que la page veut savoir (lancement, fin)
  constructor(arena, sur = () => {}) { this.arena = arena; this.sur = sur; this.ligne = ""; this.actif = false; this.attend = null; }
  ecrire(texte) { const a = this.arena(); for (const ch of ascii(texte)) a.ecrireCar(ch.charCodeAt(0), 1); }
  invite() { this.ecrire("\\ "); this.ligne = ""; this.actif = true; }
  demarrer() { this.ecrire("MONITEUR 1.0 · ? pour l'aide\n"); this.invite(); }
  // Une touche tapée quand le moniteur a la main.
  touche(code) {
    if (!this.actif) return false;
    if (code === 10) { this.ecrire("\n"); const l = this.ligne.trim(); this.ligne = ""; this.actif = false; this.executer(l); return true; }
    if (code === 8) { if (this.ligne.length) { this.ligne = this.ligne.slice(0, -1); this.ecrire("\b"); } return true; }
    if (code >= 32 && code < 127 && this.ligne.length < 78) { this.ligne += String.fromCharCode(code); this.ecrire(String.fromCharCode(code)); }
    return true;
  }
  // À chaque image : un programme lancé par le moniteur est-il fini ?
  surveiller() {
    if (!this.attend) return;
    const finis = this.attend.every((p) => p.state === "stopped" || p.state === "dead" || p.state === "faulty");
    const plante = this.attend.find((p) => p.state === "crashed");
    if (!finis && !plante) return;
    const a = this.arena();
    if (plante) { for (const p of this.attend) { p.state = "dead"; } this.ecrire(`\n[planté : ${(a.events.filter((e) => e.kind === "crash").at(-1) || {}).detail || "?"}]\n`); }
    else this.ecrire(`\n[fini en ${a.cycle - this.attend.depart} cycles]\n`);
    this.attend = null; this.sur({ type: "fin" }); this.invite();
  }
  executer(l) {
    const a = this.arena();
    let m;
    try {
      if (l === "") { /* rien */ }
      else if (l === "?") this.ecrire(["3000       une case     3000.3010  une plage", "3000: 5 7  des nombres  3000: SET r1 #5 ; STP", "3000R      lancer       L 3000     charger la disquette", "P 3000 4000  tuyau      D disquette   C efface"].join("\n") + "\n");
      else if (/^c$/i.test(l)) { for (let i = 0; i < 1000; i++) { a.cells[i] = 0; a.owner[i] = 0; } a.curseur = 0; }
      else if (/^d$/i.test(l)) this.ecrire(a.disquette ? `disquette « ${a.disquette.nom} » : ${a.disquette.mots.length} mots\n` : "pas de disquette dans le lecteur\n");
      else if ((m = l.match(/^l\s+(\d+)$/i))) {
        if (!a.disquette) this.ecrire("pas de disquette dans le lecteur\n");
        else if (a.capaciteLecteur && a.disquette.mots.length > a.capaciteLecteur) this.ecrire(`disquette trop grande : ${a.disquette.mots.length} mots, ce lecteur en lit ${a.capaciteLecteur} au plus\n`);
        else { const d = Number(m[1]); a.disquette.mots.forEach((w, k) => { const c = a.wrap(d + k); a.cells[c] = typeof w === "object" && w !== null ? { ...w } : w; a.owner[c] = 1; }); this.ecrire(`${a.disquette.mots.length} mots recopiés en ${d}\n`); this.sur({ type: "charge", adresse: d, disquette: a.disquette.nom }); }
      } else if ((m = l.match(/^(\d+)\s*r$/i)) || (m = l.match(/^r\s+(\d+)$/i))) {
        const base = Number(m[1]); const p = a.lancerA(base, { name: `programme @${base}` });
        this.attend = [p]; this.attend.depart = a.cycle; this.sur({ type: "lancement", adresses: [base] }); return;
      } else if ((m = l.match(/^p\s+(\d+)\s+(\d+)$/i))) {
        const x = Number(m[1]), y = Number(m[2]), file = [];
        const px = a.lancerA(x, { name: `X @${x}`, sortie: file }); const py = a.lancerA(y, { name: `Y @${y}`, entree: { file, source: px } });
        this.attend = [px, py]; this.attend.depart = a.cycle; this.sur({ type: "tuyau", adresses: [x, y] }); return;
      } else if ((m = l.match(/^(\d+)\.(\d+)$/))) {
        const d = Number(m[1]), f = Math.min(Number(m[2]), d + 63);
        for (let i = d; i <= f; i += 6) this.ecrire(`${i}: ` + Array.from({ length: Math.min(6, f - i + 1) }, (_, k) => texteMot(a.cells[a.wrap(i + k)])).join(" ") + "\n");
      } else if ((m = l.match(/^(\d+)$/))) { const d = Number(m[1]); this.ecrire(`${d}: ${texteMot(a.cells[a.wrap(d)])}\n`); }
      else if ((m = l.match(/^(\d+):\s*(.+)$/))) {
        let d = Number(m[1]); const mots = [];
        for (const tok of m[2].split(";").map((t) => t.trim()).filter(Boolean)) {
          if (/^-?\d+(\s+-?\d+)*$/.test(tok)) mots.push(...tok.split(/\s+/).map(Number));
          else mots.push(...imageProgramme(assemble(tok)));
        }
        for (const w of mots) { const c = a.wrap(d++); a.cells[c] = w; a.owner[c] = 1; }
        this.ecrire(`${mots.length} mot${mots.length > 1 ? "s" : ""} déposé${mots.length > 1 ? "s" : ""}\n`);
        this.sur({ type: "depot", adresse: Number(m[1]), mots: mots.length });
      } else this.ecrire("? (tape ? pour l'aide)\n");
    } catch (e) { this.ecrire((e instanceof AssembleError ? e.message : String(e)) + "\n"); }
    this.invite();
  }
}
