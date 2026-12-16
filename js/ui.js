// La page de l'arène : l'éditeur, la mémoire, les scores, les boutons. La machine est dans
// vm.js, le spectacle (cases qui sautent, caméra, bandeau, écran de fin, sons) dans
// spectacle.js, le même que le rejeu du tournoi.
import { Arena, assemble, AssembleError, DEFAULTS, REGISTER_LABELS, TAILLES, LIBRE, tailleCode, tailleMax } from "./vm.js";
import { Ecran } from "./ecran.js";
import { monterDisposition } from "./disposition.js";
import { iconifier } from "./icones.js";
import { R } from "./reglages.js";
import { monterDebug } from "./debug.js";
import { BOTS, bot } from "./bots.js";
import { install as installPlatform } from "./platform.js";
import { COLORS } from "./dessin.js";
import { Spectacle } from "./spectacle.js";
import { Sons, Musique, muet, boutonMuet, toast, secouer } from "./juice.js";
import { CARTES, carte as carteDe } from "./cartes.js";

const NAMES = { 1: "toi", 2: "le bot" };
const STORAGE = { code: "aa.code", codeLibre: "aa.code.libre", bot: "aa.bot" };
const cleCode = () => (mode === "libre" ? STORAGE.codeLibre : STORAGE.code);

const $ = (id) => document.getElementById(id);
const source = $("source"), lignes = $("lignes"), erreur = $("erreur"), jeton = $("jeton");
const sons = new Sons();
const musique = new Musique(sons);
boutonMuet(document.querySelector(".barre"), sons);

let timer = null;
let botCourant = 1;
let seed = 1;               // la graine du match en cours : « Rejouer » rejoue exactement le même
let programme = null;
// La durée du match et la taille de la mémoire : réglables par l'adresse (?cycles=1000,
// ?memoire=petite) et par la plateforme (une étape).
let cycles = DEFAULTS.cycles, memoire = DEFAULTS.memorySize, carte = "plaine", departs = "hasard";
// Le mode : « match » (deux programmes, les bots) ou « libre » (un programme, l'écran, le clavier).
let mode = "match";
try {
  const q = new URLSearchParams(location.search);
  const c = Number(q.get("cycles"));
  if (c >= 10 && c <= 100000) cycles = Math.round(c);
  if (TAILLES[q.get("memoire")]) memoire = TAILLES[q.get("memoire")];
  if (CARTES[q.get("carte")]) carte = q.get("carte");
  if (["fixe", "hasard"].includes(q.get("departs"))) departs = q.get("departs");
  if (q.get("mode") === "libre") mode = "libre";
} catch { /* pas d'adresse : les réglages par défaut */ }

// Les éléments de chaque mode : l'arène (parties 1 et 2) et l'écran (partie 3) sont deux panneaux.
const PANNEAUX = {
  match: { canvas: $("grille"), zone: $("panneau-arene"), terr: $("terr"), terrA: $("terr-a"), terrB: $("terr-b"), front: $("front"), bandeau: $("bandeau"), etats: $("etats") },
  libre: { canvas: $("grille-libre"), zone: $("panneau-ecran"), terr: null, terrA: null, terrB: null, front: null, bandeau: $("bandeau-libre"), etats: $("etats-libre") },
};
const spectacle = new Spectacle(
  { ...PANNEAUX.match, nA: null, nB: null, cycle: $("cycle") },
  { sons, musique, noms: (c) => (c === 1 ? NAMES[1] : bot(botCourant).name),
    // les libellés sous les registres tant que le programme n'y a pas écrit, pc et sr
    regs: (p, arena) => p.regs.map((v, i) => `<span class="reg">r${i}=${v}${!p.written.has(i) && REGISTER_LABELS[i] ? `<small>${REGISTER_LABELS[i]}</small>` : ""}</span>`).join("")
      + `<span class="reg">pc=${arena.pcOf(p)}<small>case ${p.pc}</small></span><span class="reg">sr=${p.flags.z ? "Z" : p.flags.n ? "N" : "–"}<small>${p.flags.z ? "zéro" : p.flags.n ? "négatif" : "état"}</small></span>` });

const ecran = new Ecran({ cadre: $("ecran"), texte: $("ecran-texte"), tuiles: $("ecran-tuiles") }, () => spectacle.arena);
let derniereImage = 0;
function appliquerMode() {
  const libre = mode === "libre";
  document.body.classList.toggle("mode-libre", libre);
  Object.assign(spectacle.el, PANNEAUX[mode]);
  spectacle.installerCamera();
  spectacle.cols = libre ? LIBRE.COLONNES : 16;
  spectacle.o.libre = libre;
  const v = $("vitesse");
  if (libre) { v.max = 20000; v.min = 10; if (Number(v.value) < 100) v.value = 3000; } else { v.max = 200; v.min = 1; if (Number(v.value) > 200) v.value = 30; }
}

// ─── Sauvegarde ────────────────────────────────────────────────────────────
function lire(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }
function ecrire(k, v) { try { localStorage.setItem(k, v); } catch { /* navigation privée : tant pis */ } }

// ─── Les deux modes, deux onglets ──────────────────────────────────────────
// Chaque mode garde son programme. Un clic sur l'onglet, l'étape de la plateforme ou ?mode=
// changent de mode ; le panneau suit.
let disposition = null, pret = false;
function changerMode(m, depuisOnglet = false) {
  if (m === mode && pret) return;
  if (pret) ecrire(cleCode(), source.value);
  mode = m;
  source.value = lire(cleCode(), "");
  if (disposition && !depuisOnglet) disposition.montrer(mode === "libre" ? "ecran" : "arene");
  if (pret) reset(true);
}
disposition = monterDisposition($("dock"), { surOnglet: (id) => { if (pret) changerMode(id === "ecran" ? "libre" : "match", true); } });
if (!disposition) document.body.classList.add("sans-dock");
window.AsmArenaDisposition = disposition;   // pour les tests de la page
// Le panneau de debug (Kevin, 16/12) : ?debug=1, ou Ctrl+Maj+D ; un onglet à côté du code.
function ouvrirDebug() {
  const el = $("panneau-debug"); if (!el) return;
  if (!el.dataset.monte) { monterDebug(el); el.dataset.monte = "1"; }
  if (disposition && !disposition.getPanel("debug")) disposition.addPanel({ id: "debug", component: "debug", title: "Debug", position: { referencePanel: "code", direction: "within" } });
  if (disposition) disposition.montrer("debug"); else el.hidden = false;
}
document.addEventListener("keydown", (e) => { if (e.ctrlKey && e.shiftKey && e.code === "KeyD") { e.preventDefault(); ouvrirDebug(); } });

// ─── Les bots ──────────────────────────────────────────────────────────────
for (const b of BOTS) { const o = document.createElement("option"); o.value = b.id; o.textContent = b.name; $("bot").appendChild(o); }
$("bot").value = botCourant = Number(lire(STORAGE.bot, "1"));
$("bot").addEventListener("change", () => { botCourant = Number($("bot").value); ecrire(STORAGE.bot, botCourant); reset(true); });
// La mémoire et la carte : les menus suivent l'étape (reglerMatch) et l'élève peut les changer.
$("memoire").addEventListener("change", () => { if (TAILLES[$("memoire").value]) { memoire = TAILLES[$("memoire").value]; reset(true); } });
$("carte").addEventListener("change", () => { if (CARTES[$("carte").value]) { carte = $("carte").value; reset(true); } });
function majMenus() {
  const nom = Object.keys(TAILLES).find((k) => TAILLES[k] === memoire && k !== "libre");
  if (nom) $("memoire").value = nom;
  $("carte").value = carte;
}

// ─── L'éditeur ─────────────────────────────────────────────────────────────
source.value = lire(cleCode(), "");
const eleve = () => (spectacle.arena ? spectacle.arena.procs[0] : null);
function numeroter() {
  const n = source.value.split("\n").length;
  const p = eleve(), a = spectacle.arena;
  const instr = p && a && p.color === 1 && p.state === "running" ? a.cells[p.pc] : null;
  const pcLine = instr && typeof instr === "object" && instr.line ? instr.line : -1;
  lignes.innerHTML = Array.from({ length: n }, (_, i) => `<span class="${i + 1 === pcLine ? "pc" : ""}">${i + 1}</span>`).join("\n");
}
source.addEventListener("input", () => { ecrire(cleCode(), source.value); numeroter(); });
source.addEventListener("scroll", () => { lignes.scrollTop = source.scrollTop; });
source.addEventListener("keydown", (e) => {
  if (e.key === "Tab") { e.preventDefault(); const s = source.selectionStart; source.setRangeText("  ", s, source.selectionEnd, "end"); }
});
function montrerErreur(msg) { erreur.textContent = msg; erreur.hidden = !msg; if (msg) { secouer($("assembler")); if (sons) sons.plantage(); } }

// ─── La machine ────────────────────────────────────────────────────────────
function assembler() {
  montrerErreur("");
  let prog;
  try { prog = assemble(source.value); }
  catch (e) { if (e instanceof AssembleError) { montrerErreur(`Ligne ${e.line} : ${e.message}`); return null; } throw e; }
  if (prog.length === 0) { montrerErreur("Ton programme est vide : écris au moins une instruction."); return null; }
  const max = tailleMax(mode === "libre" ? LIBRE.TAILLE : memoire);
  if (tailleCode(prog) > max) { montrerErreur(`Ton programme occupe ${tailleCode(prog)} cases ; un programme en a ${max} au plus (un quart de la mémoire).`); return null; }
  return prog;
}
function fabrique() {
  if (mode === "libre") {
    const a = new Arena({ libre: true, memorySize: LIBRE.TAILLE, columns: LIBRE.COLONNES, cycles: Infinity, seed });
    if (programme) a.poserLibre(programme, NAMES[1]);
    return a;
  }
  const c = carteDe(carte);
  const a = new Arena({ cycles, seed, memorySize: memoire, murs: c.murs(memoire), zone: c.zone(memoire), departs });
  if (programme) a.poser(1, programme, NAMES[1]);
  const b = bot(botCourant);
  a.poser(2, assemble(b.source), b.name);
  return a;
}
// `nouvelleGraine` : un nouveau match ; sinon le même match se rejoue (même graine).
function reset(nouvelleGraine = true) {
  arreter();
  jeton.hidden = true;
  programme = assembler();
  if (nouvelleGraine) seed = Math.floor(Math.random() * 2 ** 31);   // hors du moteur : le match reste rejouable
  appliquerMode(); majMenus();
  spectacle.attacher(fabrique);
  spectacle.el.nA = $("n-a"); spectacle.el.nB = $("n-b");
  $("hud-a").innerHTML = `<span style="color:${COLORS[1]}">${NAMES[1]}</span> <span class="n" id="n-a">0</span>`;
  $("hud-b").innerHTML = `<span class="n" id="n-b">0</span> <span style="color:${COLORS[2]}">${bot(botCourant).name}</span>`;
  $("cycle").title = mode === "libre" ? `mode libre · ${LIBRE.TAILLE} cases · l'écran et le clavier en mémoire` : `${carteDe(carte).nom} · ${memoire} cases · départs ${departs === "hasard" ? "tirés au hasard" : "fixes"}`;
  spectacle.el.nA = $("n-a"); spectacle.el.nB = $("n-b");
  dessiner();
}
function dessiner() {
  spectacle.dessiner();
  const a = spectacle.arena;
  if (mode === "libre") ecran.dessiner();
  $("traces").innerHTML = a.procs.map((p) => {
    const items = p.trace.map((t, i) => `<li class="${i === p.trace.length - 1 ? "derniere" : ""}">${t.cycle} · case ${t.addr} · ${t.text}</li>`).join("");
    return `<div><div style="color:${COLORS[p.color]}">${p.name}</div><ol>${items || "<li>—</li>"}</ol></div>`;
  }).join("");
  numeroter();
}
function pas() {
  if (!programme) reset();
  if (!programme) return;
  const fini = spectacle.pas(); dessiner();
  if (fini) finir();
}
function boucle() {
  if (mode === "libre") {
    // une image de l'écran 30 fois par seconde : SYS vsync attend la suivante
    const t = performance.now();
    if (t - derniereImage >= 1000 / R.moteur.imagesParSeconde) { derniereImage = t; spectacle.arena.image(); }
  }
  const fini = spectacle.image(Number($("vitesse").value)); dessiner();
  if (fini) { arreter(); finir(); return; }
  if (mode === "libre" && spectacle.arena.procs.length && spectacle.arena.procs.every((p) => p.state === "stopped" || p.state === "dead")) {
    arreter(); toast("Programme arrêté (STP).", "succes", 1800); return;
  }
  timer = requestAnimationFrame(boucle);
}
function lancer() {
  sons.reveiller();
  if (!programme || spectacle.arena.finished) reset(!programme);
  if (!programme) return;
  if (timer) { arreter(); sons.clic(); return; }
  iconifier($("lancer"), "pause", "Pause"); sons.depart(); musique.demarrer();
  timer = requestAnimationFrame(boucle);
}
function arreter() { if (timer) cancelAnimationFrame(timer); timer = null; iconifier($("lancer"), "lancer", "Lancer"); musique.arreter(); }

let voileFin = null;
function finir() {
  const a = spectacle.arena, w = a.winner();
  window.dispatchEvent(new CustomEvent("aa:match", { detail: { bot: botCourant, winner: w, cycles, score: { 1: a.finalScore(1), 2: a.finalScore(2) } } }));
  const boutons = [];
  if (spectacle.decisif > R.ralenti.decisifSeuil) boutons.push({ id: "decisif", label: "Revoir le moment décisif", primaire: true, action: (v) => { v.fermer(); voileFin = null; spectacle.revoirDecisif(); dessiner(); lancer(); } });
  boutons.push({ id: "rejouer", label: "Rejouer ce match", action: (v) => { v.fermer(); voileFin = null; reset(false); lancer(); } });
  boutons.push({ id: "feuille", label: "Feuille de match", action: () => spectacle.telecharger(`Feuille de match — toi contre ${bot(botCourant).name}`, `feuille-bot-${botCourant}.txt`) });
  boutons.push({ id: "fermer", label: "Retour au code", action: (v) => { v.fermer(); voileFin = null; source.focus(); } });
  voileFin = spectacle.terminer({ boutons, extra: jeton.hidden ? "" : `<div class="jeton">${jeton.innerHTML}</div>` });
}

$("assembler").addEventListener("click", () => { reset(true); if (programme) toast(`Programme assemblé : ${programme.length} instructions.`, "succes", 1800); });
$("reset").addEventListener("click", () => { reset(true); sons.clic(); });
$("pas").addEventListener("click", pas);
$("lancer").addEventListener("click", lancer);
const iconeSon = (coupe) => iconifier($("son"), coupe ? "sonCoupe" : "son", coupe ? "Son coupé : cliquer pour l'activer" : "Son actif : cliquer pour le couper");
$("son").addEventListener("click", () => { const coupe = sons.basculer(); iconeSon(coupe); if (!coupe) { sons.clic(); if (timer) musique.demarrer(); } else musique.arreter(); });
iconeSon(sons.coupe);
iconifier($("lancer"), "lancer", "Lancer"); iconifier($("pas"), "pas", "Pas à pas"); iconifier($("reset"), "reinitialiser", "Réinitialiser");
document.addEventListener("keydown", (e) => {
  if (e.target === source || e.target.tagName === "INPUT" || e.target.closest("#ecran")) return;
  if (e.code === "Space") { e.preventDefault(); lancer(); }
});

// Ce que la plateforme peut régler, étape par étape (platform.js, l'adaptateur).
function reglerMatch(options) {
  const o = options || {};
  let change = false;
  if (o.cycles >= 10 && o.cycles <= 100000 && Math.round(o.cycles) !== cycles) { cycles = Math.round(o.cycles); change = true; }
  if (TAILLES[o.memoire] && TAILLES[o.memoire] !== memoire) { memoire = TAILLES[o.memoire]; change = true; }
  if (CARTES[o.carte] && o.carte !== carte) { carte = o.carte; change = true; }
  if (["fixe", "hasard"].includes(o.departs) && o.departs !== departs) { departs = o.departs; change = true; }
  if (["match", "libre"].includes(o.mode) && o.mode !== mode) { changerMode(o.mode); change = false; }
  if (o.bot && bot(o.bot).id !== botCourant) { botCourant = bot(o.bot).id; $("bot").value = botCourant; ecrire(STORAGE.bot, botCourant); change = true; }
  if (change) reset(true);
}

// ─── La plateforme ─────────────────────────────────────────────────────────
installPlatform(reglerMatch, (b, code, err) => {
  jeton.innerHTML = code
    ? `<strong>Bot ${b} battu. Ton code de validation :</strong><br><code>${code}</code><div>Il est recopié dans la case de l'étape, sur la page de l'atelier : il te reste à valider.</div>`
    : `Bot ${b} battu, mais le code de validation ne peut pas être calculé ici (${err}).`;
  jeton.hidden = false;
  // l'écran de fin est peut-être déjà ouvert : le code s'y ajoute
  if (voileFin && !voileFin.querySelector(".jeton")) voileFin.querySelector(".score-fin").insertAdjacentHTML("afterend", `<div class="jeton">${jeton.innerHTML}</div>`);
});

pret = true;
if (disposition) disposition.montrer(mode === "libre" ? "ecran" : "arene");
reset(true);
try { if (new URLSearchParams(location.search).get("debug") === "1" || (disposition && disposition.getPanel("debug"))) ouvrirDebug(); } catch { /* rien */ }
