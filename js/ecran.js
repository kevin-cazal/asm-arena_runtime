// L'écran du mode libre : l'écran texte (40 × 25 caractères, police 8 × 8 intégrée) et
// l'écran de tuiles (32 × 24 tuiles, 16 couleurs), dessinés depuis la mémoire de l'arène ;
// le clavier, qui écrit dans la mémoire tant que l'écran a le focus.
import { LIBRE, BITS_TOUCHES } from "./vm.js";
import { POLICE } from "./police.js";

// Les 16 couleurs des tuiles (0 = noir … 15), valeur & 15.
export const PALETTE = ["#000000", "#1d2b53", "#7e2553", "#008751", "#ab5236", "#5f574f", "#c2c3c7", "#fff1e8",
                        "#ff004d", "#ffa300", "#ffec27", "#00e436", "#29adff", "#83769c", "#ff77a8", "#ffccaa"];
export const NOMS_COULEURS = ["noir", "bleu nuit", "prune", "vert foncé", "brun", "gris foncé", "gris clair", "blanc",
                              "rouge", "orange", "jaune", "vert", "bleu", "lavande", "rose", "pêche"];

export class Ecran {
  // el : { cadre (reçoit le clavier), texte (canvas 320 × 200), tuiles (canvas 256 × 192) }
  // arena : une fonction qui rend l'arène en cours (elle change à chaque réinitialisation).
  constructor(el, arena) {
    this.el = el; this.arena = arena;
    this.tenues = 0; this.clignote = 0;
    this.txt = el.texte.getContext("2d"); this.tui = el.tuiles.getContext("2d");
    this.image = this.txt.createImageData(el.texte.width, el.texte.height);
    this.installerClavier();
  }

  dessiner() {
    const a = this.arena(); if (!a) return;
    this.dessinerTexte(a); this.dessinerTuiles(a);
  }

  dessinerTexte(a) {
    const L = LIBRE, W = this.el.texte.width, d = this.image.data;
    d.fill(0);
    for (let i = 3; i < d.length; i += 4) d[i] = 255;
    const curseurVisible = a.saisie && !a.saisie.fini && (Math.floor(performance.now() / 400) % 2 === 0);
    for (let i = 0; i < L.TEXTE_COLS * L.TEXTE_LIGNES; i++) {
      let v = a.cells[L.TEXTE + i];
      const curseur = curseurVisible && i === a.curseur;
      if (typeof v !== "number") v = 127;                        // un mot de code : une case pleine
      if (v === 0 && !curseur) continue;
      const g = v >= 32 && v <= 126 ? POLICE[v - 32] : null;
      const x0 = (i % L.TEXTE_COLS) * 8, y0 = Math.floor(i / L.TEXTE_COLS) * 8;
      for (let y = 0; y < 8; y++) {
        const bits = curseur ? (y >= 6 ? 0xff : 0) : g ? g[y] : 0xff;
        for (let x = 0; x < 8; x++) {
          if (!(bits & (0x80 >> x))) continue;
          const k = ((y0 + y) * W + x0 + x) * 4;
          d[k] = 242; d[k + 1] = 242; d[k + 2] = 242;
        }
      }
    }
    this.txt.putImageData(this.image, 0, 0);
  }

  dessinerTuiles(a) {
    const L = LIBRE, c = this.tui, w = this.el.tuiles.width / L.TUILES_COLS, h = this.el.tuiles.height / L.TUILES_LIGNES;
    for (let i = 0; i < L.TUILES_COLS * L.TUILES_LIGNES; i++) {
      const v = a.cells[L.TUILES + i];
      c.fillStyle = PALETTE[(typeof v === "number" ? v : 0) & 15];
      c.fillRect((i % L.TUILES_COLS) * w, Math.floor(i / L.TUILES_COLS) * h, w, h);
    }
  }

  // Le clavier : l'écran prend le focus au clic ; les flèches et l'espace sont les touches
  // tenues (TOUCHES), les autres touches tapées vont à CLAVIER (ou à la saisie d'un nombre).
  installerClavier() {
    const cadre = this.el.cadre;
    cadre.tabIndex = 0;
    const bit = (e) => ({ ArrowUp: BITS_TOUCHES.haut, ArrowDown: BITS_TOUCHES.bas, ArrowLeft: BITS_TOUCHES.gauche, ArrowRight: BITS_TOUCHES.droite, " ": BITS_TOUCHES.espace })[e.key] || 0;
    cadre.addEventListener("keydown", (e) => {
      const a = this.arena(); if (!a) return;
      const b = bit(e);
      if (b) { e.preventDefault(); if (!e.repeat) { this.tenues |= b; a.tenues(this.tenues); } if (e.key === " " && !e.repeat) a.touche(32); return; }
      if (e.key === "Enter") { e.preventDefault(); a.touche(10); }
      else if (e.key === "Backspace") { e.preventDefault(); a.touche(8); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); a.touche(e.key.charCodeAt(0)); }
    });
    cadre.addEventListener("keyup", (e) => { const b = bit(e); if (b) { this.tenues &= ~b; const a = this.arena(); if (a) a.tenues(this.tenues); } });
    cadre.addEventListener("blur", () => { this.tenues = 0; const a = this.arena(); if (a) a.tenues(0); });
  }
}
