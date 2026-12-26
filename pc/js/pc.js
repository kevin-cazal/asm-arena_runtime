// La page « Monter le PC » : la machine 3D, le terminal (xterm.js) qui remplace l'écran quand la
// caméra s'est posée dessus, la mémoire, les étapes ; le moniteur donné. Kevin, 26/12 : un seul
// écran (le moniteur 3D, puis le terminal en grand), le montage se retrouve au rechargement et à
// la partie 2, le boîtier se pose seul, des infobulles, des icônes.
import { Arena, LIBRE } from "../../js/vm.js";
import { Ecran } from "../../js/ecran.js";
import { Spectacle } from "../../js/spectacle.js";
import { Machine3D, PIECES } from "./machine3d.js";
import { Moniteur } from "./moniteur.js";
import { DISQUETTES } from "./disquettes.js";
import { R } from "../../js/reglages.js";
import { toast } from "../../js/juice.js";
import { iconifier } from "../../js/icones.js";

const $ = (id) => document.getElementById(id);
const CLE_ETAT = "pc.etat";
let arena = null, allume = false, derniereImage = 0;
const message = (t, alerte = false) => { $("message").textContent = t; $("message").classList.toggle("alerte", alerte); };
const etapeFaite = (id) => { const li = document.querySelector(`#etapes [data-etape="${id}"]`); if (li) { li.classList.add("fait"); li.classList.remove("courante"); } const suivante = document.querySelector("#etapes li:not(.fait)"); document.querySelectorAll("#etapes li.courante").forEach((l) => l.classList.remove("courante")); if (suivante) suivante.classList.add("courante"); };
etapeFaite(null);

// La disposition : la machine à gauche (grande), la mémoire et les étapes à droite.
const dv = window["dockview-core"];
const TITRES = { machine: "La machine", memoire: "La mémoire", aide: "Les étapes" };
const api = dv.createDockview($("dock"), { theme: dv.themeDark, defaultRenderer: "always", disableFloatingGroups: true, defaultTabComponent: "onglet",
  createTabComponent: () => { const element = document.createElement("div"); element.className = "onglet"; return { element, init({ title }) { element.textContent = title; } }; },
  createComponent: ({ name }) => { const element = $("panneau-" + name); element.hidden = false; element.classList.add("dock"); return { element, init() {} }; } });
api.addPanel({ id: "machine", component: "machine", title: TITRES.machine });
api.addPanel({ id: "memoire", component: "memoire", title: TITRES.memoire, position: { referencePanel: "machine", direction: "right" }, initialWidth: Math.round(($("dock").clientWidth || 1200) * 0.34) });
api.addPanel({ id: "aide", component: "aide", title: TITRES.aide, position: { referencePanel: "memoire", direction: "below" }, initialHeight: Math.round(($("dock").clientHeight || 700) * 0.45) });
window.AsmPcDisposition = api;

// Le moniteur (donné) et le clavier : le moniteur quand il a la main, sinon la machine (getc).
const moniteur = new Moniteur(() => arena, (evt) => { if (evt.type === "depot" || evt.type === "lancement") etapeFaite("programme"); if (evt.type === "tuyau") etapeFaite("tuyau"); });
const touche = (code) => { if (!arena) return; if (!moniteur.touche(code)) arena.touche(code); };
// L'écran texte dessiné hors champ : la texture du moniteur 3D.
const ecran = new Ecran({ cadre: $("ecran"), texte: $("ecran-texte"), tuiles: $("ecran-tuiles") }, () => arena);
const machine = new Machine3D($("scene3d"), $("ecran-texte"), surMachine);
for (const d of DISQUETTES) machine.disquette(d.nom, d.couleur, d.description);
const spectacle = new Spectacle({ canvas: $("grille"), zone: $("panneau-memoire"), terr: null, terrA: null, terrB: null, front: null, nA: null, nB: null, bandeau: $("bandeau"), etats: $("etats"), cycle: null }, { libre: true, noms: () => "la machine" });
spectacle.cols = LIBRE.COLONNES;

// Le terminal : xterm.js, 40 × 25 comme l'écran texte ; il reflète la mémoire de l'écran
// (cases 0 à 999) à chaque image, et ses touches vont au moniteur ou à la machine.
const term = new window.Terminal({ cols: LIBRE.TEXTE_COLS, rows: LIBRE.TEXTE_LIGNES, cursorBlink: true, scrollback: 0, fontFamily: "'IBM Plex Mono', ui-monospace, Menlo, monospace", fontSize: 18, lineHeight: 1.1, theme: { background: "#000000", foreground: "#f2f2f2", cursor: "#a7f070", selectionBackground: "#3d8bff66" } });
let termOuvert = false;   // xterm mesure sa police à l'ouverture : on l'ouvre quand le panneau est visible
term.onData((data) => { for (let i = 0; i < data.length; i++) { const ch = data[i]; if (ch === "\x1b") { while (i + 1 < data.length && !/[A-Za-z~]/.test(data[i + 1])) i++; i++; continue; } if (ch === "\r") touche(10); else if (ch === "\x7f") touche(8); else if (ch >= " " && ch <= "~") touche(ch.charCodeAt(0)); } });
const miroir = new Array(LIBRE.TEXTE_COLS * LIBRE.TEXTE_LIGNES).fill(-1); let curseurMiroir = -1;
function refleter() {
  if (!arena) return;
  const cols = LIBRE.TEXTE_COLS; let s = "";
  for (let i = 0; i < miroir.length; i++) {
    const v = arena.cells[LIBRE.TEXTE + i], code = typeof v !== "number" ? 127 : v;
    if (code === miroir[i]) continue;
    miroir[i] = code; s += `\x1b[${Math.floor(i / cols) + 1};${(i % cols) + 1}H${code === 0 ? " " : code >= 32 && code <= 126 ? String.fromCharCode(code) : "█"}`;
  }
  if (s || arena.curseur !== curseurMiroir) { curseurMiroir = arena.curseur; term.write(s + `\x1b[${Math.floor(arena.curseur / cols) + 1};${(arena.curseur % cols) + 1}H`); }
}
function tailleTerminal() {
  const z = $("xterm"), w = z.clientWidth - 48, h = z.clientHeight - 48; if (w < 100 || h < 100) return;
  // une cellule fait environ 0,6 × taille en largeur et 1,3 × taille × interligne en hauteur
  term.options.fontSize = Math.max(10, Math.floor(Math.min(h / (LIBRE.TEXTE_LIGNES * 1.1 * 1.32), w / (LIBRE.TEXTE_COLS * 0.6 * 1.05))));
}
new ResizeObserver(tailleTerminal).observe($("xterm"));
function montrerTerminal() {
  $("terminal").hidden = false;
  if (!termOuvert) { termOuvert = true; term.open($("xterm")); miroir.fill(-1); curseurMiroir = -1; }
  tailleTerminal(); requestAnimationFrame(() => { $("terminal").classList.add("visible"); term.focus(); });
}
function cacherTerminal() { const t = $("terminal"); t.classList.remove("visible"); setTimeout(() => { if (!t.classList.contains("visible")) t.hidden = true; }, 450); }

// L'infobulle : ce que le pointeur survole dans la 3D.
let pointeur = { x: 0, y: 0 };
$("scene3d").addEventListener("pointermove", (e) => { pointeur = { x: e.clientX, y: e.clientY }; placerInfobulle(); });
function placerInfobulle() { const b = $("infobulle"); if (b.hidden) return; const r = $("panneau-machine").getBoundingClientRect(); b.style.left = Math.min(pointeur.x - r.left + 14, r.width - b.offsetWidth - 8) + "px"; b.style.top = Math.min(pointeur.y - r.top + 14, r.height - b.offsetHeight - 8) + "px"; }

const nomPiece = (p) => PIECES[p].nom;
function surMachine(evt) {
  if (evt.type === "survol") { const b = $("infobulle"); b.hidden = !evt.nom; if (evt.nom) { b.querySelector("b").textContent = evt.nom; b.querySelector("span").textContent = evt.detail || ""; placerInfobulle(); } }
  if (evt.type === "selection") message(`${nomPiece(evt.piece)} en main. Tourne-le (R) jusqu'à ce que le détrompeur soit en face, puis clique ${PIECES[evt.piece].support.toLowerCase()}.`);
  if (evt.type === "rotation") message(`${nomPiece(evt.piece)} : ${evt.rotation === 0 ? "le détrompeur est en face, clique " + PIECES[evt.piece].support.toLowerCase() : "pas encore en face, tourne encore"}.`);
  if (evt.type === "refus") { message(`Ça ne rentre pas : ${evt.raison}.`, true); toast(`Ça ne rentre pas : ${evt.raison}.`, "erreur", 2600); }
  if (evt.type === "pose") {
    const e = machine.etat;
    if (e.ecran && e.clavier && e.alim) etapeFaite("brancher"); else if (PIECES[evt.piece].etape !== "brancher") etapeFaite(evt.piece);
    message({ cpu: "Le processeur est en place : il exécutera une instruction par cycle. Au tour de la barrette.", ram: "La mémoire est en place : 8192 cases, vides à l'allumage. Au tour du lecteur.", lecteur: "Le lecteur est branché. Branche l'écran, le clavier et le bloc d'alimentation.", ecran: "L'écran est branché : la machine pourra afficher.", clavier: "Le clavier est branché : la machine pourra lire ce que tu tapes.", alim: "Le bloc d'alimentation est branché." }[evt.piece] + (machine.montee() ? " Tout est monté : le boîtier se referme. Allume la machine." : ""));
    sauver();
  }
  if (evt.type === "boitier") { $("boitier").hidden = !machine.montee(); $("boitier").textContent = evt.pose ? "Retirer le boîtier" : "Remettre le boîtier"; iconifier($("boitier"), "boitier", $("boitier").textContent); sauver(); }
  if (evt.type === "insertion") { message(`Disquette « ${evt.disquette} » insérée.`); if (arena) arena.inserer(DISQUETTES.find((d) => d.nom === evt.disquette)); sauver(); }
  if (evt.type === "ejection") { message(`Disquette « ${evt.disquette} » éjectée.`); if (arena) arena.retirer(); sauver(); }
  if (evt.type === "bouton") basculer();
  if (evt.type === "reset") { if (allume) redemarrer(); else basculer(); }
  if (evt.type === "ecran") { if (allume) machine.zoomerEcran().then(montrerTerminal); else message("L'écran est éteint : allume la machine (le bouton rouge).", true); }
}

// L'état sauvé : les pièces posées, le boîtier, la disquette ; relu au chargement.
function sauver() { try { localStorage.setItem(CLE_ETAT, JSON.stringify(machine.exporter())); } catch { /* rien */ } }
function restaurer(etat) {
  machine.restaurer(etat);
  for (const n of ["cpu", "ram", "lecteur"]) if (machine.etat[n]) etapeFaite(n);
  if (machine.etat.ecran && machine.etat.clavier && machine.etat.alim) etapeFaite("brancher");
  if (machine.montee()) { $("boitier").hidden = false; $("boitier").textContent = machine.etat.boitier ? "Retirer le boîtier" : "Remettre le boîtier"; iconifier($("boitier"), "boitier", $("boitier").textContent); message("La machine est montée. Allume-la : le bouton rouge, ou « Allumer »."); }
}
try { restaurer(JSON.parse(localStorage.getItem(CLE_ETAT) || "null")); } catch { /* rien */ }

// Allumer : la caméra plonge sur l'écran pendant le BIOS, puis le terminal prend la place.
// Éteindre : tout s'arrête, la caméra revient à l'établi. Redémarrer : le BIOS repart.
function basculer() { if (allume) eteindre(); else allumer(); }
function allumer() {
  const e = machine.etat;
  const manque = Object.keys(PIECES).filter((n) => !e[n]).map((n) => nomPiece(n).toLowerCase());
  if (manque.length) { message(`Rien ne s'allume : il manque ${manque.join(", ")}.`, true); return; }
  demarrer(); machine.allumer(true); allume = true; etapeFaite("allume"); boutonAllumer();
  machine.zoomerEcran().then(montrerTerminal);
}
function eteindre() {
  allume = false; arena = null; machine.allumer(false); boutonAllumer(); cacherTerminal(); machine.revenir();
  message("La machine est éteinte.");
}
function redemarrer() { demarrer(); message("La machine redémarre."); }
function demarrer() {
  const e = machine.etat;
  arena = new Arena({ libre: true, memorySize: LIBRE.TAILLE, columns: LIBRE.COLONNES, cycles: Infinity, seed: 1 });
  if (e.disquette) arena.inserer(DISQUETTES.find((d) => d.nom === e.disquette));
  spectacle.attacher(() => arena); miroir.fill(-1); curseurMiroir = -1; if (termOuvert) term.reset();
  const os = e.disquette && DISQUETTES.find((d) => d.nom === e.disquette).systeme;
  const lignes = ["TERRITOIRE BIOS 1.0", "processeur ... ok", "memoire ...... 8192 mots", `disquette .... ${e.disquette ? e.disquette : "aucune"}`, "", os ? "systeme charge." : "pas de systeme : insere la disquette OS", os ? "" : "puis redemarre."];
  let i = 0; const a = arena;
  const t = setInterval(() => { if (arena !== a) { clearInterval(t); return; } moniteur.ecrire(lignes[i] + "\n"); if (++i >= lignes.length) { clearInterval(t); if (os) { etapeFaite("os"); moniteur.demarrer(); message("Le moniteur répond : tape ? puis Entrée."); } else message("Le BIOS n'a pas trouvé de système. « Voir l'établi », insère la disquette OS, puis « Redémarrer ».", true); } }, 300);
}
function boutonAllumer() { const b = $("allumer"); b.textContent = allume ? "Éteindre" : "Allumer"; iconifier(b, "alimentation", b.textContent); b.classList.toggle("primaire", !allume); }
$("allumer").addEventListener("click", basculer); boutonAllumer();
iconifier($("tourner"), "tourner", "Tourner la pièce (R)"); $("tourner").addEventListener("click", () => machine.tourner());
iconifier($("ejecter"), "ejecter", "Éjecter la disquette"); $("ejecter").addEventListener("click", () => machine.ejecter());
$("boitier").addEventListener("click", () => { if (machine.etat.boitier) machine.retirerBoitier(); else machine.remettreBoitier(); });
iconifier($("t-etabli"), "etabli", "Voir l'établi"); $("t-etabli").addEventListener("click", () => { cacherTerminal(); machine.revenir(); });
iconifier($("t-reset"), "reinitialiser", "Redémarrer"); $("t-reset").addEventListener("click", () => { redemarrer(); term.focus(); });   // le clavier reste au terminal
iconifier($("t-eteindre"), "alimentation", "Éteindre"); $("t-eteindre").addEventListener("click", eteindre);
document.addEventListener("keydown", (e) => { if (e.key.toLowerCase() === "r" && !e.target.closest("#terminal") && e.target.tagName !== "INPUT" && e.target.tagName !== "TEXTAREA") machine.tourner(); });

// La plateforme dit quelle étape est ouverte : à partir de la partie 2 la machine arrive montée.
function suivreEtape(step, params = {}) {
  const reglages = Object.assign({}, (params.steps || {})["*"] || {}, (params.steps || {})[step && step.name] || {});
  if (reglages.monte && !machine.montee()) { machine.monterTout(); restaurer(machine.exporter()); sauver(); }
}

// La boucle : la machine avance (3000 cycles par seconde), une image toutes les 1/30 s, l'écran,
// le terminal et la 3D se redessinent.
let acc = 0, t0 = performance.now();
(function boucle(t) {
  if (allume && arena) {
    if (t - derniereImage >= 1000 / R.moteur.imagesParSeconde) { derniereImage = t; arena.image(); }
    acc += ((t - t0) / 1000) * 3000; const n = Math.min(2000, Math.floor(acc)); acc -= n;
    for (let i = 0; i < n; i++) arena.step();
    moniteur.surveiller();
    ecran.dessiner(); refleter(); spectacle.reagir(); spectacle.dessiner();
  }
  t0 = t;
  if (!$("terminal").classList.contains("visible") || machine.vol || machine.anims.length) machine.rendre();   // sous le terminal, la 3D ne se redessine pas
  requestAnimationFrame(boucle);
})(performance.now());
window.AsmPc = { get arena() { return arena; }, get machine() { return machine; }, get moniteur() { return moniteur; }, get terminal() { return term; }, suivreEtape, get allume() { return allume; } };   // pour les tests et l'adaptateur
