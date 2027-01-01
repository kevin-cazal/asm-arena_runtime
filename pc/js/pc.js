// La page « Monter le PC » : la machine 3D, le terminal (xterm.js) qui remplace l'écran quand la
// caméra s'est posée dessus, la mémoire, les étapes, la boutique ; le moniteur donné.
// Kevin, 26/12 : un seul écran, le montage se retrouve au rechargement et à la partie 2, le
// boîtier se pose seul, des infobulles, des icônes. Puis la page « PC Boutique et pièces » (tout
// en A) : des pièces de départ bridées, des crédits gagnés à chaque objectif atteint dans la
// machine, une boutique à trois paliers par pièce, la revente à moitié prix, le budget d'énergie
// du bloc d'alimentation (le BIOS refuse), la chaleur qui ralentit le processeur. Kevin, 1/1, page
// « PC Expérience » (tout en A) : la barre garde la consigne et le passager part en toast, des
// messages courts, les mots sur les boutons, l'achat machine allumée, la mémoire qui dit qu'elle
// attend l'allumage, le terminal à la hauteur du panneau, redémarrer qui plonge sur l'écran.
import { Arena, LIBRE } from "../../js/vm.js";
import { Ecran } from "../../js/ecran.js";
import { Spectacle } from "../../js/spectacle.js";
import { Machine3D, TYPES, MONTAGE } from "./machine3d.js";
import { Sons } from "./sons.js";
import { CREDITS } from "./modeles.js";
import { CATALOGUE, TYPES_PLATEAU, PRIMES, revente, palier, CHALEUR, facteurChaleur } from "./pieces.js";
import { Moniteur } from "./moniteur.js";
import { DISQUETTES } from "./disquettes.js";
import { R } from "../../js/reglages.js";
import { toast } from "../../js/juice.js";
import { iconifier, icone } from "../../js/icones.js";

const sons = new Sons();

const $ = (id) => document.getElementById(id);
const CLE_ETAT = "pc.etat";
let arena = null, allume = false, bloque = false, derniereImage = 0;
// Le jeu : les crédits, les primes déjà touchées, les boîtiers possédés, la température.
const jeu = { credits: 0, primes: [], boitiers: [0], temperature: 0 };
// La barre garde la consigne (ce qu'il y a à faire, en 70 caractères au plus : au-delà elle coupe,
// le texte complet est au survol) ; ce qui passe (un refus, une confirmation) va dans un toast de 3 s.
const message = (t, alerte = false) => { const m = $("message"); m.textContent = t; m.title = t; m.classList.toggle("alerte", alerte); };
const passager = (t, type = "info") => toast(t, type, 3000);
const etapeFaite = (id) => { const li = document.querySelector(`#etapes [data-etape="${id}"]`); if (li) { li.classList.add("fait"); li.classList.remove("courante"); } const suivante = document.querySelector("#etapes li:not(.fait)"); document.querySelectorAll("#etapes li.courante").forEach((l) => l.classList.remove("courante")); if (suivante) suivante.classList.add("courante"); if (window.AsmPc) etapesAuMur(); };
// Les étapes épinglées sur le tableau de liège de la scène.
const etapesAuMur = () => machine.etapesMur([...document.querySelectorAll("#etapes li")].map((l) => ({ texte: l.textContent.replace(/\s+/g, " ").trim(), fait: l.classList.contains("fait") })));
etapeFaite(null);

// La disposition : la machine à gauche (grande), la mémoire et la boutique en onglets à droite, les étapes dessous.
const dv = window["dockview-core"];
const TITRES = { machine: "La machine", memoire: "La mémoire", boutique: "La boutique", aide: "Les étapes" };
const api = dv.createDockview($("dock"), { theme: dv.themeDark, defaultRenderer: "always", disableFloatingGroups: true, defaultTabComponent: "onglet",
  createTabComponent: () => { const element = document.createElement("div"); element.className = "onglet"; return { element, init({ title }) { element.textContent = title; } }; },
  createComponent: ({ name }) => { const element = $("panneau-" + name); element.hidden = false; element.classList.add("dock"); return { element, init() {} }; } });
api.addPanel({ id: "machine", component: "machine", title: TITRES.machine });
api.addPanel({ id: "memoire", component: "memoire", title: TITRES.memoire, position: { referencePanel: "machine", direction: "right" }, initialWidth: Math.round(($("dock").clientWidth || 1200) * 0.34) });
api.addPanel({ id: "boutique", component: "boutique", title: TITRES.boutique, position: { referencePanel: "memoire", direction: "within" } });
api.addPanel({ id: "aide", component: "aide", title: TITRES.aide, position: { referencePanel: "memoire", direction: "below" }, initialHeight: Math.round(($("dock").clientHeight || 700) * 0.45) });
api.getPanel("memoire").api.setActive(); $("panneau-memoire").classList.add("eteinte");   // avant l'allumage : une phrase à la place de la grille (l01)
window.AsmPcDisposition = api;

// Le moniteur (donné) et le clavier : le moniteur quand il a la main, sinon la machine (getc).
const moniteur = new Moniteur(() => arena, (evt) => {
  if (evt.type === "depot") { etapeFaite("programme"); prime("depot"); }
  if (evt.type === "lancement") { etapeFaite("programme"); prime("lancement"); }
  if (evt.type === "charge") { prime("charge"); machine.clignoterLecteur(); sons.lecteur(); }
  if (evt.type === "tuyau") { etapeFaite("tuyau"); prime("tuyau"); }
});
// Le BIOS arrêté (pas de système, ou pas assez d'énergie) répond à chaque touche : le son de refus
// et sa dernière ligne réaffichée (au plus une fois par 0,8 s), sinon l'élève croit le clavier mort (m05).
let biosLigne = null, biosRappel = 0;
const touche = (code) => { if (!arena) return; if (moniteur.touche(code)) return; if (biosLigne) { sons.refus(); if (performance.now() - biosRappel > 800) { biosRappel = performance.now(); moniteur.ecrire(biosLigne); } return; } arena.touche(code); };
// L'écran texte dessiné hors champ : la texture du moniteur 3D.
const ecran = new Ecran({ cadre: $("ecran"), texte: $("ecran-texte"), tuiles: $("ecran-tuiles") }, () => arena);
const machine = new Machine3D($("scene3d"), $("ecran-texte"), surMachine);
for (const d of DISQUETTES) machine.disquette(d.nom, d.couleur, d.description);
const spectacle = new Spectacle({ canvas: $("grille"), zone: $("panneau-memoire"), terr: null, terrA: null, terrB: null, front: null, nA: null, nB: null, bandeau: $("bandeau"), etats: $("etats"), cycle: null }, { libre: true, noms: () => "la machine" });
spectacle.cols = LIBRE.COLONNES;

// Les specs de la machine montée (la pièce de départ quand rien n'est monté).
const spec = (type) => palier(type, machine.palier(type) ?? 0);
const wattsDemandes = () => ["cpu", "ram", "lecteur", "refroidissement"].reduce((s, t) => s + (machine.etat[t] ? spec(t).watts : 0), 0);
const wattsDisponibles = () => spec("alim").fournit;
const cyclesParSeconde = () => spec("cpu").cycles * facteurChaleur(jeu.temperature);

// Le terminal : xterm.js, 40 × 25 comme l'écran texte ; il reflète la mémoire de l'écran
// (cases 0 à 999) à chaque image, et ses touches vont au moniteur ou à la machine.
const term = new window.Terminal({ cols: LIBRE.TEXTE_COLS, rows: LIBRE.TEXTE_LIGNES, cursorBlink: true, scrollback: 0, fontFamily: "'IBM Plex Mono', ui-monospace, Menlo, monospace", fontSize: 18, lineHeight: 1.0, theme: { background: "#000000", foreground: "#f2f2f2", cursor: "#a7f070", selectionBackground: "#3d8bff66" } });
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
// Le terminal prend la hauteur du panneau (l02) : la police se calcule sur la place, avec la hauteur
// de cellule que xterm a mesurée (sinon ≈ 1,25 × la taille) ; une cellule fait ≈ 0,62 × taille de large.
function tailleTerminal() {
  const z = $("xterm"), w = z.clientWidth - 44, h = z.clientHeight - 44; if (w < 100 || h < 100) return;
  const dims = term._core && term._core._renderService && term._core._renderService.dimensions;
  const ratio = dims && dims.css && dims.css.cell && dims.css.cell.height > 0 && term.options.fontSize ? dims.css.cell.height / term.options.fontSize : 1.25;
  const taille = Math.max(10, Math.floor(Math.min(h / (LIBRE.TEXTE_LIGNES * ratio), w / (LIBRE.TEXTE_COLS * 0.62))));
  if (taille !== term.options.fontSize) { term.options.fontSize = taille; requestAnimationFrame(tailleTerminal); }   // la mesure suit : on vérifie une fois de plus
}
new ResizeObserver(tailleTerminal).observe($("xterm"));
function montrerTerminal() {
  $("terminal").hidden = false;
  if (!termOuvert) { termOuvert = true; term.open($("xterm")); miroir.fill(-1); curseurMiroir = -1; }
  tailleTerminal(); requestAnimationFrame(() => { $("terminal").classList.add("visible"); term.focus(); }); marquerVue("ecran");
}
function cacherTerminal() { const t = $("terminal"); t.classList.remove("visible"); setTimeout(() => { if (!t.classList.contains("visible")) t.hidden = true; }, 450); marquerVue("etabli"); }
// La vue en cours, marquée dans le groupe Établi · Carte · Écran.
const marquerVue = (nom) => { for (const v of ["etabli", "carte", "ecran"]) $("vue-" + v).classList.toggle("actif", v === nom); };

// L'infobulle : ce que le pointeur survole dans la 3D.
let pointeur = { x: 0, y: 0 };
$("scene3d").addEventListener("pointermove", (e) => { pointeur = { x: e.clientX, y: e.clientY }; placerInfobulle(); });
function placerInfobulle() { const b = $("infobulle"); if (b.hidden) return; const r = $("panneau-machine").getBoundingClientRect(); b.style.left = Math.min(pointeur.x - r.left + 14, r.width - b.offsetWidth - 8) + "px"; b.style.top = Math.min(pointeur.y - r.top + 14, r.height - b.offsetHeight - 8) + "px"; }

// Le nom d'une pièce : celui de son palier (« Processeur 300 », « Radiateur » ; un mot par chose, t01) ;
// une prise garde le sien. Les noms courts servent à la liste de ce qui manque.
const nomPiece = (t, k = 0) => TYPES[t].nom || palier(t, k).nom;
const COURT = { cpu: "processeur", refroidissement: "radiateur", ram: "barrette", lecteur: "lecteur", ecran: "prise de l'écran", clavier: "prise du clavier", alim: "bloc d'alimentation" };
const FEMININ = ["ram", "ecran", "clavier"];
// Après une pose : ce qui est fait, puis le geste suivant (la première pièce qui manque, dans l'ordre du montage).
const FAIT = { cpu: "Processeur en place.", refroidissement: "Radiateur posé.", ram: "Barrette en place.", lecteur: "Lecteur branché.", ecran: "Écran branché.", clavier: "Clavier branché.", alim: "Alimentation branchée." };
const PROCHAIN = { cpu: "Pose le processeur dans son support.", refroidissement: "Pose le radiateur sur le processeur.", ram: "Insère la barrette dans sa fente.", lecteur: "Branche la nappe du lecteur." };
function prochain() {
  const manque = MONTAGE.filter((t) => !machine.etat[t]);
  if (!manque.length) return machine.etat.boitierRetire ? "Tout est monté. Remets le boîtier, ou allume la machine." : "Tout est monté : le boîtier se referme. Allume la machine.";
  if (PROCHAIN[manque[0]]) return PROCHAIN[manque[0]];
  const noms = { ecran: "l'écran", clavier: "le clavier", alim: "l'alimentation" }, l = manque.filter((t) => noms[t]).map((t) => noms[t]);
  return `Branche ${l.length > 1 ? l.slice(0, -1).join(", ") + " et " + l.at(-1) : l[0]}.`;
}
function surMachine(evt) {
  if (evt.type === "survol") { const b = $("infobulle"); b.hidden = !evt.nom; if (evt.nom) { b.querySelector("b").textContent = evt.nom; b.querySelector("span").textContent = evt.detail || ""; placerInfobulle(); } }
  if (evt.type === "selection") sons.clic();
  if (evt.type === "choc") { if (evt.quoi === "boitier") sons.souffle(); else if (evt.quoi === "carton") sons.bruit(0.08, 500, 0.35, 1); else sons.enclenche(); }
  if (evt.type === "modeles") { for (const t of ["cpu", "ram", "lecteur"]) CATALOGUE[t].paliers.forEach((_, k) => { delete machine.vignettes[`${t}:${k}`]; delete vignettes[`${t}:${k}`]; }); preparerVignettes(); etapesAuMur(); }
  if (evt.type === "qualite") toast(`Machine lente (${Math.round(evt.ips)} images/s) : le bloom et les ombres sont coupés.`, "info", 4000);
  if (evt.type === "selection") message(`${nomPiece(evt.piece, evt.palier)} en main : clique ${TYPES[evt.piece].supportLe}.`);
  if (evt.type === "repose") { passager(`${nomPiece(evt.piece, evt.palier)} reposé${FEMININ.includes(evt.piece) ? "e" : ""} sur le plateau.`); message(prochain()); }
  if (evt.type === "refus") { passager(`Ça ne rentre pas : ${evt.raison}.`, "erreur"); sons.refus(); }
  if (evt.type === "chargement") { const c = $("chargement"); c.hidden = !!evt.fini; if (!evt.fini) { c.querySelector("span").textContent = `Chargement du décor… ${evt.n}/${evt.total}`; c.querySelector("i").style.width = Math.round((100 * evt.n) / evt.total) + "%"; } }
  if (evt.type === "pose") {
    const e = machine.etat;
    if (TYPES[evt.piece].etape !== "brancher") etapeFaite(TYPES[evt.piece].etape);
    if (e.ecran && e.clavier && e.alim) etapeFaite("brancher");
    if (evt.piece === "lecteur" && evt.palier >= 1) etapeFaite("boutique");
    const fait = evt.piece === "refroidissement" ? `${palier(evt.piece, evt.palier).nom} posé.` : FAIT[evt.piece];
    message(evt.remplacee !== null && evt.remplacee !== undefined ? `${palier(evt.piece, evt.palier).nom} monté${FEMININ.includes(evt.piece) ? "e" : ""} à la place de ${palier(evt.piece, evt.remplacee).nom.toLowerCase()}, qui retourne au plateau.` : `${fait} ${prochain()}`);
    sauver(); dessinerBoutique();
  }
  if (evt.type === "demontage") { sauver(); dessinerBoutique(); }
  if (evt.type === "boitier") { $("boitier").hidden = !machine.montee(); $("boitier").textContent = evt.pose ? "Retirer le boîtier" : "Remettre le boîtier"; iconifier($("boitier"), "boitier", $("boitier").textContent); sauver(); }
  if (evt.type === "insertion") {
    const d = DISQUETTES.find((d) => d.nom === evt.disquette); if (arena) arena.inserer(d); sons.lecteur(); sauver();
    // la disquette OS : le message donne le geste suivant (m03) ; les autres passent en toast
    if (d.systeme) message(allume ? "Disquette OS insérée. Redémarre : le petit bouton du boîtier." : "Disquette OS insérée. Allume la machine."); else passager(`Disquette « ${evt.disquette} » insérée.`);
  }
  if (evt.type === "ejection") { passager(`Disquette « ${evt.disquette} » éjectée.`); if (arena) arena.retirer(); sauver(); }
  if (evt.type === "bouton") { sons.bouton(); basculer(); }
  // redémarrer depuis l'établi : la caméra plonge sur l'écran comme à l'allumage (m04)
  if (evt.type === "reset") { if (allume) { redemarrer(); if (!machine.zoome) machine.zoomerEcran().then(montrerTerminal); } else basculer(); }
  if (evt.type === "ecran") { if (allume) machine.zoomerEcran().then(montrerTerminal); else passager("L'écran est éteint : allume la machine (le bouton rouge).", "erreur"); }
}

// ─── Les crédits : une prime à chaque objectif atteint, une seule fois ─────
function prime(cle) {
  if (jeu.primes.includes(cle) || !PRIMES[cle]) return;
  jeu.primes.push(cle); jeu.credits += PRIMES[cle].credits;
  toast(`+${PRIMES[cle].credits} crédits : ${PRIMES[cle].libelle}`, "succes", 3200); pluieDePieces(); sons.pieces();
  hud(); sauver(); dessinerBoutique();
}
function pluieDePieces() {
  const zone = $("panneau-machine");
  for (let i = 0; i < 14; i++) { const s = document.createElement("span"); s.className = "piece-or"; s.style.left = 10 + Math.random() * 80 + "%"; s.style.animationDelay = Math.random() * 0.5 + "s"; s.innerHTML = icone("credits"); zone.appendChild(s); setTimeout(() => s.remove(), 1900); }
}
let creditsAffiches = null;
function hud() {
  // le compteur de crédits tourne jusqu'au total au lieu de sauter
  if (creditsAffiches === null) creditsAffiches = jeu.credits;
  if (creditsAffiches !== jeu.credits) { const pas = Math.max(1, Math.ceil(Math.abs(jeu.credits - creditsAffiches) / 12)); creditsAffiches += Math.sign(jeu.credits - creditsAffiches) * pas; if (Math.abs(jeu.credits - creditsAffiches) < pas) creditsAffiches = jeu.credits; requestAnimationFrame(hud); }
  $("hud-credits").textContent = creditsAffiches;
  $("hud-vitesse").textContent = `${Math.round(cyclesParSeconde())} c/s`;
  const t = Math.round(jeu.temperature); $("hud-temp").textContent = `${t} °`; $("hud-temp").className = t > 90 ? "brulant" : t > 70 ? "chaud" : "";
}

// ─── La boutique : trois paliers par pièce, acheter, revendre ──────────────
const estPossede = (type, k) => (type === "boitier" ? jeu.boitiers.includes(k) : !!machine.pieces[`${type}:${k}`]);
function peutAcheter(type, k) {
  const p = palier(type, k);
  if (estPossede(type, k)) return "possédée";
  if (jeu.credits < p.prix) return `il manque ${p.prix - jeu.credits} crédits`;
  if (type !== "boitier" && machine.surLePlateau(type)) return "monte ou revends d'abord la pièce qui attend sur le plateau";
  return "";
}
function acheter(type, k) {
  const raison = peutAcheter(type, k); if (raison) { toast(`Pas d'achat : ${raison}.`, "erreur", 2600); return false; }
  jeu.credits -= palier(type, k).prix;
  if (type === "boitier") { jeu.boitiers.push(k); machine.appliquerBoitier(k); passager(`${palier(type, k).nom} : la machine change de boîtier.`, "succes"); }
  else {
    // l'achat se fait machine allumée ou non (s01) ; la pose, machine éteinte. Le message dit le geste (m06).
    envolerCarte(type, k); setTimeout(() => { machine.livrer(type, k); dessinerBoutique(); }, 450);
    const la = FEMININ.includes(type) ? "la" : "le", ancien = { cpu: "l'ancien processeur", ram: "l'ancienne barrette", lecteur: "l'ancien lecteur", alim: "l'ancien bloc", refroidissement: "le processeur" }[type];
    message(allume ? `${palier(type, k).nom} sur le plateau : éteins la machine pour ${la} monter.` : `${palier(type, k).nom} sur le plateau : clique-${la}, puis ${ancien}.`);
  }
  hud(); sauver(); dessinerBoutique(); return true;
}
// La carte achetée s'envole de la boutique vers la machine.
function envolerCarte(type, k) {
  const img = document.querySelector(`[data-carte="${type}:${k}"] img`), cible = $("panneau-machine"); if (!img || !cible) return;
  const r = img.getBoundingClientRect(), c = cible.getBoundingClientRect(), vol = img.cloneNode(); vol.className = "carte-vol";
  Object.assign(vol.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }); document.body.appendChild(vol);
  requestAnimationFrame(() => { vol.style.transform = `translate(${c.left + c.width * 0.25 - r.left}px, ${c.top + c.height * 0.5 - r.top}px) scale(0.2)`; vol.style.opacity = "0"; });
  setTimeout(() => vol.remove(), 800);
}
function peutRevendre(type, k) {
  if (!estPossede(type, k)) return "pas possédée";
  if (type === "boitier") return k === machine.etat.palierBoitier ? "c'est le boîtier de la machine" : "";
  const p = machine.pieces[`${type}:${k}`]; if (p.posee) return "elle est montée";
  if (!machine.etat[type]) return "c'est la seule pièce de ce type : monte-la";
  return "";
}
function revendre(type, k) {
  const raison = peutRevendre(type, k); if (raison) { toast(`Pas de revente : ${raison}.`, "erreur", 2600); return false; }
  const gain = revente(palier(type, k).prix); jeu.credits += gain;
  if (type === "boitier") jeu.boitiers = jeu.boitiers.filter((b) => b !== k); else machine.supprimerPiece(`${type}:${k}`);
  passager(`${palier(type, k).nom} revendu${FEMININ.includes(type) ? "e" : ""} : +${gain} crédits.`, "succes"); hud(); sauver(); dessinerBoutique(); return true;
}
function dessinerBoutique() {
  const dem = wattsDemandes(), disp = wattsDisponibles(), T = Math.round(jeu.temperature);
  $("b-credits").textContent = jeu.credits;
  $("b-energie").textContent = `${dem} W / ${disp} W`; $("b-energie-barre").style.width = Math.min(100, (dem / disp) * 100) + "%"; $("b-energie-barre").classList.toggle("trop", dem > disp);
  $("b-temp").textContent = `${T} °`; $("b-temp-barre").style.width = T + "%"; $("b-temp-barre").className = T > 90 ? "brulant" : T > 70 ? "chaud" : "";
  const html = [];
  for (const [type, c] of Object.entries(CATALOGUE)) {
    html.push(`<section class="rayon"><h3>${c.nom}</h3><div class="cartes">`);
    c.paliers.forEach((p, k) => {
      const montee = type === "boitier" ? machine.etat.palierBoitier === k : machine.palier(type) === k;
      const attente = type === "boitier" ? jeu.boitiers.includes(k) && !montee : !!machine.pieces[`${type}:${k}`] && !machine.pieces[`${type}:${k}`].posee;
      let pied = "", raison = "";
      if (montee) pied = `<span class="prix">${p.prix} cr.</span><span class="badge">en place</span>`;
      else if (attente) { const r = peutRevendre(type, k); pied = `<span class="prix">reprise ${revente(p.prix)} cr.</span><button type="button" data-revendre="${type}:${k}" ${r ? `disabled title="${r}"` : ""}>Revendre</button>`; if (r) raison = r; }
      else { const r = peutAcheter(type, k); pied = `<span class="prix">${p.prix} cr.</span><button type="button" data-acheter="${type}:${k}" ${r ? `disabled title="${r}"` : ""}>Acheter</button>`; if (r && r !== "possédée") raison = r; }
      const badges = [type === "alim" ? `fournit ${p.fournit} W` : p.watts ? `${p.watts} W` : "", type === "cpu" ? `chaleur ${p.chaleur}` : "", type === "refroidissement" ? `absorbe ${p.absorbe}` : ""].filter(Boolean).map((b) => `<span class="badge">${b}</span>`).join("");
      const ruban = montee ? "Montée" : attente ? (type === "boitier" ? "Possédé" : "Sur le plateau") : "";
      html.push(`<article class="carte palier-${k} ${montee ? "montee" : attente ? "plateau" : ""}" data-carte="${type}:${k}">${ruban ? `<span class="ruban">${ruban}</span>` : ""}<img src="${vignettes[`${type}:${k}`] || VIDE}" alt=""><div class="corps"><b>${p.nom}</b><span class="spec">${p.spec}</span><div class="badges">${badges}</div></div><footer>${pied}</footer>${raison ? `<small class="raison">${raison}</small>` : ""}</article>`);
    });
    html.push("</div></section>");
  }
  $("b-rayons").innerHTML = html.join("");
}
$("b-rayons").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const [type, k] = (b.dataset.acheter || b.dataset.revendre).split(":"); if (b.dataset.acheter) acheter(type, Number(k)); else revendre(type, Number(k)); });
// Les vignettes des pièces : rendues une par image après le chargement, puis la boutique se redessine.
const VIDE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='3' height='2'/%3E";
const vignettes = {};
function preparerVignettes() {
  const aFaire = []; for (const [type, c] of Object.entries(CATALOGUE)) c.paliers.forEach((_, k) => { if (!vignettes[`${type}:${k}`]) aFaire.push([type, k]); });
  if (!aFaire.length) return;
  const une = () => { const [type, k] = aFaire.shift(); try { vignettes[`${type}:${k}`] = machine.vignette(type, k); } catch { vignettes[`${type}:${k}`] = VIDE; } if (aFaire.length) requestAnimationFrame(une); else dessinerBoutique(); };
  requestAnimationFrame(une);
}
preparerVignettes();

// ─── L'état sauvé : la machine (pièces, boîtier, disquette) et le jeu ──────
function sauver() { try { localStorage.setItem(CLE_ETAT, JSON.stringify({ machine: machine.exporter(), jeu })); } catch { /* rien */ } }
function restaurer(etat) {
  machine.restaurer(etat && etat.machine);
  if (etat && etat.jeu) Object.assign(jeu, etat.jeu);
  for (const t of ["cpu", "ram", "lecteur"]) if (machine.etat[t]) etapeFaite(t);
  if (machine.etat.refroidissement) etapeFaite("radiateur");
  if (machine.etat.ecran && machine.etat.clavier && machine.etat.alim) etapeFaite("brancher");
  if ((machine.palier("lecteur") ?? 0) >= 1) etapeFaite("boutique");
  if (machine.montee()) { $("boitier").hidden = false; $("boitier").textContent = machine.etat.boitier ? "Retirer le boîtier" : "Remettre le boîtier"; iconifier($("boitier"), "boitier", $("boitier").textContent); message("La machine est montée. Allume-la : le bouton rouge, ou « Allumer »."); }
  hud(); dessinerBoutique();
}
let etatSauve = null; try { etatSauve = JSON.parse(localStorage.getItem(CLE_ETAT) || "null"); } catch { /* rien */ }
restaurer(etatSauve);

// ─── Allumer, éteindre, redémarrer ─────────────────────────────────────────
// Allumer : la caméra plonge sur l'écran pendant le BIOS, puis le terminal prend la place.
// Éteindre : tout s'arrête, la caméra revient à l'établi. Redémarrer : le BIOS repart.
function basculer() { if (allume) eteindre(); else allumer(); }
function allumer() {
  const manque = MONTAGE.filter((t) => !machine.etat[t]).map((t) => COURT[t]);
  if (manque.length) { message(`Il manque : ${manque.join(", ")}.`, true); return; }
  if (machine.selection) machine.reposer();
  machine.allumer(true); allume = true; boutonAllumer(); $("panneau-memoire").classList.remove("eteinte"); api.getPanel("memoire").api.setActive(); demarrer();
  machine.zoomerEcran().then(montrerTerminal);
}
function eteindre() {
  allume = false; bloque = false; arena = null; machine.allumer(false); boutonAllumer(); cacherTerminal(); machine.revenir();
  $("panneau-memoire").classList.add("eteinte"); message("Machine éteinte : change des pièces, ou rallume-la."); dessinerBoutique();
}
function redemarrer() { demarrer(); passager("La machine redémarre."); }
function demarrer() {
  const e = machine.etat, cpu = spec("cpu"), ram = spec("ram"), lect = spec("lecteur");
  bloque = false; biosLigne = null;
  arena = new Arena({ libre: true, memorySize: ram.cases, columns: LIBRE.COLONNES, cycles: Infinity, seed: 1 });
  arena.capaciteLecteur = lect.mots;
  if (e.disquette) arena.inserer(DISQUETTES.find((d) => d.nom === e.disquette));
  spectacle.attacher(() => arena); miroir.fill(-1); curseurMiroir = -1; if (termOuvert) term.reset();
  const os = e.disquette && DISQUETTES.find((d) => d.nom === e.disquette).systeme;
  const dem = wattsDemandes(), disp = wattsDisponibles(), energieOk = dem <= disp;
  const lignes = ["TERRITOIRE BIOS 1.0", `processeur ... ${cpu.cycles} cycles/s`, `memoire ...... ${ram.cases} mots`, `lecteur ...... ${lect.mots} mots`];
  if (energieOk) lignes.push(`alimentation . ${dem} W / ${disp} W ok`, `disquette .... ${e.disquette ? e.disquette : "aucune"}`, "", os ? "systeme charge." : "pas de systeme : insere la disquette OS", os ? "" : "puis redemarre.");
  else lignes.push(`alimentation insuffisante :`, `${dem} W demandes, ${disp} W disponibles.`, "eteins, change le bloc ou les pieces.");
  let i = 0; const a = arena;
  sons.bip();
  const t = setInterval(() => {
    if (arena !== a) { clearInterval(t); return; }
    moniteur.ecrire(lignes[i] + "\n");
    if (++i < lignes.length) return;
    clearInterval(t);
    if (!energieOk) { bloque = true; biosLigne = "eteins, change le bloc ou les pieces.\n"; message(`${dem} W demandés, ${disp} W fournis : éteins, change le bloc (boutique).`, true); return; }
    prime("allume"); etapeFaite("allume");
    if (os) { etapeFaite("os"); moniteur.demarrer(); prime("moniteur"); message("Le moniteur répond : tape ? puis Entrée."); }
    else { biosLigne = "pas de systeme : insere la disquette OS\npuis redemarre.\n"; message("Pas de système. Va à l'établi, insère la disquette OS, puis redémarre.", true); }
  }, 300);
  dessinerBoutique();
}
// Un bouton avec son icône et son mot (l03 : les mots des messages se retrouvent sur les boutons).
const etiqueter = (b, nom, libelle) => { b.innerHTML = `${icone(nom)}<span>${libelle}</span>`; b.title = libelle; b.setAttribute("aria-label", libelle); b.classList.remove("icone-seule"); b.classList.add("icone-texte"); };
function boutonAllumer() { const b = $("allumer"); etiqueter(b, "alimentation", allume ? "Éteindre" : "Allumer"); b.classList.toggle("primaire", !allume); }
$("allumer").addEventListener("click", basculer); boutonAllumer();
iconifier($("ejecter"), "ejecter", "Éjecter la disquette"); $("ejecter").addEventListener("click", () => machine.ejecter());
$("boitier").addEventListener("click", () => { if (machine.etat.boitier) machine.retirerBoitier(); else machine.remettreBoitier(); });
etiqueter($("t-etabli"), "etabli", "Établi"); $("t-etabli").addEventListener("click", () => { cacherTerminal(); machine.revenir(); });
etiqueter($("t-reset"), "reinitialiser", "Redémarrer"); $("t-reset").addEventListener("click", () => { redemarrer(); term.focus(); });   // le clavier reste au terminal
etiqueter($("t-eteindre"), "alimentation", "Éteindre"); $("t-eteindre").addEventListener("click", eteindre);
$("vue-etabli").addEventListener("click", () => { if (machine.zoome) { cacherTerminal(); machine.revenir(); } else machine.vue("etabli"); marquerVue("etabli"); });
$("vue-carte").addEventListener("click", () => { if (machine.zoome) { cacherTerminal(); machine.revenir().then(() => machine.vue("carte")); } else machine.vue("carte"); marquerVue("carte"); });
$("vue-ecran").addEventListener("click", () => { if (allume) machine.zoomerEcran().then(montrerTerminal); else passager("L'écran est éteint : allume la machine (le bouton rouge).", "erreur"); });
marquerVue("etabli");
// Échap repose la pièce en main (g02) ; le clic droit sur la scène aussi (dans machine3d.js).
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && machine.selection) { machine.reposer(); e.preventDefault(); } });
const boutonMuet = () => iconifier($("muet"), sons.muet ? "sonCoupe" : "son", sons.muet ? "Son coupé" : "Son"); boutonMuet(); $("muet").addEventListener("click", () => { sons.basculerMuet(); boutonMuet(); });
$("credits-liste").innerHTML = CREDITS.map(([, titre, auteur, lic, url]) => `<li><b>${titre}</b> par ${auteur}, ${lic}${lic.startsWith("CC-BY") ? ` (<a href="${url}" target="_blank" rel="noopener">poly.pizza</a>)` : ""}</li>`).join("");
$("credits-bouton").addEventListener("click", () => $("credits").showModal());
etapesAuMur();

// La plateforme dit quelle étape est ouverte : à partir de la partie 2 la machine arrive montée ;
// l'étape de la boutique garantit les crédits gagnés en partie 2.
function suivreEtape(step, params = {}) {
  const reglages = Object.assign({}, (params.steps || {})["*"] || {}, (params.steps || {})[step && step.name] || {});
  if (reglages.monte && !machine.montee()) { machine.monterTout(); restaurer({ machine: machine.exporter(), jeu }); sauver(); }
  if (reglages.credits && jeu.credits < reglages.credits && !jeu.primes.length) { jeu.credits = reglages.credits; hud(); sauver(); dessinerBoutique(); }
}

// La boucle : la machine avance à la vitesse du processeur (moins quand il chauffe), une image
// toutes les 1/30 s, l'écran, le terminal et la 3D se redessinent ; la température évolue.
let acc = 0, t0 = performance.now(), dernierHud = 0;
(function boucle(t) {
  const dt = Math.min(0.1, (t - t0) / 1000);
  if (allume && arena) {
    if (!bloque) {   // bloquée par le BIOS (énergie), la machine n'avance plus mais l'écran se redessine
      if (t - derniereImage >= 1000 / R.moteur.imagesParSeconde) { derniereImage = t; arena.image(); }
      acc += dt * cyclesParSeconde(); const n = Math.min(2000, Math.floor(acc)); acc -= n;
      for (let i = 0; i < n; i++) arena.step();
      moniteur.surveiller();
      // la chaleur : le processeur chauffe selon sa charge, le refroidissement absorbe
      const charge = arena.procs.some((p) => p.state === "running") ? 1 : CHALEUR.chargeRepos;
      jeu.temperature = Math.max(0, Math.min(100, jeu.temperature + (spec("cpu").chaleur * charge - spec("refroidissement").absorbe) * CHALEUR.vitesse * dt));
    }
    ecran.dessiner(); refleter(); spectacle.reagir(); spectacle.dessiner();
  }
  if (!(allume && arena && !bloque) && jeu.temperature > 0) jeu.temperature = Math.max(0, jeu.temperature - CHALEUR.vitesse * dt);
  machine.temperature = jeu.temperature;
  if (t - dernierHud > 250) { dernierHud = t; hud(); if (!$("panneau-boutique").hidden) { $("b-temp").textContent = `${Math.round(jeu.temperature)} °`; } sons.ventilateur(allume && !bloque ? 0.15 + jeu.temperature / 100 : 0); }
  t0 = t;
  if (!$("terminal").classList.contains("visible") || machine.vol || machine.anims.length) machine.rendre();   // sous le terminal, la 3D ne se redessine pas
  requestAnimationFrame(boucle);
})(performance.now());
window.AsmPc = { get sons() { return sons; }, get arena() { return arena; }, get machine() { return machine; }, get moniteur() { return moniteur; }, get terminal() { return term; }, suivreEtape, get allume() { return allume; }, get bloque() { return bloque; }, jeu, acheter, revendre, spec, wattsDemandes, wattsDisponibles, cyclesParSeconde, redessinerBoutique: dessinerBoutique };   // pour les tests et l'adaptateur
