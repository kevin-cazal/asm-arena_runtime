// La disposition des panneaux : dockview, comme les autres runtimes de l'organisation
// (tic80-web-editor, voxel-world, miniasm). Quatre panneaux que l'élève peut redimensionner
// et déplacer par leur onglet : le code, l'arène (parties 1 et 2), l'écran (partie 3), les
// dernières instructions. L'arène et l'écran sont deux onglets du même groupe : l'étape de la
// plateforme met le bon devant, et un clic sur l'onglet change de mode (Kevin, 16/12).
// dockview-core est vendu en UMD dans vendor/ (window["dockview-core"]) ; s'il manque, la
// page garde ses panneaux les uns sous les autres.
const CLE = "aa.disposition";
const VERSION = 2;    // à changer quand les panneaux changent (2 : les titres des onglets) : une disposition ancienne est ignorée
const TITRES = { code: "Ton programme", arene: "Mode arène", ecran: "Mode libre", trace: "Dernières instructions" };

function onglet() {
  const element = document.createElement("div");
  element.className = "onglet";
  return { element, init({ title }) { element.textContent = title; } };
}

export function monterDisposition(hote, { surOnglet }) {
  const dv = window["dockview-core"] || window.dockviewCore;
  if (!dv || !hote) return null;
  const api = dv.createDockview(hote, {
    theme: dv.themeDark,
    defaultRenderer: "always",            // les panneaux cachés restent dans la page : ui.js les atteint par id
    disableFloatingGroups: true,
    defaultTabComponent: "onglet",
    createTabComponent: () => onglet(),
    createComponent: ({ name }) => {
      // un panneau inconnu (disposition enregistrée par une autre version) reçoit une boîte vide
      // plutôt que de faire planter la page
      let element = document.getElementById("panneau-" + name);
      if (!element) { element = document.createElement("div"); element.id = "panneau-" + name; element.className = "panneau"; }
      element.hidden = false; element.classList.add("dock");
      return { element, init() {} };
    },
  });
  const ouvrir = (id, position, taille = {}) => api.addPanel({ id, component: id, title: TITRES[id], position, ...taille });
  function parDefaut() {
    const largeur = hote.clientWidth || 1200, hauteur = hote.clientHeight || 700;
    ouvrir("code");
    ouvrir("arene", { referencePanel: "code", direction: "right" }, { initialWidth: Math.round(largeur * 0.6) });
    ouvrir("ecran", { referencePanel: "arene", direction: "within" });
    ouvrir("trace", { referencePanel: "code", direction: "below" }, { initialHeight: Math.round(hauteur * 0.24) });
    api.getPanel("arene")?.api.setActive();
  }
  // Les éléments adoptés par un panneau sont retirés de la page quand le panneau disparaît :
  // avant de vider la disposition, on les remet dans #contenus pour pouvoir les réadopter.
  const ranger = () => { const c = document.getElementById("contenus"); if (!c) return; for (const el of document.querySelectorAll("[id^='panneau-']")) c.appendChild(el); };
  let restauree = false;
  try {
    const s = JSON.parse(localStorage.getItem(CLE));
    if (s && s.version === VERSION && s.disposition) {
      api.fromJSON(s.disposition);
      // il faut les quatre panneaux ; un panneau de plus (le debug) est gardé
      restauree = Object.keys(TITRES).every((id) => api.getPanel(id));
    }
  } catch { restauree = false; }
  if (!restauree) { ranger(); try { api.clear(); } catch { /* rien */ } parDefaut(); }
  const completer = () => { for (const id of Object.keys(TITRES)) if (!api.getPanel(id)) ouvrir(id, { direction: "right" }); };
  completer();
  api.onDidRemovePanel(() => queueMicrotask(completer));
  let minuteur = null;
  api.onDidLayoutChange(() => { clearTimeout(minuteur); minuteur = setTimeout(() => { try { localStorage.setItem(CLE, JSON.stringify({ version: VERSION, disposition: api.toJSON() })); } catch { /* rien */ } }, 300); });
  // (dans cette version, l'événement arrive sans son panneau : on lit l'actif sur l'API)
  api.onDidActivePanelChange(() => { const p = api.activePanel; if (p && (p.id === "arene" || p.id === "ecran")) surOnglet(p.id); });
  api.montrer = (id) => api.getPanel(id)?.api.setActive();
  return api;
}
