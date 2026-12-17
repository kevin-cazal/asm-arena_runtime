// La page « Monter le PC » : la machine 3D, l'écran, la mémoire, les étapes ; le moniteur donné.
import { Arena, LIBRE } from "../../js/vm.js";
import { Ecran } from "../../js/ecran.js";
import { Spectacle } from "../../js/spectacle.js";
import { Machine3D } from "./machine3d.js";
import { Moniteur } from "./moniteur.js";
import { DISQUETTES } from "./disquettes.js";
import { R } from "../../js/reglages.js";
import { toast } from "../../js/juice.js";

const $ = (id) => document.getElementById(id);
let arena = null;
const message = (t, alerte = false) => { $("message").textContent = t; $("message").classList.toggle("alerte", alerte); };
const etapeFaite = (id) => { const li = document.querySelector(`#etapes [data-etape="${id}"]`); if (li) { li.classList.add("fait"); li.classList.remove("courante"); const n = li.nextElementSibling; if (n && !n.classList.contains("fait")) n.classList.add("courante"); } };
document.querySelector("#etapes li").classList.add("courante");

// La disposition : la machine à gauche, l'écran et la mémoire à droite en onglets, l'aide sous la machine.
const dv = window["dockview-core"];
const TITRES = { machine: "La machine", ecran: "L'écran", memoire: "La mémoire", aide: "Les étapes" };
const api = dv.createDockview($("dock"), { theme: dv.themeDark, defaultRenderer: "always", disableFloatingGroups: true, defaultTabComponent: "onglet",
  createTabComponent: () => { const element = document.createElement("div"); element.className = "onglet"; return { element, init({ title }) { element.textContent = title; } }; },
  createComponent: ({ name }) => { const element = $("panneau-" + name); element.hidden = false; element.classList.add("dock"); return { element, init() {} }; } });
api.addPanel({ id: "machine", component: "machine", title: TITRES.machine });
api.addPanel({ id: "ecran", component: "ecran", title: TITRES.ecran, position: { referencePanel: "machine", direction: "right" }, initialWidth: Math.round(($("dock").clientWidth || 1200) * 0.42) });
api.addPanel({ id: "memoire", component: "memoire", title: TITRES.memoire, position: { referencePanel: "ecran", direction: "within" } });
api.addPanel({ id: "aide", component: "aide", title: TITRES.aide, position: { referencePanel: "machine", direction: "below" }, initialHeight: Math.round(($("dock").clientHeight || 700) * 0.3) });
api.getPanel("ecran").api.setActive();
window.AsmPcDisposition = api;

// La machine (vide tant qu'elle n'est pas allumée) ; l'écran lit la machine courante.
const moniteur = new Moniteur(() => arena, (evt) => { if (evt.type === "depot" || evt.type === "lancement") etapeFaite("programme"); if (evt.type === "tuyau") etapeFaite("tuyau"); });
// Le clavier : le moniteur quand il a la main, sinon la machine (getc, TOUCHES).
const routeur = new Proxy({}, { get: (_, k) => {
  if (k === "touche") return (c) => { if (!arena) return; if (!moniteur.touche(c)) arena.touche(c); };
  if (!arena) return k === "cells" ? [] : () => {};
  const v = arena[k]; return typeof v === "function" ? v.bind(arena) : v;
} });
const ecran = new Ecran({ cadre: $("ecran"), texte: $("ecran-texte"), tuiles: $("ecran-tuiles") }, () => (arena ? routeur : null));
const machine = new Machine3D($("scene3d"), $("ecran-texte"), surMachine);
for (const d of DISQUETTES) machine.disquette(d.nom, d.couleur);
const spectacle = new Spectacle({ canvas: $("grille"), zone: $("panneau-memoire"), terr: null, terrA: null, terrB: null, front: null, nA: null, nB: null, bandeau: $("bandeau"), etats: $("etats"), cycle: null }, { libre: true, noms: () => "la machine" });
spectacle.cols = LIBRE.COLONNES;

function surMachine(evt) {
  if (evt.type === "selection") message(`${nomPiece(evt.piece)} en main. Tourne-la (R) jusqu'à ce que le détrompeur soit en face, puis clique son support.`);
  if (evt.type === "rotation") message(`${nomPiece(evt.piece)} : ${evt.rotation === 0 ? "le détrompeur est en face, clique le support" : "pas encore en face, tourne encore"}.`);
  if (evt.type === "refus") { message(`Ça ne rentre pas : ${evt.raison}.`, true); toast(`Ça ne rentre pas : ${evt.raison}.`, "erreur", 2600); }
  if (evt.type === "pose") { etapeFaite(evt.piece); message({ cpu: "Le processeur est en place : il exécutera une instruction par cycle. Au tour de la barrette.", ram: "La mémoire est en place : 8192 cases, vides à l'allumage. Au tour du lecteur.", lecteur: "Le lecteur est branché. Allume la machine." }[evt.piece]); }
  if (evt.type === "insertion") { message(`Disquette « ${evt.disquette} » insérée.`); if (arena) arena.inserer(DISQUETTES.find((d) => d.nom === evt.disquette)); }
  if (evt.type === "ejection") { message(`Disquette « ${evt.disquette} » éjectée.`); if (arena) arena.retirer(); }
  if (evt.type === "bouton") allumer();
}
const nomPiece = (p) => ({ cpu: "Le processeur", ram: "La barrette", lecteur: "Le lecteur" }[p]);

// Allumer : le BIOS, puis le système si la disquette OS est là.
let allume = false, derniereImage = 0;
function allumer() {
  const e = machine.etat;
  if (!e.cpu || !e.ram || !e.lecteur) { message(`Rien ne s'allume : il manque ${[!e.cpu && "le processeur", !e.ram && "la mémoire", !e.lecteur && "le lecteur"].filter(Boolean).join(", ")}.`, true); return; }
  arena = new Arena({ libre: true, memorySize: LIBRE.TAILLE, columns: LIBRE.COLONNES, cycles: Infinity, seed: 1 });
  if (e.disquette) arena.inserer(DISQUETTES.find((d) => d.nom === e.disquette));
  spectacle.attacher(() => arena);
  machine.allumer(true); allume = true; etapeFaite("allume");
  const os = e.disquette && DISQUETTES.find((d) => d.nom === e.disquette).systeme;
  const lignes = ["TERRITOIRE BIOS 1.0", "processeur ... ok", "memoire ...... 8192 mots", `disquette .... ${e.disquette ? e.disquette : "aucune"}`, "", os ? "systeme charge." : "pas de systeme : insere la disquette OS", os ? "" : "puis rallume."];
  let i = 0;
  const t = setInterval(() => { moniteur.ecrire(lignes[i] + "\n"); if (++i >= lignes.length) { clearInterval(t); if (os) { etapeFaite("os"); moniteur.demarrer(); message("Le moniteur répond : tape ? puis Entrée sur l'écran (clique-le d'abord)."); } else message("Le BIOS n'a pas trouvé de système. Insère la disquette OS et rallume.", true); } }, 300);
}
$("allumer").addEventListener("click", allumer);
$("tourner").addEventListener("click", () => machine.tourner());
$("ejecter").addEventListener("click", () => machine.ejecter());
document.addEventListener("keydown", (e) => { if (e.key.toLowerCase() === "r" && !e.target.closest("#ecran") && e.target.tagName !== "INPUT") machine.tourner(); });

// La boucle : la machine avance (3000 cycles par seconde), une image toutes les 1/30 s, l'écran et la 3D se redessinent.
let acc = 0, t0 = performance.now();
(function boucle(t) {
  if (allume && arena) {
    if (t - derniereImage >= 1000 / R.moteur.imagesParSeconde) { derniereImage = t; arena.image(); }
    acc += ((t - t0) / 1000) * 3000; const n = Math.min(2000, Math.floor(acc)); acc -= n;
    for (let i = 0; i < n; i++) arena.step();
    moniteur.surveiller();
    ecran.dessiner(); spectacle.reagir(); spectacle.dessiner();
  }
  t0 = t; machine.rendre(); requestAnimationFrame(boucle);
})(performance.now());
window.AsmPc = { get arena() { return arena; }, get machine() { return machine; }, get moniteur() { return moniteur; } };   // pour les tests
