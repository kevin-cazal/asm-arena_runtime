// Le panneau de debug (Kevin, 16/12) : tous les réglages (js/reglages.js) en curseurs, et à la
// fin le JSON de la configuration en cours. ?debug=1 l'ouvre. Pas de soin d'interface : il
// disparaîtra. monterDebug(conteneur) remplit l'élément donné.
import { R, DEFAUTS, DEFINITIONS, sauver, reinitialiser, exporter } from "./reglages.js";

export function monterDebug(conteneur) {
  conteneur.innerHTML = "";
  const titre = document.createElement("div"); titre.className = "debug-titre";
  titre.innerHTML = `<b>Debug · réglages</b> <button type="button" id="debug-defauts">Valeurs livrées</button> <button type="button" id="debug-copier">Copier le JSON</button> <span class="debug-note">Les réglages marqués « prochain Réinitialiser » s'appliquent au match suivant ; les autres tout de suite.</span>`;
  conteneur.appendChild(titre);
  const pre = document.createElement("pre"); pre.id = "debug-json";
  const lignes = {};
  const rafraichir = () => { for (const [g, k] of DEFINITIONS) { const l = lignes[g + "." + k]; if (l) { l.range.value = R[g][k]; l.num.value = R[g][k]; } } pre.textContent = exporter(); };
  let groupeCourant = null;
  for (const [g, k, libelle, min, max, pas] of DEFINITIONS) {
    if (g !== groupeCourant) { groupeCourant = g; const h = document.createElement("div"); h.className = "debug-groupe"; h.textContent = g; conteneur.appendChild(h); }
    const ligne = document.createElement("label"); ligne.className = "debug-ligne";
    const range = document.createElement("input"); range.type = "range"; range.min = min; range.max = max; range.step = pas; range.value = R[g][k];
    const num = document.createElement("input"); num.type = "number"; num.min = min; num.max = max; num.step = pas; num.value = R[g][k];
    const txt = document.createElement("span"); txt.textContent = `${libelle} (livré : ${DEFAUTS[g][k]})`;
    const poser = (v) => { if (!Number.isFinite(v)) return; R[g][k] = v; range.value = v; num.value = v; sauver(); pre.textContent = exporter(); };
    range.addEventListener("input", () => poser(Number(range.value)));
    num.addEventListener("change", () => poser(Number(num.value)));
    ligne.append(txt, range, num); conteneur.appendChild(ligne);
    lignes[g + "." + k] = { range, num };
  }
  const fin = document.createElement("div"); fin.className = "debug-groupe"; fin.textContent = "la configuration en cours (JSON)";
  conteneur.append(fin, pre);
  pre.textContent = exporter();
  titre.querySelector("#debug-defauts").addEventListener("click", () => { reinitialiser(); rafraichir(); });
  titre.querySelector("#debug-copier").addEventListener("click", () => { navigator.clipboard?.writeText(exporter()); });
  return { rafraichir };
}
