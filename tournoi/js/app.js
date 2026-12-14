// La page des participants : rejoindre, charger son programme, suivre le classement.
// Avec ?t=CODE : spectateur (classement, finale, rejeux), sans rejoindre.
import { appel, lire, ecrire, message, PHASES, rendreClassement, rendreRencontres, rendreTableau, echap } from "./commun.js";
import { toast, secouer, avant, apres, rouler, confettis, Sons, muet, boutonMuet } from "./juice.js";
import { Arena, assemble, AssembleError } from "../../js/vm.js";
import { bot } from "../../js/bots.js";
import { dessinerMemoire, COLORS } from "../../js/dessin.js";
import { optionsCarte } from "../../js/cartes.js";

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const spectateur = (q.get("t") || "").toUpperCase() || null;
let session = spectateur ? null : lire("tournoi.session", null);
let etat = null, signature = "", champion = "", rangAvant = null, rencontresAvant = null, fleches = {}, chaleur = null;
const sons = new Sons();
boutonMuet(document.querySelector(".barre"), sons);

async function entrer(code, name) {
  const t = await appel("GET", `tournois/${encodeURIComponent(code)}`);
  const j = await appel("POST", `tournois/${encodeURIComponent(code)}/joueurs`, { name });
  session = { code: t.code, playerId: j.playerId, token: j.token, name };
  ecrire("tournoi.session", session);
  toast(`Bienvenue dans « ${t.name} », ${name}.`, "succes");
}

$("form-entree").addEventListener("submit", async (e) => {
  e.preventDefault();
  message($("msg-entree"), "");
  try { await entrer($("code").value.trim().toUpperCase(), $("nom").value.trim()); await rafraichir(); }
  catch (err) { message($("msg-entree"), err.message, true); secouer($("form-entree").querySelector("button")); }
});

$("charger").addEventListener("click", async () => {
  message($("msg-programme"), "");
  sons.reveiller();
  const bouton = $("charger");
  bouton.disabled = true; bouton.textContent = "Les rencontres se jouent…";
  try {
    const r = await appel("PUT", `tournois/${session.code}/joueurs/${session.playerId}/programme`, { token: session.token, source: $("source").value });
    ecrire("tournoi.source." + session.code, $("source").value);
    const n = r.classement.find((p) => p.id === session.playerId);
    toast(`Programme chargé : ${r.instructions} instructions sur ${r.cases} cases, ${n ? n.rencontres : 0} rencontre(s) jouée(s).`, "succes");
    sons.depart();
    await rafraichir();
  } catch (err) { message($("msg-programme"), err.message, true); secouer(bouton); toast(err.message, "erreur"); sons.plantage(); }
  bouton.disabled = false; bouton.textContent = "Charger mon programme";
});

// Un match d'essai dans la page, contre le bot 2, sans rien envoyer.
let essaiTimer = null;
$("essayer").addEventListener("click", () => {
  sons.reveiller();
  let programme;
  try { programme = assemble($("source").value); } catch (e) {
    message($("msg-programme"), e instanceof AssembleError ? `Ligne ${e.line} : ${e.message}` : e.message, true); secouer($("essayer")); return;
  }
  if (!programme.length) { message($("msg-programme"), "Le programme est vide.", true); return; }
  message($("msg-programme"), "");
  const size = etat ? etat.size : 128, cycles = etat ? etat.cycles : 2000;
  const oc = optionsCarte(etat ? etat.carte : "plaine", size);
  const a = new Arena({ memorySize: size, cycles, seed: Math.floor(Math.random() * 2 ** 31), murs: oc.murs, zone: oc.zone, departs: etat ? etat.departs || "fixe" : "hasard" });
  a.poser(1, programme, session ? session.name : "toi");
  a.poser(2, assemble(bot(2).source), "bot 2");
  const canvas = $("mini"); canvas.height = (size / 16) * 40;
  $("essai").hidden = false; $("essai-texte").textContent = "le match se joue…";
  if (essaiTimer) cancelAnimationFrame(essaiTimer);
  const parImage = Math.ceil(cycles / 180);    // trois secondes
  const tick = () => {
    for (let i = 0; i < parImage && !a.finished; i++) a.step();
    dessinerMemoire(canvas, a);
    if (!a.finished) { essaiTimer = requestAnimationFrame(tick); return; }
    const w = a.winner(), f = a.team(1).some((p) => p.state === "faulty");
    $("essai-texte").innerHTML = `<b style="color:${w === 1 ? COLORS[1] : w === 2 ? COLORS[2] : "#ffcd75"}">${w === 1 ? "tu gagnes" : w === 2 ? "le bot 2 gagne" : "égalité"}</b> · ${a.finalScore(1)} – ${a.finalScore(2)} cases${f ? " · ton programme n'a pas atteint STP : fautif" : ""} · ${a.team(1).reduce((n, p) => n + p.crashes, 0)} plantage(s). Rien n'est envoyé : charge quand tu es prêt.`;
    if (w === 1) sons.depart(); else sons.fin();
  };
  tick();
});

// La carte de chaleur : où mon programme peint, sur toutes mes rencontres.
async function chargerChaleur() {
  if (!session || !etat) return;
  try { chaleur = await appel("GET", `tournois/${session.code}/joueurs/${session.playerId}/cases`, null, session.token); }
  catch { chaleur = null; return; }
  dessinerChaleur(null);
}
function dessinerChaleur(rencontre) {
  const el = $("chaleur"), canvas = $("chaleur-canvas");
  if (!chaleur || !chaleur.length) { el.hidden = true; return; }
  el.hidden = false;
  const size = chaleur[0].size, cols = 16, rows = size / cols;
  canvas.width = cols * 16; canvas.height = rows * 16;
  const freq = new Float32Array(size); let n = 0;
  for (const m of chaleur) {
    if (rencontre && m.rencontre !== rencontre) continue;
    n++;
    const decal = (m.starts || [0, size / 2])[m.moi - 1];   // mes cases, comptées depuis mon départ
    for (let i = 0; i < size; i++) if (Number(m.owners[(i + decal) % size]) === m.moi) freq[i] += 1;
  }
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0f1117"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < size; i++) {
    const k = n ? freq[i] / n : 0;
    ctx.fillStyle = k ? `rgba(61,139,255,${0.15 + 0.85 * k})` : "#2a2f45";
    ctx.fillRect((i % cols) * 16 + 1, Math.floor(i / cols) * 16 + 1, 14, 14);
  }
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(13, 3, 2, 0, Math.PI * 2); ctx.fill();
}
$("rencontres").addEventListener("mouseover", (e) => { const r = e.target.closest("[data-rencontre]"); if (r) dessinerChaleur(r.dataset.rencontre); });
$("rencontres").addEventListener("mouseleave", () => dessinerChaleur(null));

async function rafraichir() {
  const code = spectateur || (session && session.code);
  if (!code) return;
  try { etat = await appel("GET", `tournois/${code}`, null, session ? session.token : ""); }
  catch (err) { message($("msg-entree"), err.message, true); if (!spectateur) { session = null; ecrire("tournoi.session", null); } montrer(); return; }
  montrer();
}

function montrer() {
  const dedans = !!etat && (!!session || !!spectateur);
  $("entree").hidden = dedans;
  $("programme").hidden = !dedans || !!spectateur;
  $("classement").hidden = !dedans; $("mes-rencontres").hidden = !dedans;
  if (!dedans) { $("phase").textContent = ""; $("qui").textContent = ""; return; }
  const moi = session ? etat.joueurs.find((j) => j.id === session.playerId) : null;
  const cartes = { plaine: "la plaine", couloirs: "les couloirs", forteresse: "la forteresse" };
  $("phase").textContent = `${etat.name} · ${etat.size} cases · ${cartes[etat.carte] || ""} · ${etat.cycles} cycles · ${PHASES[etat.phase]}`;
  $("qui").textContent = spectateur ? "spectateur" : session.name;
  if (session) {
    if (!$("source").value) $("source").value = lire("tournoi.source." + session.code, "");
    const ouvert = etat.phase === "poule";
    $("source").disabled = !ouvert; $("charger").disabled = !ouvert;
    $("etat-programme").textContent = moi && moi.programme ? `chargé le ${new Date(moi.charge).toLocaleTimeString("fr-FR")}` : "pas encore de programme";
  }
  // le fil en direct : une rencontre nouvelle ou rejouée contre moi, et mon rang qui bouge
  if (session) {
    const rang = etat.classement.findIndex((p) => p.id === session.playerId) + 1;
    if (rangAvant && rang && rang !== rangAvant) { fleches = { [session.playerId]: rangAvant - rang }; setTimeout(() => { fleches = {}; }, 10000); }
    rangAvant = rang;
    const cle = (r) => `${r.matchs[0]}:${r.matchs[1]}`;
    if (rencontresAvant) {
      for (const r of etat.rencontres) {
        if (r.x !== session.playerId && r.y !== session.playerId) continue;
        if (rencontresAvant.has(cle(r))) continue;
        const autre = r.x === session.playerId ? r.y : r.x;
        const aj = etat.joueurs.find((j) => j.id === autre);
        if (!aj || r.bilan.gagnant === undefined) continue;
        const moi = r.bilan[session.playerId], lui = r.bilan[autre];
        const verdict = r.bilan.gagnant === session.playerId ? "tu gagnes" : r.bilan.gagnant === autre ? "tu perds" : "égalité";
        const pile = session.playerId === r.x && r.bilan.gagnant === undefined;
        toast(`${aj.name} a chargé un nouveau programme : ${verdict} la rencontre ${moi.points} – ${lui.points}.`, verdict === "tu gagnes" ? "succes" : verdict === "tu perds" ? "erreur" : "info", 5000);
        if (!muet.actif) { if (verdict === "tu gagnes") sons.clone(); else if (verdict === "tu perds") sons.fin(); }
        void pile;
      }
    }
    rencontresAvant = new Set(etat.rencontres.map(cle));
    chargerChaleur();
  }
  const tbody = $("tbody");
  const pos = avant(tbody);
  rendreClassement(tbody, etat, session ? session.playerId : null, "joueur", fleches);
  for (const tr of tbody.querySelectorAll("tr")) {
    const pts = tr.querySelector("td:nth-child(3)");
    if (pts) { const v = Number(pts.textContent); pts.textContent = "0"; rouler(pts, v, 700); }
  }
  apres(tbody, pos);
  $("mes-rencontres").querySelector("h2").textContent = spectateur ? "Les rencontres" : "Tes rencontres";
  rendreRencontres($("rencontres"), etat, (r) => spectateur ? true : (r.x === session.playerId || r.y === session.playerId), etat.code, true);
  const sig = `${etat.phase}:${etat.tableau.revele}/${etat.tableau.total}`;
  $("tableau").hidden = !etat.tableau.tours.length;
  if (etat.tableau.tours.length && sig !== signature) {
    rendreTableau($("tours"), etat, etat.code, true);
    if (etat.phase === "fini") {
      const finale = etat.tableau.tours.at(-1)[0];
      const nomC = (etat.joueurs.find((j) => j.id === finale.gagnant) || {}).name || "?";
      if (champion !== nomC) { champion = nomC; document.querySelectorAll(".champion").forEach((c) => c.remove()); $("tours").insertAdjacentHTML("beforebegin", `<div class="champion">Champion : ${echap(nomC)}</div>`); confettis(); sons.victoire(); }
    } else if (signature) { toast(etat.phase === "finale" ? "Un tour de la finale vient d'être révélé." : "La finale commence.", "info"); }
  }
  signature = sig;
}

montrer();
rafraichir();
setInterval(rafraichir, 5000);
