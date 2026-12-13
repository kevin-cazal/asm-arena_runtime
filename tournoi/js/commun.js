// Ce que les trois pages du tournoi partagent : l'API, la mémoire du navigateur, le rendu
// du classement, des rencontres et du tableau final.
export const API = "api/";

export async function appel(methode, chemin, corps, token) {
  const r = await fetch(API + chemin, {
    method: methode, headers: { "Content-Type": "application/json", ...(token ? { "X-Token": token } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  const data = await r.json().catch(() => ({ message: "Réponse illisible." }));
  if (!r.ok) throw new Error(data.message || `Erreur ${r.status}`);
  return data;
}

export function lire(cle, defaut) { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; } }
export function ecrire(cle, v) { try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* navigation privée */ } }

export function message(el, texte, erreur = false) {
  el.textContent = texte || ""; el.hidden = !texte; el.classList.toggle("erreur", !!erreur);
}

export const PHASES = { poule: "poule : chargements ouverts", finale: "finale en cours", fini: "tournoi terminé : tous les matchs se rejouent" };

export function lienRejeu(code, matchId, texte) {
  return `<a href="rejeu?t=${encodeURIComponent(code)}&m=${encodeURIComponent(matchId)}" target="_blank">${texte}</a>`;
}

export function rendreClassement(tbody, etat, moi, colonnes = "joueur", fleches = {}) {
  const noms = Object.fromEntries(etat.joueurs.map((j) => [j.id, j]));
  tbody.innerHTML = etat.classement.map((p, i) => {
    const prog = noms[p.id] && noms[p.id].programme ? "chargé" : "—";
    const cols = colonnes === "admin"
      ? `<td>${prog}</td><td class="num">${p.points}</td><td class="num">${p.cases}</td><td class="num">${p.rencontres}</td>`
      : `<td class="num">${p.points}</td><td class="num">${p.cases}</td><td class="num">${p.rencontres}</td><td class="num">${p.gagnees}</td>`;
    const fl = fleches[p.id] ? `<span class="fleche ${fleches[p.id] > 0 ? "haut" : "bas"}">${fleches[p.id] > 0 ? "▲ +" + fleches[p.id] : "▼ " + fleches[p.id]}</span>` : "";
    return `<tr data-id="${p.id}" class="${p.id === moi ? "moi" : ""} rang${i + 1}"><td class="num">${i + 1}${fl}</td><td>${nomAvec(noms[p.id] || p)}</td>${cols}</tr>`;
  }).join("");
}

export function rendreRencontres(el, etat, filtre, code, peutVoir) {
  const js = Object.fromEntries(etat.joueurs.map((j) => [j.id, j]));
  const liste = etat.rencontres.filter(filtre);
  el.innerHTML = liste.length ? liste.map((r) => {
    const bx = r.bilan[r.x], by = r.bilan[r.y];
    const g = r.bilan.gagnant;
    const liens = peutVoir ? `${lienRejeu(code, r.matchs[0], "aller")} · ${lienRejeu(code, r.matchs[1], "retour")}` : "";
    return `<div class="rencontre" data-rencontre="${r.matchs[0]}"><span class="${g === r.x ? "gagnant" : ""}">${nomAvec(js[r.x])}</span><span class="vs">${bx.points} – ${by.points}</span><span class="${g === r.y ? "gagnant" : ""}">${nomAvec(js[r.y])}</span><span class="vs">cases ${bx.cases} – ${by.cases}</span><span>${liens}</span></div>`;
  }).join("") : "<p class=\"phase\">Pas encore de rencontre.</p>";
}

export function rendreTableau(el, etat, code, peutVoir) {
  const js = Object.fromEntries(etat.joueurs.map((j) => [j.id, j]));
  const titres = { 4: "quarts", 2: "demi-finales", 1: "finale" };
  el.innerHTML = etat.tableau.tours.map((tour, ti) => `<div class="tour" data-tour="${ti}"><h3>${titres[tour.length] || "tour"}</h3>` + tour.map((r) => {
    const bx = r.bilan[r.x], by = r.bilan[r.y];
    return `<div class="match-final ${r.gagnant ? "jouee" : ""}" data-matchs="${r.matchs.join(",")}"><div class="j ${r.gagnant === r.x ? "g" : ""}"><span>${nomAvec(js[r.x])}</span><span class="pts">${bx.points} · ${bx.cases} cases</span></div>` +
           `<div class="j ${r.gagnant === r.y ? "g" : ""}"><span>${nomAvec(js[r.y])}</span><span class="pts">${by.points} · ${by.cases} cases</span></div>` +
           (peutVoir ? `<div class="liens">${lienRejeu(code, r.matchs[0], "rejouer l'aller")} · ${lienRejeu(code, r.matchs[1], "le retour")}</div>` : "") + `</div>`;
  }).join("") + "</div>").join("") + (etat.tableau.revele < etat.tableau.total ? `<div class="tour"><h3>à venir</h3><div class="match-final attente"><div class="j"><span>${etat.tableau.total - etat.tableau.revele} tour(s) à révéler</span></div></div></div>` : "");
}

export function echap(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

// Le visage d'un programme : 8 × 8, symétrique, tiré de son empreinte (12 hex = 48 bits ;
// 4 colonnes × 8 lignes = 32 bits de motif, 16 bits de teinte). Un SVG en data URI.
export function avatar(hash, taille = 22, couleur = null) {
  if (!hash) return "";
  const bits = parseInt(hash.slice(0, 8), 16), teinte = parseInt(hash.slice(8, 12), 16) % 360;
  const fill = couleur || `hsl(${teinte} 70% 62%)`;
  let rects = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
    if ((bits >>> (y * 4 + x)) & 1) rects += `<rect x="${x}" y="${y}" width="1" height="1"/><rect x="${7 - x}" y="${y}" width="1" height="1"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" shape-rendering="crispEdges"><rect width="8" height="8" fill="#12141c"/><g fill="${fill}">${rects}</g></svg>`;
  return `<img class="avatar" width="${taille}" height="${taille}" alt="" src="data:image/svg+xml;utf8,${encodeURIComponent(svg)}">`;
}

export function nomAvec(j, taille = 22) {
  if (!j) return "?";
  return `${avatar(j.avatar, taille)}${echap(j.name)}`;
}
