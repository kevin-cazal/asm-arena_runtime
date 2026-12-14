// La page de l'organisateur : créer un tournoi, lancer la finale, révéler les tours,
// et un mode projecteur pour la salle.
import { appel, lire, ecrire, message, PHASES, rendreClassement, rendreRencontres, rendreTableau, echap, avatar } from "./commun.js";
import { toast, secouer, avant, apres, confettis, Sons, muet, boutonMuet } from "./juice.js";

const $ = (id) => document.getElementById(id);
let admin = lire("tournoi.admin", {});
let courant = lire("tournoi.admin.courant", null);
// Un lien d'organisateur : admin?t=CODE&jeton=… ouvre le tournoi sur un autre navigateur.
try {
  const q = new URLSearchParams(location.search);
  if (q.get("t") && q.get("jeton")) { admin[q.get("t").toUpperCase()] = q.get("jeton"); ecrire("tournoi.admin", admin); courant = q.get("t").toUpperCase(); ecrire("tournoi.admin.courant", courant); history.replaceState(null, "", "admin"); }
} catch { /* */ }
let etat = null, signature = "", champion = "";
const sons = new Sons();
boutonMuet(document.querySelector(".barre"), sons);
if (lire("tournoi.admin.projecteur", false)) document.body.classList.add("projecteur");
// Le retour d'une séquence jouée devant la salle : le podium s'ouvre tout seul si le tournoi est fini.
const retourDeSalle = lire("tournoi.admin.retour", false);
ecrire("tournoi.admin.retour", false);

$("form-creer").addEventListener("submit", async (e) => {
  e.preventDefault();
  message($("msg-creer"), "");
  try {
    const t = await appel("POST", "tournois", { adminPass: $("pass").value, name: $("nom").value, taille: $("taille").value, carte: $("carte").value, departs: $("departs").value, cycles: Number($("cycles").value) });
    admin[t.code] = t.adminToken; ecrire("tournoi.admin", admin);
    courant = t.code; ecrire("tournoi.admin.courant", courant);
    ecrire("tournoi.admin.pass", $("pass").value);
    toast(`Tournoi créé : code ${t.code}.`, "succes");
    await rafraichir();
  } catch (err) { message($("msg-creer"), err.message, true); secouer($("form-creer").querySelector("button")); }
});
$("reprendre").addEventListener("click", async () => {
  const code = $("code-reprise").value.trim().toUpperCase();
  const jeton = $("jeton-reprise").value.trim();
  if (jeton) { admin[code] = jeton; ecrire("tournoi.admin", admin); }
  if (!admin[code]) { message($("msg-creer"), "Ce tournoi n'a pas été créé depuis ce navigateur : colle son jeton d'organisateur.", true); secouer($("reprendre")); return; }
  courant = code; ecrire("tournoi.admin.courant", courant); signature = ""; await rafraichir();
});
$("lister").addEventListener("click", async () => {
  try {
    const l = await appel("GET", "tournois?adminPass=" + encodeURIComponent($("pass").value || lire("tournoi.admin.pass", "")));
    $("liste").innerHTML = l.map((t) => `<div class="rencontre"><span class="code-tournoi" style="font-size:1rem">${t.code}</span><span>${echap(t.name)}</span><span class="vs">${t.joueurs} joueur(s) · ${PHASES[t.phase]}</span><span><a href="?t=${t.code}" target="_blank">voir</a></span>${admin[t.code] ? "" : "<span class=\"vs\">(jeton absent de ce navigateur)</span>"}</div>`).join("") || "<p class=\"phase\">Aucun tournoi.</p>";
  } catch (err) { message($("msg-creer"), err.message, true); }
});
$("finale").addEventListener("click", async () => {
  if (!confirm("Clore les chargements et jouer la finale ?")) return;
  try { etat = await appel("POST", `tournois/${courant}/finale`, { adminToken: admin[courant] }); sons.reveiller(); sons.depart(); toast("La finale est jouée. Révèle les tours un par un.", "succes"); montrer(); }
  catch (err) { message($("msg"), err.message, true); secouer($("finale")); }
});
$("reveler").addEventListener("click", async () => {
  try { etat = await appel("POST", `tournois/${courant}/reveler`, { adminToken: admin[courant] }); sons.reveiller(); sons.clone(); montrer(); }
  catch (err) { message($("msg"), err.message, true); }
});
$("projecteur").addEventListener("click", () => {
  const actif = document.body.classList.toggle("projecteur");
  ecrire("tournoi.admin.projecteur", actif);
  if (actif && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  else if (!actif && document.fullscreenElement) document.exitFullscreen().catch(() => {});
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("projecteur")) { document.body.classList.remove("projecteur"); ecrire("tournoi.admin.projecteur", false); } });

// Jouer le prochain tour devant la salle : les matchs du tour s'enchaînent sur le projecteur,
// puis le tour est révélé et la page revient ici.
$("jouer-tour").addEventListener("click", () => {
  const tour = etat.tableau.revele;      // l'index du prochain tour, encore caché
  const matchs = (etat.tableau.caches || [])[0] || [];
  if (!matchs.length) { toast("Pas de tour à jouer.", "erreur"); return; }
  sons.reveiller(); sons.depart();
  location.href = `rejeu?t=${encodeURIComponent(etat.code)}&m=${encodeURIComponent(matchs[0])}&file=${encodeURIComponent(matchs.slice(1).join(","))}&retour=1&tour=${tour}`;
});

// Le podium : les trois premiers du tableau final.
$("podium").addEventListener("click", () => podium());
$("lien-orga").addEventListener("click", async () => {
  const lien = `${location.origin}${location.pathname.replace(/admin$/, "")}admin?t=${courant}&jeton=${encodeURIComponent(admin[courant])}`;
  try { await navigator.clipboard.writeText(lien); toast("Lien d'organisateur copié : il donne la main sur ce tournoi, ne le partage qu'à un autre organisateur.", "succes", 5000); }
  catch { prompt("Le lien d'organisateur :", lien); }
});
$("supprimer").addEventListener("click", async () => {
  if (!confirm(`Supprimer le tournoi ${courant} et tous ses matchs ?`)) return;
  try { await appel("DELETE", `tournois/${courant}`, null, admin[courant]); delete admin[courant]; ecrire("tournoi.admin", admin); courant = null; ecrire("tournoi.admin.courant", null); etat = null; montrer(); toast("Tournoi supprimé.", "info"); }
  catch (err) { toast(err.message, "erreur"); }
});
// Retirer un joueur : un petit lien sur sa ligne de la poule, tant que la poule est ouverte.
$("tbody").addEventListener("click", async (e) => {
  const a = e.target.closest("a[data-retirer]"); if (!a) return;
  e.preventDefault();
  if (!confirm(`Retirer ${a.dataset.nom} du tournoi ?`)) return;
  try { await appel("DELETE", `tournois/${courant}/joueurs/${a.dataset.retirer}`, null, admin[courant]); toast(`${a.dataset.nom} retiré.`, "info"); await rafraichir(); }
  catch (err) { toast(err.message, "erreur"); }
});
function podium() {
  const noms = Object.fromEntries(etat.joueurs.map((j) => [j.id, j]));
  const tours = etat.tableau.tours;
  const finale = tours.at(-1)[0];
  const premier = finale.gagnant, deuxieme = finale.gagnant === finale.x ? finale.y : finale.x;
  const perdantsDemi = tours.length > 1 ? tours.at(-2).map((r) => (r.gagnant === r.x ? r.y : r.x)) : [];
  const rang = Object.fromEntries(etat.classement.map((p, i) => [p.id, i]));
  const troisieme = perdantsDemi.sort((a, b) => rang[a] - rang[b])[0] || null;
  const marche = (id, p) => id ? `<div class="marche p${p}"><div class="nom">${avatar(noms[id] && noms[id].avatar, 40)}${echap(noms[id] ? noms[id].name : "?")}</div><div class="bloc">${p}</div></div>` : "";
  const voile = document.createElement("div"); voile.className = "voile";
  voile.innerHTML = `<div class="podium"><div class="titre-podium">${echap(etat.name)} · podium</div><div class="marches">${marche(deuxieme, 2)}${marche(premier, 1)}${marche(troisieme, 3)}</div><div class="boutons" style="display:flex;gap:10px;justify-content:center"><button type="button" class="primaire" id="fermer-podium">Afficher le classement complet</button></div></div>`;
  document.body.appendChild(voile);
  sons.reveiller();
  [300, 600, 900].forEach((t, i) => setTimeout(() => sons.note(90 - i * 15, 0.25, "sine", 0.15), t));
  setTimeout(() => { if (!muet.actif) { confettis(["#ffcd75", "#3d8bff", "#e14b4b", "#f4f4f4"], 220, 8000); } sons.victoire(); }, 1400);
  voile.querySelector("#fermer-podium").addEventListener("click", () => { voile.classList.add("sortie"); setTimeout(() => voile.remove(), 400); });
}

async function rafraichir() {
  if (!courant) return;
  try { etat = await appel("GET", `tournois/${courant}`, null, admin[courant]); montrer(); }
  catch (err) { message($("msg-creer"), err.message, true); }
}

function montrer() {
  const ok = !!etat;
  for (const id of ["tournoi", "classement"]) $(id).hidden = !ok;
  if (!ok) { $("tableau").hidden = true; return; }
  $("titre-tournoi").textContent = etat.name;
  $("code").textContent = etat.code;
  $("phase").textContent = PHASES[etat.phase];
  const charges = etat.joueurs.filter((j) => j.programme).length;
  const cartes = { plaine: "la plaine", couloirs: "les couloirs", forteresse: "la forteresse" };
  $("infos").textContent = `${etat.size} cases · ${cartes[etat.carte] || etat.carte} · départs ${etat.departs === "fixe" ? "fixes" : "au hasard"} · ${etat.cycles} cycles · ${etat.joueurs.length} joueur(s), ${charges} programme(s) chargé(s) · ${etat.rencontres.length} rencontre(s) jouée(s)`;
  $("lien-spectateur").href = `./?t=${etat.code}`;
  $("finale").hidden = etat.phase !== "poule";
  $("reveler").hidden = etat.phase !== "finale";
  $("jouer-tour").hidden = etat.phase !== "finale" || !admin[courant];
  $("podium").hidden = etat.phase !== "fini";
  const tbody = $("tbody"), pos = avant(tbody);
  rendreClassement(tbody, etat, null, "admin");
  if (etat.phase === "poule") for (const tr of tbody.querySelectorAll("tr[data-id]")) {
    const j = etat.joueurs.find((x) => x.id === tr.dataset.id);
    tr.lastElementChild.insertAdjacentHTML("beforeend", ` <a href="#" data-retirer="${tr.dataset.id}" data-nom="${echap(j ? j.name : "")}" title="retirer ce joueur" style="margin-left:8px;color:var(--c2)">retirer</a>`);
  }
  apres(tbody, pos);
  const finaux = new Set(etat.tableau.tours.flat().flatMap((r) => r.matchs));
  rendreRencontres($("rencontres"), etat, (r) => !finaux.has(r.matchs[0]), etat.code, true);
  const sig = `${etat.code}:${etat.phase}:${etat.tableau.revele}/${etat.tableau.total}`;
  $("tableau").hidden = !etat.tableau.tours.length;
  if (etat.tableau.tours.length && sig !== signature) {
    rendreTableau($("tours"), etat, etat.code, true);
    if (etat.phase === "fini") {
      const finale = etat.tableau.tours.at(-1)[0];
      const nomC = (etat.joueurs.find((j) => j.id === finale.gagnant) || {}).name || "?";
      if (champion !== nomC) { champion = nomC; document.querySelectorAll(".champion").forEach((c) => c.remove()); $("tours").insertAdjacentHTML("beforebegin", `<div class="champion">Champion : ${echap(nomC)}</div>`); if (signature || retourDeSalle) podium(); }
    }
  }
  signature = sig;
}

rafraichir();
setInterval(rafraichir, 5000);
