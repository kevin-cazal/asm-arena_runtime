// Les réglages de l'arène et du spectacle, tous au même endroit, lus au moment de servir (pas à
// l'import) : le panneau de debug (js/debug.js) les change en direct. DEFAUTS est la version
// livrée ; R est la version en cours (localStorage aa.reglages, s'il y en a une). Kevin, 16/12 :
// « un panneau de debug où je règle tous les paramètres, le juice compris ; à la fin le JSON de la
// configuration, je te le donne et tu en fais les valeurs par défaut ».
// Aucune dépendance : ce fichier tourne aussi dans node --test.
export const DEFAUTS = {
  juice: { facteur: 0.7, secousse: 1, particules: 1, confettis: 160, zoomCss: 1.6, zoomEntree: 250, zoomTenue: 400, zoomSortie: 300,
           tamponDuree: 1200, toastDuree: 2600, banniereDuree: 2100, popDuree: 260, trainee: 6, bandeauLignes: 3 },
  camera: { zoomPlantage: 2.4, zoomClone: 2.2, zoomSyscall: 2.2, zoomMemset: 1.8, zoomTete: 2.0, zoomIntro: 2.4,
            dureePlantage: 1600, dureeClone: 1400, dureeSyscall: 1200, dureeMemset: 1800, dureeTete: 1600, introEtape: 1400,
            glisse: 0.14, colonnesMin: 4, detailMin: 34 },
  ralenti: { facteurEffet: 0.2, intervalle: 2500, facteurIntro: 0.3, dureeIntro: 2800, decisifSeuil: 100, decisifFacteur: 0.2,
             decisifDuree: 2000, decisifAvant: 25, finCycles: 60, finFacteur: 0.3 },
  sons: { gain: 1, tempoMin: 110, tempoMax: 160 },
  moteur: { cycles: 2000, respawnDelay: 20, maxProcs: 4, memsetMax: 32, diviseurTaille: 4, quartDistance: 4,
            randomCycles: 4, forkCycles: 20, memsetParCycle: 2, spriteMaxLignes: 24, imagesParSeconde: 30 },
  // la piste « Monter le PC » (Kevin, 31/12 : vrais modèles, pièce, bloom, sons, guide, juice)
  pc: { qualite: 0, bloom: 0.55, bloomSeuil: 0.85, ombres: 1, lampe: 1.6, soleil: 1.4, intro: 1, guide: 1, sons: 1, secousse: 1, poussiere: 1, chaleurOndes: 1, crtCourbure: 0.08, crtLignes: 0.16 },
};

// Ce que le panneau montre : groupe, clé, libellé, bornes. Une note dit quand ça s'applique.
export const DEFINITIONS = [
  ["juice", "facteur", "Facteur de juice (secousses, zooms, particules, confettis)", 0, 2, 0.05],
  ["juice", "secousse", "Force des secousses (× facteur)", 0, 3, 0.1],
  ["juice", "particules", "Quantité de particules (× facteur)", 0, 3, 0.1],
  ["juice", "confettis", "Confettis à la victoire (× facteur)", 0, 600, 10],
  ["juice", "zoomCss", "Coup de zoom (arène) : force", 1, 3, 0.05],
  ["juice", "zoomEntree", "Coup de zoom : entrée (ms)", 0, 2000, 10],
  ["juice", "zoomTenue", "Coup de zoom : tenue (ms)", 0, 3000, 10],
  ["juice", "zoomSortie", "Coup de zoom : sortie (ms)", 0, 2000, 10],
  ["juice", "tamponDuree", "Tampons (PLANTÉ, CLONE…) : durée (ms)", 100, 5000, 50],
  ["juice", "toastDuree", "Toasts : durée (ms)", 300, 10000, 100],
  ["juice", "banniereDuree", "Bannières (PRISE DE TÊTE…) : durée (ms)", 300, 10000, 100],
  ["juice", "popDuree", "Case écrite qui saute : durée (ms)", 0, 2000, 10],
  ["juice", "trainee", "Traînée du compteur ordinal : cases", 0, 12, 1],
  ["juice", "bandeauLignes", "Bandeau de commentaires : lignes", 1, 10, 1],
  ["camera", "zoomIntro", "Caméra auto : zoom sur les départs", 1, 4, 0.05],
  ["camera", "introEtape", "Caméra auto : durée par départ (ms)", 0, 5000, 50],
  ["camera", "zoomPlantage", "Caméra : zoom sur un plantage", 1, 4, 0.05],
  ["camera", "dureePlantage", "Caméra : durée sur un plantage (ms)", 0, 5000, 50],
  ["camera", "zoomClone", "Caméra : zoom sur un clone", 1, 4, 0.05],
  ["camera", "dureeClone", "Caméra : durée sur un clone (ms)", 0, 5000, 50],
  ["camera", "zoomSyscall", "Caméra : zoom sur un appel système", 1, 4, 0.05],
  ["camera", "dureeSyscall", "Caméra : durée sur un appel système (ms)", 0, 5000, 50],
  ["camera", "zoomMemset", "Caméra : zoom sur un remplissage", 1, 4, 0.05],
  ["camera", "dureeMemset", "Caméra : durée sur un remplissage (ms)", 0, 5000, 50],
  ["camera", "zoomTete", "Caméra : zoom sur une prise de tête", 1, 4, 0.05],
  ["camera", "dureeTete", "Caméra : durée sur une prise de tête (ms)", 0, 5000, 50],
  ["camera", "glisse", "Caméra : vitesse de glissement (0 lent, 1 immédiat)", 0.02, 1, 0.01],
  ["camera", "colonnesMin", "Zoom + : au plus jusqu'à (cases par ligne)", 1, 64, 1],
  ["camera", "detailMin", "Mots et numéros à partir de (px de case)", 0, 120, 1],
  ["ralenti", "facteurEffet", "Ralenti pendant un effet (× la vitesse)", 0.02, 1, 0.01],
  ["ralenti", "intervalle", "Au plus un ralenti d'effet toutes les (ms)", 0, 20000, 100],
  ["ralenti", "facteurIntro", "Ralenti au lancement (rejeu)", 0.02, 1, 0.01],
  ["ralenti", "dureeIntro", "Ralenti au lancement : durée (ms)", 0, 10000, 100],
  ["ralenti", "decisifSeuil", "Moment décisif : ignoré avant le cycle", 0, 2000, 10],
  ["ralenti", "decisifAvant", "Moment décisif : cycles de ralenti avant", 0, 200, 1],
  ["ralenti", "decisifFacteur", "Moment décisif : ralenti", 0.02, 1, 0.01],
  ["ralenti", "decisifDuree", "Moment décisif : durée (ms)", 0, 10000, 100],
  ["ralenti", "finCycles", "Fin de match : ralenti sur les derniers cycles", 0, 500, 5],
  ["ralenti", "finFacteur", "Fin de match : ralenti", 0.02, 1, 0.01],
  ["sons", "gain", "Volume des sons (×)", 0, 3, 0.05],
  ["pc", "qualite", "PC : qualité (0 auto, 1 haute, 2 basse)", 0, 2, 1],
  ["pc", "bloom", "PC : bloom (force)", 0, 2, 0.05],
  ["pc", "bloomSeuil", "PC : bloom (seuil de luminosité)", 0, 1, 0.01],
  ["pc", "ombres", "PC : ombres (0 non, 1 oui)", 0, 1, 1],
  ["pc", "lampe", "PC : lampe de bureau (intensité)", 0, 5, 0.1],
  ["pc", "soleil", "PC : soleil par la fenêtre (intensité)", 0, 5, 0.1],
  ["pc", "intro", "PC : intro caméra au chargement (0 non, 1 oui)", 0, 1, 1],
  ["pc", "guide", "PC : guide (0 rien, 1 fantôme et cible)", 0, 1, 1],
  ["pc", "sons", "PC : sons (0 non, 1 oui)", 0, 1, 1],
  ["pc", "secousse", "PC : secousses de caméra (×)", 0, 3, 0.1],
  ["pc", "poussiere", "PC : poussière et éclats (×)", 0, 3, 0.1],
  ["pc", "chaleurOndes", "PC : ondes de chaleur (0 non, 1 oui)", 0, 1, 1],
  ["pc", "crtCourbure", "PC : écran CRT, courbure", 0, 0.4, 0.01],
  ["pc", "crtLignes", "PC : écran CRT, lignes de balayage", 0, 0.6, 0.01],
  ["sons", "tempoMin", "Musique : tempo au début", 40, 240, 1],
  ["sons", "tempoMax", "Musique : tempo à la fin", 40, 300, 1],
  ["moteur", "cycles", "Cycles par match (prochain Réinitialiser)", 10, 100000, 10],
  ["moteur", "respawnDelay", "Redémarrage après un plantage : cycles (prochain Réinitialiser)", 0, 500, 1],
  ["moteur", "maxProcs", "Programmes par couleur, clones compris (prochain Réinitialiser)", 1, 32, 1],
  ["moteur", "memsetMax", "SYS memset : cases au plus (prochain Réinitialiser)", 1, 512, 1],
  ["moteur", "memsetParCycle", "SYS memset : cases par cycle", 1, 16, 1],
  ["moteur", "randomCycles", "SYS random : cycles", 0, 100, 1],
  ["moteur", "forkCycles", "SYS fork : cycles", 0, 200, 1],
  ["moteur", "spriteMaxLignes", "SYS sprite : lignes au plus", 1, 64, 1],
  ["moteur", "diviseurTaille", "Taille de code au plus : mémoire ÷ (prochain Réinitialiser)", 1, 16, 1],
  ["moteur", "quartDistance", "Départs au hasard : écart minimal = mémoire ÷ (prochain Réinitialiser)", 2, 16, 1],
  ["moteur", "imagesParSeconde", "Mode libre : images par seconde (SYS vsync)", 1, 120, 1],
];

const CLE = "aa.reglages";
const copie = (o) => JSON.parse(JSON.stringify(o));
export const R = copie(DEFAUTS);

function fusionner(cible, source) {
  for (const g of Object.keys(cible)) if (source && source[g]) for (const k of Object.keys(cible[g])) if (typeof source[g][k] === "number") cible[g][k] = source[g][k];
}
export function charger() {
  try { const s = JSON.parse(globalThis.localStorage?.getItem(CLE) || "null"); fusionner(R, s); } catch { /* rien */ }
  return R;
}
export function sauver() { try { globalThis.localStorage?.setItem(CLE, JSON.stringify(R)); } catch { /* rien */ } }
export function reinitialiser() { fusionner(R, DEFAUTS); sauver(); }
export function exporter() { return JSON.stringify(R, null, 2); }
charger();
