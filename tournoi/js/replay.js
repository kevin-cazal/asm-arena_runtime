// Le rejeu d'un match du tournoi : l'enregistrement (programmes, taille, cycles, graine) donne
// le même match ; le spectacle est celui de js/spectacle.js, partagé avec l'arène de l'atelier.
// Mode enchaîné (projecteur) : ?file=id1,id2&retour=1 joue les matchs l'un après l'autre.
import { iconifier } from "../../js/icones.js";
import { R } from "../../js/reglages.js";
import { monterDebug } from "../../js/debug.js";
// Le panneau de debug (?debug=1) : flottant à droite, par-dessus le rejeu.
try { if (new URLSearchParams(location.search).get("debug") === "1") { const d = document.createElement("div"); d.id = "panneau-debug"; d.className = "debug-flottant"; document.body.appendChild(d); monterDebug(d); } } catch { /* rien */ }
import { Arena, assemble } from "../../js/vm.js";
import { Spectacle } from "../../js/spectacle.js";
import { COLORS } from "../../js/dessin.js";
import { appel, lire, message, echap, avatar } from "./commun.js";
import { Sons, muet, boutonMuet, compteARebours, Musique } from "./juice.js";

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const code = (q.get("t") || "").toUpperCase(), matchId = q.get("m") || "";
const file = (q.get("file") || "").split(",").filter(Boolean);
const enchaine = q.get("retour") === "1";
const session = lire("tournoi.session", null);
const admin = lire("tournoi.admin", {});
const token = admin[code] || (session && session.code === code ? session.token : "");
const sons = new Sons();
const musique = new Musique(sons);
boutonMuet(document.querySelector(".barre"), sons);

let record = null, timer = null;
const vitesse = () => Number($("vitesse").value);
const spectacle = new Spectacle(
  { canvas: $("grille"), zone: $("zone"), terr: $("terr"), terrA: $("terr-a"), terrB: $("terr-b"), front: $("front"), nA: null, nB: null, bandeau: $("bandeau"), etats: $("etats"), cycle: $("cycle") },
  { sons, musique, cameraAuto: true, noms: (c) => (c === 1 ? record.a.name : record.b.name) });

function fabrique() {
  const a = new Arena({ memorySize: record.size, cycles: record.cycles, seed: record.seed, murs: record.murs || [], zone: record.zone || null, departs: record.departs || "fixe" });
  a.poser(1, assemble(record.a.source), record.a.name);
  a.poser(2, assemble(record.b.source), record.b.name);
  return a;
}
function creer(jusquA = 0) { spectacle.attacher(fabrique, jusquA); spectacle.el.nA = $("n-a"); spectacle.el.nB = $("n-b"); spectacle.dessiner(); }

function boucle() {
  if (spectacle.image(vitesse())) { arreter(); terminer(); return; }
  timer = requestAnimationFrame(boucle);
}
function arreter() { if (timer) cancelAnimationFrame(timer); timer = null; iconifier($("lancer"), "lancer", "Lancer"); musique.arreter(); }
function lancer() {
  sons.reveiller();
  if (spectacle.arena.finished) creer();
  if (timer) { arreter(); sons.clic(); return; }
  iconifier($("lancer"), "pause", "Pause"); sons.depart(); musique.demarrer();
  timer = requestAnimationFrame(boucle);
}

function terminer() {
  const nomFichier = `feuille-${record.a.name}-${record.b.name}.txt`.replace(/\s+/g, "_");
  const boutons = [];
  if (spectacle.decisif > R.ralenti.decisifSeuil) boutons.push({ id: "decisif", label: "Revoir le moment décisif", primaire: true, action: (v) => { v.fermer(); spectacle.revoirDecisif(); lancer(); } });
  boutons.push({ id: "revoir", label: "Revoir le match", action: (v) => { v.fermer(); creer(); lancer(); } });
  boutons.push({ id: "feuille", label: "Feuille de match", action: () => spectacle.telecharger(`Feuille de match — ${record.a.name} contre ${record.b.name}`, nomFichier) });
  boutons.push({ id: "fermer", label: enchaine ? "Match suivant" : "Fermer", action: suivant });
  spectacle.terminer({ boutons, avatars: (w) => avatar(w === 1 ? record.a.avatar : record.b.avatar, 56, COLORS[w]) });
  if (enchaine) setTimeout(suivant, 6000);
}

// Le mode enchaîné : le match suivant de la file, puis la révélation du tour et le retour.
let suivantFait = false;
async function suivant() {
  if (!enchaine) { if (history.length > 1) history.back(); else window.close(); return; }
  if (suivantFait) return; suivantFait = true;
  if (file.length) { location.href = `rejeu?t=${encodeURIComponent(code)}&m=${encodeURIComponent(file[0])}&file=${encodeURIComponent(file.slice(1).join(","))}&retour=1`; return; }
  try { if (admin[code]) await appel("POST", `tournois/${code}/reveler`, { adminToken: admin[code] }); } catch { /* déjà révélé */ }
  try { localStorage.setItem("tournoi.admin.retour", "true"); } catch { /* */ }
  location.href = "admin";
}

function intro() {
  const voile = document.createElement("div");
  voile.className = "voile";
  voile.innerHTML = `<div class="versus"><div class="cote a" style="color:${COLORS[1]};text-shadow:0 0 24px ${COLORS[1]}">${avatar(record.a.avatar, 72, COLORS[1])}${echap(record.a.name)}<small>départ case ${(record.starts || [0, record.size / 2])[0]}</small></div><div class="mot">VS</div><div class="cote b" style="color:${COLORS[2]};text-shadow:0 0 24px ${COLORS[2]}">${avatar(record.b.avatar, 72, COLORS[2])}${echap(record.b.name)}<small>départ case ${(record.starts || [0, record.size / 2])[1]}</small></div>${enchaine ? "" : `<button type="button" class="primaire bouton" id="go">Lancer le match</button>`}</div>`;
  document.body.appendChild(voile);
  const partir = async () => { voile.classList.add("sortie"); setTimeout(() => voile.remove(), 400); sons.reveiller(); if (enchaine) await compteARebours(sons); lancer(); };
  if (enchaine) setTimeout(partir, 1800); else voile.querySelector("#go").addEventListener("click", partir);
}

$("lancer").addEventListener("click", lancer);
$("pas").addEventListener("click", () => { if (spectacle.pas()) terminer(); });
$("reset").addEventListener("click", () => { arreter(); creer(); sons.clic(); });
const iconeSon = (coupe) => iconifier($("son"), coupe ? "sonCoupe" : "son", coupe ? "Son coupé : cliquer pour l'activer" : "Son actif : cliquer pour le couper");
$("son").addEventListener("click", () => { const coupe = sons.basculer(); iconeSon(coupe); if (!coupe) { sons.clic(); if (timer) musique.demarrer(); } else musique.arreter(); });
iconeSon(sons.coupe);
iconifier($("lancer"), "lancer", "Lancer"); iconifier($("pas"), "pas", "Pas à pas"); iconifier($("reset"), "depuisLeDebut", "Depuis le début");
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  if (e.code === "Space") { e.preventDefault(); lancer(); }
  if (e.code === "ArrowRight") $("vitesse").value = Math.min(400, vitesse() + 30);
  if (e.code === "ArrowLeft") $("vitesse").value = Math.max(1, vitesse() - 30);
});

(async () => {
  try { record = await appel("GET", `matchs/${encodeURIComponent(code)}/${encodeURIComponent(matchId)}`, null, token); }
  catch (err) { message($("msg"), err.message, true); return; }
  const r = record.result;
  if (enchaine) $("vitesse").value = "160";
  $("tete").innerHTML = `<span class="nom a" style="color:${COLORS[1]}">${avatar(record.a.avatar, 36, COLORS[1])}${echap(record.a.name)}</span><span style="font-family:var(--mono);color:var(--muted)">contre</span><span class="nom b" style="color:${COLORS[2]}">${avatar(record.b.avatar, 36, COLORS[2])}${echap(record.b.name)}</span>` +
    `<span class="phase">${record.size} cases · ${record.cycles} cycles · joué le ${new Date(record.joue).toLocaleString("fr-FR")} · résultat enregistré ${r.scoreA} – ${r.scoreB}${r.winner === 0 ? " (égalité)" : ""}</span>`;
  $("hud-a").innerHTML = `<span style="color:${COLORS[1]}">${echap(record.a.name)}</span> <span class="n" id="n-a">0</span>`;
  $("hud-b").innerHTML = `<span class="n" id="n-b">0</span> <span style="color:${COLORS[2]}">${echap(record.b.name)}</span>`;
  creer();
  intro();
})();
