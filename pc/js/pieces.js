// Le catalogue des pièces (Kevin, 26/12, page « PC Boutique et pièces », tout en A) : trois
// paliers par type, les specs, l'énergie (W), la chaleur, le prix. Le palier 0 est la pièce de
// départ, bridée : la boutique donne une raison d'acheter. Les primes : ce que rapporte chaque
// objectif atteint dans la machine (une fois chacun). La revente : la moitié du prix.
export const CATALOGUE = {
  cpu: { nom: "Processeur", paliers: [
    { nom: "Processeur 300", spec: "300 cycles/s", cycles: 300, watts: 20, chaleur: 1, prix: 0 },
    { nom: "Processeur 1500", spec: "1500 cycles/s", cycles: 1500, watts: 45, chaleur: 2, prix: 300 },
    { nom: "Processeur 6000", spec: "6000 cycles/s", cycles: 6000, watts: 90, chaleur: 3, prix: 900 } ] },
  ram: { nom: "Mémoire", paliers: [
    { nom: "Barrette 4 Ki", spec: "4096 cases", cases: 4096, watts: 5, prix: 0 },
    { nom: "Barrette 8 Ki", spec: "8192 cases", cases: 8192, watts: 10, prix: 250 },
    { nom: "Barrette 16 Ki", spec: "16384 cases", cases: 16384, watts: 15, prix: 700 } ] },
  lecteur: { nom: "Lecteur de disquette", paliers: [
    { nom: "Lecteur 64", spec: "disquettes de 64 mots", mots: 64, watts: 10, prix: 0 },
    { nom: "Lecteur 256", spec: "disquettes de 256 mots", mots: 256, watts: 10, prix: 200 },
    { nom: "Lecteur 1024", spec: "disquettes de 1024 mots", mots: 1024, watts: 15, prix: 500 } ] },
  alim: { nom: "Bloc d'alimentation", paliers: [
    { nom: "Bloc 120 W", spec: "120 W", watts: 0, fournit: 120, prix: 0 },
    { nom: "Bloc 250 W", spec: "250 W", watts: 0, fournit: 250, prix: 200 },
    { nom: "Bloc 500 W", spec: "500 W", watts: 0, fournit: 500, prix: 450 } ] },
  refroidissement: { nom: "Refroidissement", paliers: [
    { nom: "Radiateur", spec: "absorbe la chaleur 1", absorbe: 1, watts: 0, prix: 0 },
    { nom: "Radiateur et ventilateur", spec: "absorbe la chaleur 2", absorbe: 2, watts: 5, prix: 150 },
    { nom: "Watercooling", spec: "absorbe la chaleur 3", absorbe: 3, watts: 15, prix: 400 } ] },
  boitier: { nom: "Boîtier", paliers: [
    { nom: "Boîtier beige", spec: "tôle beige", watts: 0, prix: 0 },
    { nom: "Boîtier noir", spec: "noir mat", watts: 0, prix: 100 },
    { nom: "Boîtier transparent RGB", spec: "transparent, bande de LED", watts: 0, prix: 300 } ] },
};
// Les types qui passent par le plateau (à monter avec le geste de la partie 1) ; le boîtier se change directement.
export const TYPES_PLATEAU = ["cpu", "refroidissement", "ram", "lecteur", "alim"];
export const PRIMES = {
  allume: { credits: 50, libelle: "la machine est allumée" },
  moniteur: { credits: 50, libelle: "le moniteur répond" },
  depot: { credits: 100, libelle: "premier dépôt en mémoire" },
  lancement: { credits: 150, libelle: "premier programme lancé" },
  charge: { credits: 100, libelle: "première disquette chargée" },
  tuyau: { credits: 200, libelle: "premier tuyau" },
};
export const revente = (prix) => (prix ? Math.round(prix / 2) : 25);
export const palier = (type, k) => CATALOGUE[type].paliers[k];
// La chaleur : la température monte quand le processeur chauffe plus que le refroidissement
// n'absorbe, descend sinon ; au-dessus de 70 la vitesse est divisée par 2, au-dessus de 90 par 4.
export const CHALEUR = { vitesse: 1.75, chargeRepos: 0.15, seuils: [[90, 0.25], [70, 0.5]] };
export const facteurChaleur = (t) => { for (const [s, f] of CHALEUR.seuils) if (t > s) return f; return 1; };
