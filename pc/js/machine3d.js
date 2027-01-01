// La machine en 3D (three.js) : le bureau, la carte mère et ses supports, le plateau des pièces,
// l'écran, le clavier, les prises, le boîtier. Kevin, 17/12 : pas de glisser libre, des rotations
// de 90° et des détrompeurs. Kevin, 26/12 : plus de collisions, une pièce choisie est surlignée,
// une infobulle nomme ce qu'on survole, la rotation tourne toujours dans le même sens, l'étape
// « brancher » (écran, clavier, bloc d'alimentation), le boîtier qui se pose seul, la caméra qui
// plonge sur l'écran à l'allumage. Puis la boutique (page « PC Boutique et pièces ») : chaque
// pièce a un type et un palier (pc/js/pieces.js), une pièce achetée arrive sur le plateau, une
// pièce remplacée y retourne, le refroidissement se pose sur le processeur, les ventilateurs
// tournent avec la température, trois boîtiers.
// Kevin, 1/1 (page « PC Expérience ») : on clique une pièce puis son support, ou on la glisse
// jusqu'à lui ; Échap, le clic droit ou un clic hors cible la reposent sur le plateau.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import * as TEX from "./textures.js";
import { CATALOGUE } from "./pieces.js";
import { modele } from "./modeles.js";
import { materiauCRT } from "./crt.js";
import { R } from "../../js/reglages.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = { piste: "#c9a63c", support: "#3a3f55", noir: "#111318", cpu: "#9aa5c1", ram: "#1d2b53", lecteur: "#c2c3c7", nappe: "#6b7590", or: "#ffcd75", alerte: "#e14b4b", ok: "#a7f070", plastique: "#2b2f3c", ecran: "#3d8bff", clavier: "#8b5cf6", alim: "#ebe6d8" };
const ACCENT = ["#9aa5c1", "#3d8bff", "#ffcd75"];   // la couleur d'un palier : gris, bleu, or
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.1, ...o });
const boite = (w, h, d, c, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), c instanceof THREE.Material ? c : mat(c, o)); m.castShadow = m.receiveShadow = true; return m; };
const cylindre = (r, h, c, n = 24) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, n), c instanceof THREE.Material ? c : mat(c)); m.castShadow = m.receiveShadow = true; return m; };
const plaque = (w, d, texte, accent, sous) => new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), mat("#ffffff", { map: TEX.plaque(texte, accent, sous), roughness: 0.8 }));
const facile = (k) => 1 - Math.pow(1 - k, 3);
const doux = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
// Un trapèze (la prise de l'écran, façon D-sub) : extrudé vers le haut.
function trapeze(haut, bas, prof, h) {
  const s = new THREE.Shape(); s.moveTo(-haut / 2, -prof / 2); s.lineTo(haut / 2, -prof / 2); s.lineTo(bas / 2, prof / 2); s.lineTo(-bas / 2, prof / 2); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return g;
}
// Un ventilateur : un anneau et trois pales (le groupe `helice` tourne).
function ventilateur(r) {
  const g = new THREE.Group(); const anneau = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 8, 24), mat(C.plastique)); anneau.rotation.x = Math.PI / 2; g.add(anneau);
  const helice = new THREE.Group(); for (let k = 0; k < 3; k++) { const p = boite(r * 0.9, 0.03, 0.2, "#c2c3c7"); p.position.x = r * 0.45; const pivot = new THREE.Group(); pivot.rotation.y = (k * 2 * Math.PI) / 3; pivot.add(p); helice.add(pivot); }
  const moyeu = cylindre(0.12, 0.08, C.plastique, 12); helice.add(moyeu); g.add(helice); g.helice = helice; return g;
}

// Les types de pièces : le nom du support, où la pièce se pose, où elle attend sur le plateau.
// Kevin, 1/1 : plus de rotation ni de détrompeur à aligner (« pain in the neck ») : on clique la
// pièce, on clique son support, elle se pose. Les repères dorés restent, en décor.
export const TYPES = {
  cpu: { support: "Support du processeur", supportLe: "le support du processeur", supportDetail: "le carré creux sur la carte", cible: V(-1.6, 0.19, -0.9), attente: V(-5.4, -0.26, -4.7), rotation: 0, cle: false, raison: "", etape: "cpu" },
  refroidissement: { support: "Le processeur", supportLe: "le processeur", supportDetail: "le radiateur se pose dessus", cible: V(-1.6, 0.37, -0.9), attente: V(-5.4, -0.26, -3.1), rotation: 0, cle: false, raison: "", etape: "radiateur" },
  ram: { support: "Fente de la barrette", supportLe: "la fente de la barrette", supportDetail: "la longue fente noire", cible: V(1.1, 0.2, 0.1), attente: V(-5.4, -0.26, -1.0), rotation: 0, cle: false, raison: "", etape: "ram" },
  lecteur: { support: "Connecteur de la nappe", supportLe: "le connecteur de la nappe", supportDetail: "la rangée de broches à côté de la baie", cible: V(2.4, 0.17, 1.3), attente: V(-5.4, -0.26, 2.1), rotation: 0, cle: false, raison: "", etape: "lecteur" },
  ecran: { nom: "Prise de l'écran", detail: "la sortie : ce que la machine affiche", support: "Port de l'écran", supportLe: "le port bleu de l'écran", supportDetail: "le port VGA bleu", cible: V(0.2, 0.2, -2.0), attente: V(0.4, -0.22, -3.6), rotation: 0, cle: false, raison: "", etape: "brancher" },
  clavier: { nom: "Prise du clavier", detail: "l'entrée : ce que tu tapes", support: "Port du clavier", supportLe: "le port violet du clavier", supportDetail: "le port PS/2 violet", cible: V(-2.6, 0.2, -2.0), attente: V(-2.8, -0.22, -3.6), rotation: 0, cle: false, raison: "", etape: "brancher" },
  alim: { support: "Connecteur d'alimentation", supportLe: "le connecteur d'alimentation", supportDetail: "le connecteur ATX blanc à 24 broches", cible: V(2.1, 0.24, -2.0), attente: V(-5.4, -0.26, 5.5), rotation: 0, cle: false, raison: "", etape: "brancher" },
};
// Ce qu'il faut pour que la machine soit montée.
export const MONTAGE = ["cpu", "refroidissement", "ram", "lecteur", "ecran", "clavier", "alim"];
const PLATEAU = ["cpu", "refroidissement", "ram", "lecteur", "alim"];
const DETAILS = { cpu: (p) => `exécute ${p.cycles} instructions par seconde`, ram: (p) => `${p.cases} cases, vides à l'allumage`, lecteur: (p) => `lit des disquettes de ${p.mots} mots au plus`, alim: (p) => `fournit ${p.fournit} W à la carte mère`, refroidissement: (p) => `absorbe la chaleur ${p.absorbe}` };
const VUE = { position: V(2.8, 15.0, 19.0), cible: V(0.8, 0.0, 0.6) };
const ECRAN = { centre: V(-0.6, 2.75, -5.17), largeur: 3.9, hauteur: 2.9 };
// Les vues de la caméra : l'établi (le départ), la carte mère de dessus, l'écran de près.
const VUES = { carte: { position: V(0.8, 9.4, 4.2), cible: V(1.0, 0, -0.2) } };
// L'échelle de la scène : une unité = 5 cm (la carte mère fait 6 × 5 unités, 30 × 25 cm). Le bureau
// fait 75 cm de haut (15 unités sous le plateau), la pièce 2,5 m sous plafond.
export const UNITE_CM = 5;
const SALLE = { sol: -0.34 - 15, murFond: -22, murGauche: -26, murDroit: 26, murDevant: 30, plafond: -0.34 - 15 + 50 };

export class Machine3D {
  // canvas : où dessiner ; textureCanvas : le canvas de l'écran texte ; sur(evt) : ce qui se passe
  constructor(canvas, textureCanvas, sur = () => {}) {
    this.sur = sur; this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); this.renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.2;
    this.scene = new THREE.Scene(); this.scene.background = TEX.fond(); this.scene.fog = new THREE.Fog("#242a44", 18, 34);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100); this.camera.position.copy(VUE.position);
    this.controls = new OrbitControls(this.camera, canvas); this.controls.target.copy(VUE.cible); this.controls.enableDamping = true; this.controls.dampingFactor = 0.15;   // court : la scène s'arrête avec la souris (g03) this.controls.maxPolarAngle = 1.45; this.controls.minDistance = 4; this.controls.maxDistance = 22;
    this.scene.add(new THREE.HemisphereLight("#dfe6ff", "#4a3e36", 1.0));
    const plafonnier = new THREE.PointLight("#fff6e8", 400, 90, 1.6); plafonnier.position.set(1, 28, 3); this.scene.add(plafonnier);
    // le soleil entre par la fenêtre, à gauche
    const soleil = new THREE.DirectionalLight("#fff1dc", R.pc.soleil); soleil.position.set(-22, 20, -6); soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048);
    Object.assign(soleil.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 }); soleil.shadow.bias = -0.0004; soleil.shadow.normalBias = 0.02; soleil.shadow.camera.updateProjectionMatrix(); this.scene.add(soleil); this.soleil = soleil;
    const contre = new THREE.DirectionalLight("#9ab0ff", 0.35); contre.position.set(8, 5, 6); this.scene.add(contre);
    // le rendu : la passe de rendu, le bloom (seulement ce qui brille), la sortie
    this.composer = new EffectComposer(this.renderer); this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(800, 600), R.pc.bloom, 0.45, R.pc.bloomSeuil); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.qualite = { bloom: true, ombres: true, mesure: [], decidee: R.pc.qualite !== 0 };
    this.guide = { halo: null, fantome: null, type: null }; this.secousse = null; this.poussieres = []; this.ondes = []; this.rampeVentilo = 0;
    this.modeles = {}; this.decor = []; this.notes = [];
    this.raycaster = new THREE.Raycaster(); this.pointeur = new THREE.Vector2();
    this.anims = []; this.cliquables = []; this.selection = null; this.survol = null; this.zoome = false; this.vol = null;
    this.verrou = false;          // la machine tourne : on ne touche pas aux pièces
    this.temperature = 0;         // 0 à 100, la page la met à jour : les ventilateurs suivent
    this.etat = { cpu: null, refroidissement: null, ram: null, lecteur: null, ecran: null, clavier: null, alim: null, disquette: null, allume: false, boitier: false, boitierRetire: false, palierBoitier: 0 };
    this.pieces = {};
    this.construire(textureCanvas); this.construireSalle();
    const demandee = new URLSearchParams(location.search).get("qualite");   // ?qualite=basse : les tests, les machines faibles
    if (demandee) this.qualite.decidee = true;
    this.appliquerQualite(demandee === "basse" || (!demandee && R.pc.qualite === 2) ? "basse" : "haute");
    // le chargement (modèles et textures) : la page affiche où il en est (p01)
    THREE.DefaultLoadingManager.onProgress = (url, n, total) => this.sur({ type: "chargement", n, total });
    THREE.DefaultLoadingManager.onLoad = () => this.sur({ type: "chargement", fini: true });
    this.pret = this.habiller().catch((e) => { console.warn("modèles 3D :", e); });
    // l'intro : la caméra entre dans la pièce et se pose sur l'établi (une fois par session)
    if (R.pc.intro && !sessionStorage.getItem("pc.intro")) { sessionStorage.setItem("pc.intro", "1"); this.camera.position.set(16, 6, 28); this.controls.target.set(-2, 1, 2); this.camera.lookAt(this.controls.target); this.controls.enabled = false; this.introVol = this.voler(VUE.position, VUE.cible, 2400).then(() => { this.controls.enabled = true; this.introVol = null; }); }
    // Le pointeur (Kevin, 1/1, g01 : les deux gestes marchent). Un clic (enfoncé puis relâché sans
    // bouger) agit sur ce qu'il touche. Un glisser qui part d'une pièce du plateau la prend et la fait
    // suivre le pointeur ; relâchée sur sa cible elle se pose, ailleurs elle reste en main. Un glisser
    // qui part d'autre chose fait tourner la caméra (OrbitControls regarde `enabled`, coupé ici avant
    // lui : l'écouteur est en capture). Le clic droit repose la pièce en main (g02).
    canvas.addEventListener("pointerdown", (e) => {
      this.depart = [e.clientX, e.clientY]; this.glisse = null;
      if (e.button !== 0 || this.vol || this.zoome || this.introVol) return;
      const t = this.toucher(e), p = t && t.u.role === "piece" && this.pieces[t.u.id];
      if (p && !p.posee && !this.verrou) { this.glisse = { id: p.id, debut: false, pointerId: e.pointerId }; this.controls.enabled = false; }
    }, true);
    canvas.addEventListener("pointermove", (e) => {
      this.dernierPointeur = e;
      const g = this.glisse; if (!g || !this.depart) return;
      if (!g.debut) {
        if (Math.hypot(e.clientX - this.depart[0], e.clientY - this.depart[1]) < 6) return;
        g.debut = true; try { canvas.setPointerCapture(e.pointerId); } catch { /* rien */ }
        if (this.selection !== g.id) this.prendre(g.id, { cadrer: false, lever: false }); else { clearTimeout(this.retourTimer); this.retourPrevu = false; }
      }
      this.suivre(g.id, e);
    });
    canvas.addEventListener("pointerup", (e) => {
      const g = this.glisse; this.glisse = null;
      this.controls.enabled = !this.vol && !this.zoome && !this.introVol;
      if (g && g.debut) { try { canvas.releasePointerCapture(g.pointerId); } catch { /* rien */ } this.deposer(g.id, e); }
      else if (this.depart && Math.hypot(e.clientX - this.depart[0], e.clientY - this.depart[1]) < 6 && e.button === 0) this.clic(e);
      this.depart = null;
    });
    canvas.addEventListener("pointercancel", () => { const g = this.glisse; this.glisse = null; this.depart = null; this.controls.enabled = !this.vol && !this.zoome && !this.introVol; if (g && g.debut) { const p = this.pieces[g.id]; if (p && !p.posee) this.glisser(p.groupe, p.repos.clone().add(V(0, 0.6, 0)), 300); } });
    canvas.addEventListener("contextmenu", (e) => { e.preventDefault(); this.reposer(); });
    canvas.addEventListener("pointerleave", () => { this.dernierPointeur = null; this.survoler(null); });
    this.redimensionner(); new ResizeObserver(() => this.redimensionner()).observe(canvas.parentElement || canvas);
  }
  redimensionner() {
    const el = this.canvas.parentElement || this.canvas; const w = Math.max(200, el.clientWidth), h = Math.max(200, el.clientHeight);
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.composer) { this.composer.setSize(w, h); this.bloom.setSize(w, h); }
  }

  // ─── La scène ───────────────────────────────────────────────────────────
  construire(textureCanvas) {
    const s = this.scene;
    // le bureau et le tapis sous la carte
    // le plan de travail provisoire (le modèle du bureau le remplace quand il est chargé) et le tapis antistatique
    this.planProvisoire = new THREE.Mesh(new THREE.PlaneGeometry(30, 22), mat("#ffffff", { map: TEX.bois(), roughness: 0.85 })); this.planProvisoire.rotation.x = -Math.PI / 2; this.planProvisoire.position.y = -0.3; this.planProvisoire.receiveShadow = true; s.add(this.planProvisoire);
    const tapis = boite(9.4, 0.04, 6.6, TEX.pbr("Rubber004", [3, 2], { color: "#3a4052", relief: false })); tapis.position.set(1.0, -0.28, 0.1); s.add(tapis);
    // la carte mère sur sa plaque
    const plaqueCarte = boite(6.4, 0.2, 5.4, "#3a3f55"); plaqueCarte.position.set(0, -0.16, 0); s.add(plaqueCarte);
    const carte = boite(6, 0.12, 5, mat("#ffffff", { map: TEX.circuit(), roughness: 0.7 })); s.add(carte); this.carte = carte;
    // le support du processeur : un carré creux, un triangle doré dans un coin (le détrompeur)
    const socket = boite(1.5, 0.08, 1.5, C.support); socket.position.set(-1.6, 0.1, -0.9); s.add(socket);
    for (let i = 0; i < 10; i++) { const b = boite(1.3, 0.02, 0.04, "#8a8f9f"); b.position.set(-1.6, 0.15, -1.5 + i * 0.13); s.add(b); }
    const tri = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.02, 3), mat(C.or)); tri.rotation.y = Math.PI / 4; tri.position.set(-1.6 - 0.62, 0.15, -0.9 - 0.62); s.add(tri);
    // le port de la barrette : une fente avec un ergot décalé
    const fente = boite(0.22, 0.14, 3.0, C.noir); fente.position.set(1.1, 0.13, 0.1); s.add(fente);
    const ergot = boite(0.26, 0.1, 0.12, C.or); ergot.position.set(1.1, 0.2, 0.1 - 0.6); s.add(ergot);
    // le connecteur de la nappe : une rangée de broches, un creux d'un côté
    const conn = boite(0.3, 0.16, 1.1, C.noir); conn.position.set(2.4, 0.14, 1.3); s.add(conn);
    const creux = boite(0.12, 0.17, 0.22, C.or); creux.position.set(2.4, 0.14, 1.3 + 0.6); s.add(creux);
    // les ports du fond : l'écran (un trapèze), le clavier (rond, un ergot), l'alimentation (un loquet)
    // le port VGA : la coque métal, la fenêtre bleue en trapèze, 15 trous en trois rangées, deux colonnettes à vis
    const portEcran = new THREE.Group(); const coqueV = new THREE.Mesh(trapeze(1.0, 0.8, 0.46, 0.1), mat("#b8bcc8", { metalness: 0.6, roughness: 0.35 })); coqueV.castShadow = true; portEcran.add(coqueV);
    const trouEcran = new THREE.Mesh(trapeze(0.76, 0.58, 0.3, 0.06), mat(C.ecran)); trouEcran.position.y = 0.1; portEcran.add(trouEcran);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { const t = cylindre(0.018, 0.04, C.noir, 8); t.position.set(-0.24 + i * 0.12 + (r - 1) * 0.03, 0.17, -0.08 + r * 0.08); portEcran.add(t); }
    for (const x of [-0.6, 0.6]) { const col = cylindre(0.06, 0.16, "#d8dbe4", 6); col.position.set(x, 0.14, 0); portEcran.add(col); }
    portEcran.position.set(0.2, 0.06, -2.0); s.add(portEcran);
    // le port PS/2 : une bague métal, le fond violet, six trous en cercle, l'ergot (le détrompeur)
    const portClavier = new THREE.Group(); const bague = cylindre(0.32, 0.12, "#b8bcc8", 32); bague.material.metalness = 0.6; bague.material.roughness = 0.35; portClavier.add(bague);
    const trouClavier = cylindre(0.22, 0.06, C.clavier, 32); trouClavier.position.y = 0.08; portClavier.add(trouClavier);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; const t = cylindre(0.02, 0.04, C.noir, 8); t.position.set(Math.cos(a) * 0.13, 0.13, Math.sin(a) * 0.13); portClavier.add(t); }
    const ergotClavier = boite(0.08, 0.1, 0.1, C.or); ergotClavier.position.set(0.24, 0.12, 0); portClavier.add(ergotClavier);
    portClavier.position.set(-2.6, 0.12, -2.0); s.add(portClavier);
    // le connecteur ATX 24 broches : un bloc blanc, 2 × 12 broches dorées, le loquet d'un côté
    const portAlim = new THREE.Group(); const blocA = boite(1.1, 0.14, 0.42, "#e8e4d8"); portAlim.add(blocA);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 12; i++) { const b = boite(0.03, 0.12, 0.03, C.or); b.position.set(-0.45 + i * 0.082, 0.1, -0.1 + r * 0.2); portAlim.add(b); }
    const loquet = boite(0.3, 0.2, 0.08, C.or); loquet.position.set(0, 0.03, 0.27); portAlim.add(loquet);
    portAlim.position.set(2.1, 0.13, -2.0); s.add(portAlim);
    // la baie du lecteur, à droite de la carte : un fond et deux rails ; la baie du bloc, au fond
    const baie = new THREE.Group(); const fond = boite(2.6, 0.08, 3.1, C.plastique); fond.position.y = -0.24; const railG = boite(0.08, 0.6, 3.1, C.plastique); railG.position.set(-1.26, 0.02, 0); const railD = railG.clone(); railD.position.x = 1.26; baie.add(fond, railG, railD); baie.position.set(4.1, 0, 1.3); s.add(baie);
    const baieAlim = new THREE.Group(); const fondA = boite(2.2, 0.08, 2.6, C.plastique); fondA.position.y = -0.24; const railA = boite(0.08, 0.8, 2.6, C.plastique); railA.position.set(-1.06, 0.12, 0); const railB = railA.clone(); railB.position.x = 1.06; baieAlim.add(fondA, railA, railB); baieAlim.position.set(4.15, 0, -1.65); s.add(baieAlim);
    // les boutons de la carte : allumer (rouge) et redémarrer (petit)
    this.bouton = cylindre(0.2, 0.18, C.alerte); this.bouton.position.set(-2.5, 0.15, 2.0); this.bouton.userData = { role: "bouton", nom: "Bouton d'allumage", detail: "allume, ou éteint" }; s.add(this.bouton); this.cliquables.push(this.bouton);
    const reset = cylindre(0.11, 0.14, "#9aa5c1"); reset.position.set(-1.95, 0.13, 2.0); reset.userData = { role: "reset", nom: "Bouton de redémarrage", detail: "la machine repart du BIOS" }; s.add(reset); this.cliquables.push(reset);
    // le moniteur : la texture de l'écran texte
    this.texture = new THREE.CanvasTexture(textureCanvas); this.texture.magFilter = THREE.NearestFilter; this.texture.colorSpace = THREE.SRGBColorSpace;
    // la dalle : un tube cathodique (shader), posée sur le moniteur provisoire puis sur le modèle CRT
    this.ecranMat = materiauCRT(this.texture); this.ecranMat.majReglages();
    const ecran = new THREE.Mesh(new THREE.PlaneGeometry(ECRAN.largeur, ECRAN.hauteur), this.ecranMat); ecran.position.copy(ECRAN.centre); s.add(ecran); this.dalle = ecran;
    this.moniteurProvisoire = new THREE.Group();
    const cadre = boite(4.6, 3.4, 0.36, "#d8d3c4"); cadre.position.set(ECRAN.centre.x, ECRAN.centre.y, ECRAN.centre.z - 0.23);
    const colonne = boite(0.8, 1.2, 0.5, "#c8c3b4"); colonne.position.set(ECRAN.centre.x, 0.3, ECRAN.centre.z - 0.35);
    const socle = boite(2.0, 0.08, 1.3, "#c8c3b4"); socle.position.set(ECRAN.centre.x, -0.26, ECRAN.centre.z - 0.3);
    this.moniteurProvisoire.add(cadre, colonne, socle); s.add(this.moniteurProvisoire);
    this.ecranMeshes = [ecran, cadre]; for (const m of this.ecranMeshes) { m.userData = { role: "ecran", nom: "L'écran", detail: "éteint tant que la machine ne tourne pas" }; this.cliquables.push(m); }
    // le clavier, devant : une plaque et ses touches
    const clavier = new THREE.Group(); const plaqueC = boite(4.2, 0.22, 1.5, C.plastique); clavier.add(plaqueC);
    const touche = TEX.touche();
    for (let r = 0; r < 4; r++) for (let k = 0; k < 14; k++) { if (r === 3 && k > 2 && k < 11) continue; const t = boite(0.24, 0.1, 0.24, mat("#ffffff", { map: touche, roughness: 0.5 })); t.position.set(-1.85 + k * 0.285 + r * 0.07, 0.16, -0.5 + r * 0.32); clavier.add(t); }
    const espace = boite(2.2, 0.1, 0.24, mat("#ffffff", { map: touche, roughness: 0.5 })); espace.position.set(0.1, 0.16, 0.46); clavier.add(espace);
    clavier.position.set(0.3, -0.19, 4.6); clavier.traverse((o) => { o.userData = { role: "clavier", nom: "Le clavier", detail: "ce que tu tapes va dans la mémoire, case 1792" }; }); s.add(clavier); this.cliquables.push(clavier); this.clavierProvisoire = clavier;
    // le plateau des pièces, à gauche
    const plateau = boite(3.7, 0.08, 13.4, TEX.pbr("Concrete034", [1, 3], { color: "#5a5e6c" })); plateau.position.set(-5.4, -0.3, 1.0); plateau.userData.nom = "plateau"; s.add(plateau); this.plateau = plateau;
    const bordure = boite(3.8, 0.12, 13.5, TEX.pbr("Metal012", [1, 3])); bordure.position.set(-5.4, -0.34, 1.0); s.add(bordure);
    // les supports, pour le clic et l'infobulle
    this.supports = { cpu: [socket], ram: [fente, ergot], lecteur: [conn, creux, baie], ecran: [portEcran], clavier: [portClavier], alim: [portAlim, baieAlim] };
    for (const [type, meshes] of Object.entries(this.supports)) for (const m of meshes) { m.traverse((o) => { o.userData = { role: "support", piece: type, nom: TYPES[type].support, detail: TYPES[type].supportDetail }; }); this.cliquables.push(m); }
    // les prises de l'écran et du clavier (un seul palier)
    this.creerPiece("ecran", 0); this.creerPiece("clavier", 0);
    // les câbles : de l'appareil à sa prise, recalculés quand la prise bouge
    this.cables = {
      ecran: this.cable("#3d4660", [V(ECRAN.centre.x, 0.9, ECRAN.centre.z - 0.4), V(ECRAN.centre.x + 0.3, -0.22, ECRAN.centre.z + 0.5)], "ecran", V(0, 0, -0.3)),
      clavier: this.cable("#3d4660", [V(-2.9, -0.15, 4.4), V(-3.48, -0.24, 3.3), V(-3.48, -0.24, -2.8), V(-3.3, -0.22, -3.7)], "clavier", V(-0.3, 0, 0)),
      alim: this.cable("#15171f", [V(9.5, -0.24, -11.5), V(6.5, -0.24, -6.0)], "alim", V(2.05, 0.4, -0.7)),
    };
    this.disquettes = {};
    this.boitier = this.construireBoitier(); this.boitier.visible = false; s.add(this.boitier);
  }

  // ─── Les pièces : un groupe par instance (type + palier) ─────────────────
  // Le détrompeur est à l'endroit qui convient quand la rotation vaut 0.
  // Une instance d'un modèle chargé (matériaux à part, pour le surlignage), ou null s'il n'est pas là.
  instance(nom) {
    const t = this.modeles[nom]; if (!t) return null;
    const c = t.clone(true); c.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.castShadow = true; o.receiveShadow = true; } }); return c;
  }
  cpu(k) {
    const g = new THREE.Group(); const m = this.instance("cpu");
    if (m) { m.rotation.y = Math.PI; g.add(m); const teinte = [null, "#3d8bff", "#ffcd75"][k]; if (teinte) m.traverse((o) => { if (o.isMesh && o.material.name === "Green") o.material.color.set(k === 1 ? "#1f4d8a" : "#6a5a1a"); }); }
    else { const c = boite(1.2, 0.14, 1.2, C.cpu, { metalness: 0.3, roughness: 0.4 }); const d = boite(0.9, 0.22, 0.9, k === 0 ? "#6b7590" : k === 1 ? "#3a5a9a" : "#8a6a2a", { metalness: 0.5, roughness: 0.35 }); d.position.y = 0.18; g.add(c, d); }
    const pt = cylindre(0.07, 0.03, C.or, 16); pt.position.set(-0.48, m ? 0.06 : 0.085, -0.48); const e = plaque(0.5, 0.25, String(CATALOGUE.cpu.paliers[k].cycles), ACCENT[k]); e.position.set(0, m ? 0.07 : 0.3, 0.25); g.add(pt, e); return g;
  }
  barrette(k) {
    const g = new THREE.Group(); const m = this.instance("ram");
    if (m) { g.add(m); if (k) m.traverse((o) => { if (o.isMesh && o.material.name === "Green") o.material.color.set(k === 1 ? "#1f4d8a" : "#6a5a1a"); }); }
    else { const b = boite(0.12, 1.0, 2.8, k === 2 ? "#2b1d53" : C.ram); b.position.y = 0.5; g.add(b); const n = 4 + 2 * k; for (let i = 0; i < n; i++) { const p = boite(0.14, 0.3, 0.3, C.noir); p.position.set(0, 0.55, -1.1 + i * (2.2 / (n - 1))); g.add(p); } for (let i = 0; i < 28; i++) { const c = boite(0.13, 0.08, 0.06, C.or); c.position.set(0, 0.04, -1.35 + i * 0.1); g.add(c); } }
    const enc = boite(0.16, 0.12, 0.14, C.or); enc.position.set(0, 0.06, -0.6); const e = plaque(0.3, 0.9, `${CATALOGUE.ram.paliers[k].cases / 1024} Ki`, ACCENT[k]); e.rotation.z = -Math.PI / 2; e.rotation.y = Math.PI / 2; e.position.set(0.075, 0.5, 0.9); g.add(enc, e); return g;
  }
  lecteur(k) {
    const g = new THREE.Group(); const m = this.instance("lecteur");
    if (m) { m.position.set(1.7, 0, 0); g.add(m); }
    else { const l = boite(1.7, 0.45, 1.1, C.lecteur); l.position.set(1.6, 0.22, 0); const face = boite(1.7, 0.47, 0.06, k === 0 ? "#e8e6e0" : k === 1 ? "#cfdcf5" : "#f0e2b8"); face.position.set(1.6, 0.22, 0.55); const fenteL = boite(1.0, 0.07, 0.08, C.noir); fenteL.position.set(1.6, 0.26, 0.58); g.add(l, face, fenteL); }
    const led = boite(0.1, 0.06, 0.04, mat(C.ok, { emissive: C.ok, emissiveIntensity: 0 })); led.position.set(2.5, 0.12, m ? 1.52 : 0.59); g.led = led;
    const nappe = boite(0.75, 0.04, 0.6, C.nappe); nappe.position.set(0.42, 0.05, 0);
    const prise = boite(0.3, 0.16, 1.0, C.noir); prise.position.set(0, 0.1, 0);
    const ergotN = boite(0.12, 0.17, 0.22, C.or); ergotN.position.set(0, 0.1, 0.55);
    const e = plaque(0.8, 0.4, String(CATALOGUE.lecteur.paliers[k].mots), ACCENT[k], "mots"); e.position.set(1.7, m ? 1.05 : 0.455, -0.4);
    g.add(led, nappe, prise, ergotN, e); return g;
  }
  alimentation(k) {
    const g = new THREE.Group();
    const bloc = boite(1.9, 1.2, 2.1, k === 1 ? "#4a5a7a" : k === 2 ? "#3a3030" : "#8a8f9f", { metalness: 0.4, roughness: 0.45 }); bloc.position.set(2.05, 0.6, 0.35);
    for (let i = 0; i < 6; i++) { const t = boite(1.6, 0.04, 0.03, C.noir); t.position.set(2.05, 0.2 + i * 0.17, -0.71); g.add(t); }
    const e = plaque(1.1, 0.6, `${CATALOGUE.alim.paliers[k].fournit} W`, ACCENT[k]); e.position.set(2.05, 1.21, 0.6);
    const prisemur = boite(0.5, 0.3, 0.1, C.noir); prisemur.position.set(2.05, 0.45, -0.72);
    const modelePrise = this.instance("prise-atx");
    const corps = modelePrise || boite(1.02, 0.34, 0.42, "#e8e4d8"); if (!modelePrise) corps.position.y = 0.17;
    const clip = modelePrise ? new THREE.Group() : boite(0.3, 0.38, 0.08, C.or); clip.position.set(0, 0.19, 0.25);
    const FILS = ["#ffd21f", "#e14b4b", "#1b1d26", "#ff8c1a", "#1b1d26", "#e14b4b", "#ffd21f", "#1b1d26", "#8b5cf6", "#1b1d26", "#e14b4b", "#3d8bff"];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 12; i++) {
      const x = -0.41 + i * 0.075, z = -0.1 + r * 0.2, haut = modelePrise ? 0.58 : 0.36;
      if (!modelePrise) { const trou = boite(0.05, 0.02, 0.05, C.noir); trou.position.set(x, 0.345, z); g.add(trou); }
      const courbe = new THREE.CatmullRomCurve3([V(x, haut, z), V(x + 0.3, haut + 0.06, z * 0.6), V(1.1, 0.3 + r * 0.06, 0)]);
      const fil = new THREE.Mesh(new THREE.TubeGeometry(courbe, 10, 0.016, 6, false), mat(FILS[i], { roughness: 0.7 })); g.add(fil);
    }
    g.add(bloc, e, prisemur, corps, clip); return g;
  }
  // Le refroidissement : des ailettes ; avec un ventilateur ; le watercooling et son radiateur à côté.
  refroidissement(k) {
    const g = new THREE.Group(); g.helices = [];
    if (k < 2) {
      const base = boite(1.0, 0.1, 1.0, "#aeb4c4", { metalness: 0.6, roughness: 0.3 }); base.position.y = 0.05; g.add(base);
      for (let i = 0; i < 9; i++) { const a = boite(1.0, 0.5, 0.05, "#c2c7d4", { metalness: 0.6, roughness: 0.3 }); a.position.set(0, 0.35, -0.44 + i * 0.11); g.add(a); }
      if (k === 1) { const v = ventilateur(0.45); v.position.y = 0.66; g.add(v); g.helices.push(v.helice); }
    } else {
      const blocEau = boite(0.9, 0.3, 0.9, "#2a2f3c", { metalness: 0.5, roughness: 0.3 }); blocEau.position.y = 0.15; g.add(blocEau);
      const dessus = cylindre(0.3, 0.06, "#3d8bff", 24); dessus.position.y = 0.33; g.add(dessus);
      const radiateur = boite(0.3, 1.0, 1.4, "#8a8f9f", { metalness: 0.5, roughness: 0.4 }); radiateur.position.set(-1.15, 0.5, 0); g.add(radiateur);
      for (let i = 0; i < 12; i++) { const a = boite(0.32, 0.9, 0.02, "#c2c7d4"); a.position.set(-1.15, 0.5, -0.6 + i * 0.11); g.add(a); }
      const v = ventilateur(0.4); v.rotation.z = Math.PI / 2; v.position.set(-0.95, 0.5, 0); g.add(v); g.helices.push(v.helice);
      for (const dz of [-0.25, 0.25]) { const courbe = new THREE.CatmullRomCurve3([V(-0.3, 0.3, dz), V(-0.7, 0.7, dz), V(-1.15, 1.05, dz)]); const t = new THREE.Mesh(new THREE.TubeGeometry(courbe, 16, 0.05, 8, false), mat("#1b1d26", { roughness: 0.4 })); t.castShadow = true; g.add(t); }
    }
    return g;
  }
  // La prise VGA : le modèle (Blender) quand il est chargé, sinon la coque bleue en trapèze et ses 15 broches, le capot gris, deux vis moletées.
  priseEcran() {
    const g = new THREE.Group(); const m = this.instance("prise-vga"); if (m) { g.add(m); return g; }
    const corps = new THREE.Mesh(trapeze(0.72, 0.54, 0.28, 0.22), mat(C.ecran)); corps.castShadow = true; g.add(corps);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { const b = cylindre(0.014, 0.1, C.or, 6); b.position.set(-0.24 + i * 0.12 + (r - 1) * 0.03, -0.05, -0.08 + r * 0.08); g.add(b); }
    const capot = boite(1.0, 0.34, 0.52, "#5a5f6e", { roughness: 0.7 }); capot.position.set(0, 0.39, 0); g.add(capot);
    const serre = boite(0.5, 0.2, 0.3, "#5a5f6e"); serre.position.set(0, 0.62, -0.05); g.add(serre);
    for (const x of [-0.6, 0.6]) { const vis = cylindre(0.07, 0.36, "#9aa5c1", 12); vis.position.set(x, 0.3, 0); const tete = cylindre(0.09, 0.06, "#c2c3c7", 8); tete.position.set(x, 0.5, 0); g.add(vis, tete); }
    return g;
  }
  // La prise PS/2 : le modèle quand il est chargé, sinon une bague métal, six broches, la clé plastique, le corps violet.
  priseClavier() {
    const g = new THREE.Group(); const m = this.instance("prise-ps2"); if (m) { g.add(m); return g; }
    const bagueP = cylindre(0.2, 0.22, "#b8bcc8", 32); bagueP.material.metalness = 0.6; bagueP.material.roughness = 0.35; bagueP.position.y = 0.11; g.add(bagueP);
    const fondP = cylindre(0.17, 0.02, C.clavier, 32); fondP.position.y = 0.0; g.add(fondP);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; const b = cylindre(0.014, 0.12, C.or, 6); b.position.set(Math.cos(a) * 0.13, -0.06, Math.sin(a) * 0.13); g.add(b); }
    const cle = boite(0.08, 0.18, 0.1, C.or); cle.position.set(0.2, 0.09, 0); g.add(cle);
    const capot = cylindre(0.3, 0.4, C.clavier, 32); capot.position.y = 0.42; g.add(capot);
    const col = cylindre(0.12, 0.2, C.clavier, 16); col.position.set(0, 0.72, 0); g.add(col);
    return g;
  }
  groupe(type, k) { return { cpu: () => this.cpu(k), ram: () => this.barrette(k), lecteur: () => this.lecteur(k), alim: () => this.alimentation(k), refroidissement: () => this.refroidissement(k), ecran: () => this.priseEcran(), clavier: () => this.priseClavier() }[type](); }
  nomPiece(type, k) { return TYPES[type].nom || CATALOGUE[type].paliers[k].nom; }
  detailPiece(type, k) { return TYPES[type].detail || DETAILS[type](CATALOGUE[type].paliers[k]); }
  // Une nouvelle pièce : sur le plateau (elle tombe du ciel si `anime`), ou déjà montée.
  creerPiece(type, k, { posee = false, anime = false } = {}) {
    const id = `${type}:${k}`; if (this.pieces[id]) return this.pieces[id];
    const d = TYPES[type], contenu = this.groupe(type, k), g = new THREE.Group();
    // la pièce pivote sur son centre : le contenu est décalé pour que l'origine du groupe soit le
    // centre de sa boîte (à rotation 0) ; `centre` ramène l'ancienne origine (la prise) sur la cible
    const b0 = new THREE.Box3().setFromObject(contenu), centre = b0.getCenter(new THREE.Vector3()); centre.y = 0;
    contenu.position.sub(centre); g.add(contenu); g.helices = contenu.helices; g.led = contenu.led;
    g.rotation.y = d.rotation * Math.PI / 2; g.position.copy(d.attente);
    g.userData = { role: "piece", piece: type, id, nom: this.nomPiece(type, k), detail: this.detailPiece(type, k) }; g.traverse((o) => { o.userData.piece = type; o.userData.id = id; });
    this.scene.add(g); this.cliquables.push(g); g.updateMatrixWorld(true);
    const p = { id, type, palier: k, groupe: g, rotation: d.rotation, angle: g.rotation.y, posee: false, repos: g.position.clone(), helices: g.helices || [], led: g.led || null, centre };
    this.pieces[id] = p;
    if (posee) this.placer(p);
    else if (anime) { g.position.y += 3; this.glisser(g, p.repos, 700); }
    if (this.cables && this.cables[type]) this.majCable(this.cables[type]);
    return p;
  }
  // Poser une pièce d'un coup, sans animation (l'état restauré, la partie 2 qui commence montée).
  cibleDe(p) { return TYPES[p.type].cible.clone().add(p.centre || new THREE.Vector3()); }
  placer(p) {
    p.posee = true; p.rotation = 0; p.angle = 0; p.groupe.rotation.y = 0; p.groupe.position.copy(this.cibleDe(p)); this.etat[p.type] = p.id;
    if (p.type === "cpu") p.groupe.userData.detail = this.detailPiece("cpu", p.palier) + " · le radiateur se pose dessus";
  }
  // Revendre : la pièce quitte la scène (elle n'était pas montée).
  supprimerPiece(id) {
    const p = this.pieces[id]; if (!p || p.posee) return false;
    if (this.selection === id) this.selection = null;
    this.scene.remove(p.groupe); this.cliquables = this.cliquables.filter((c) => c !== p.groupe); delete this.pieces[id];
    if (this.cables[p.type]) this.majCable(this.cables[p.type]);
    return true;
  }
  piecesDuType(type) { return Object.values(this.pieces).filter((p) => p.type === type); }
  surLePlateau(type) { return this.piecesDuType(type).find((p) => !p.posee) || null; }
  palier(type) { const p = this.pieces[this.etat[type]]; return p ? p.palier : null; }
  // Un câble : un tube qui suit l'appareil jusqu'à la prise (la pièce montée, sinon celle du plateau).
  cable(couleur, points, type, decalage) { const c = { couleur, points, type, decalage, mesh: null }; this.majCable(c); return c; }
  majCable(c) {
    const p = this.pieces[this.etat[c.type]] || this.piecesDuType(c.type)[0];
    if (!p) { if (c.mesh) c.mesh.visible = false; return; }
    const g = p.groupe, fin = g.position.clone().add(c.decalage.clone().sub(p.centre || new THREE.Vector3()).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y));
    const courbe = new THREE.CatmullRomCurve3([...c.points, fin.clone().add(V(0, 0.05, 0))], false, "catmullrom", 0.4);
    const geo = new THREE.TubeGeometry(courbe, 48, 0.045, 10, false);
    if (c.mesh) { c.mesh.geometry.dispose(); c.mesh.geometry = geo; } else { c.mesh = new THREE.Mesh(geo, mat(c.couleur, { roughness: 0.8 })); c.mesh.castShadow = true; this.scene.add(c.mesh); }
    c.mesh.visible = c.type === "alim" ? p.posee : true;   // le cordon mural n'existe qu'une fois le bloc dans sa baie
  }
  // Le boîtier : une tôle autour de la carte et de la baie, la fente et les boutons devant ;
  // trois finitions (beige, noir, transparent avec sa bande de LED).
  construireBoitier() {
    const g = new THREE.Group();
    this.toleMat = mat("#ffffff", { map: TEX.tole(), roughness: 0.55, metalness: 0.2 }); this.facadeMat = mat("#cfc9b8");
    const corps = boite(8.8, 1.9, 6.0, this.toleMat); corps.position.set(1.0, 0.65, 0.1);
    const facade = boite(8.9, 1.95, 0.08, this.facadeMat); facade.position.set(1.0, 0.65, 3.14);
    const fenteB = boite(1.95, 0.14, 0.06, C.noir); fenteB.position.set(4.1, 0.75, 3.19);
    const trait = boite(2.5, 0.55, 0.02, "#bfb9a8"); trait.position.set(4.1, 0.75, 3.185); this.traitBoitier = trait;
    const led = boite(0.14, 0.06, 0.04, C.ok); led.position.set(3.3, 0.5, 3.19); this.ledBoitier = led;
    // les boutons sortent de 1,5 cm de la façade : cliquables sous tous les angles (Kevin, 1/1, test à la souris)
    const bouton = cylindre(0.26, 0.3, C.alerte); bouton.rotation.x = Math.PI / 2; bouton.position.set(-2.4, 0.65, 3.33); bouton.userData = { role: "bouton", nom: "Bouton d'allumage", detail: "allume, ou éteint" }; this.boutonBoitier = bouton;
    const reset = cylindre(0.15, 0.3, "#9aa5c1"); reset.rotation.x = Math.PI / 2; reset.position.set(-1.65, 0.65, 3.33); reset.userData = { role: "reset", nom: "Bouton de redémarrage", detail: "la machine repart du BIOS" };
    this.ventsBoitier = []; for (let i = 0; i < 9; i++) { const v = boite(0.03, 1.2, 0.08, "#8f8a7c"); v.position.set(5.41, 0.65, -2.2 + i * 0.3); g.add(v); this.ventsBoitier.push(v); }
    const sortie = boite(5.5, 0.6, 0.04, C.noir); sortie.position.set(0.3, 0.1, -2.9); g.add(sortie);
    this.bande = boite(8.6, 0.06, 0.06, mat("#ff4d8b", { emissive: "#ff4d8b", emissiveIntensity: 1.2 })); this.bande.position.set(1.0, 1.58, 3.1); this.bande.visible = false; g.add(this.bande);
    g.add(corps, facade, fenteB, trait, led, bouton, reset);
    g.traverse((o) => { if (!o.userData.role) o.userData = { role: "boitier", nom: "Le boîtier", detail: "« Retirer le boîtier » pour revoir la carte" }; });
    this.cliquables.push(g);
    return g;
  }
  appliquerBoitier(k) {
    this.etat.palierBoitier = k;
    const nom = CATALOGUE.boitier.paliers[k].nom;
    this.boitier.traverse((o) => { if (o.userData.role === "boitier") o.userData.nom = nom; });
    const tole = this.toleMat, facade = this.facadeMat;
    if (k === 0) { tole.map = tole.map || TEX.tole(); tole.color.set("#ffffff"); tole.transparent = false; tole.opacity = 1; tole.roughness = 0.55; tole.metalness = 0.2; tole.depthWrite = true; facade.color.set("#cfc9b8"); facade.transparent = false; facade.opacity = 1; facade.depthWrite = true; this.traitBoitier.material.color.set("#bfb9a8"); for (const v of this.ventsBoitier) v.material.color.set("#8f8a7c"); }
    if (k === 1) { tole.map = null; tole.color.set("#23252c"); tole.transparent = false; tole.opacity = 1; tole.roughness = 0.4; tole.metalness = 0.3; tole.depthWrite = true; facade.color.set("#1b1d22"); facade.transparent = false; facade.opacity = 1; facade.depthWrite = true; this.traitBoitier.material.color.set("#2e3138"); for (const v of this.ventsBoitier) v.material.color.set("#44474f"); }
    if (k === 2) { tole.map = null; tole.color.set("#bfe3ff"); tole.transparent = true; tole.opacity = 0.22; tole.roughness = 0.1; tole.metalness = 0; tole.depthWrite = false; facade.color.set("#bfe3ff"); facade.transparent = true; facade.opacity = 0.35; facade.depthWrite = false; this.traitBoitier.material.color.set("#9ad0ff"); for (const v of this.ventsBoitier) v.material.color.set("#6a7a8a"); }
    tole.needsUpdate = true; facade.needsUpdate = true;
    this.bande.visible = k === 2;
  }
  disquette(nom, couleur, description = "") {
    const g = new THREE.Group(); const d = boite(1.8, 0.07, 1.88, "#1b1d26"); const et = boite(1.2, 0.075, 0.76, mat("#ffffff", { map: TEX.etiquette(nom, couleur), roughness: 0.9 })); et.position.set(0, 0.005, -0.46);
    const vol = boite(0.64, 0.075, 0.6, "#9aa5c1", { metalness: 0.6, roughness: 0.3 }); vol.position.set(0.24, 0.005, 0.44); const trou = cylindre(0.2, 0.08, "#444a60", 16); trou.position.set(0, 0, 0.2); g.add(d, et, vol, trou);
    g.userData = { role: "disquette", nom }; g.traverse((o) => { o.userData.disquette = nom; o.userData.nom = `Disquette « ${nom} »`; o.userData.detail = description; });
    // une colonne de quatre à droite du clavier, la cinquième à côté : tout reste dans le champ de la vue de départ
    const k = Object.keys(this.disquettes).length; g.position.set(k < 4 ? 7.0 : 9.2, -0.26, k < 4 ? 4.6 + k * 2.1 : 4.6); this.scene.add(g); this.cliquables.push(g);
    this.disquettes[nom] = { groupe: g, repos: g.position.clone(), couleur };
  }

  // ─── Le pointeur : le clic, le survol et l'infobulle ─────────────────────
  // ignorer : un objet que le rayon traverse (la pièce qu'on glisse, qui cacherait sa cible).
  toucher(e, ignorer = this.glisse && this.glisse.debut && this.pieces[this.glisse.id] ? this.pieces[this.glisse.id].groupe : null) {
    const r = this.canvas.getBoundingClientRect();
    this.pointeur.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointeur, this.camera);
    const hit = this.raycaster.intersectObjects(this.cliquables.filter((o) => o.visible && o !== ignorer), true)[0];   // le boîtier retiré ne bloque pas le clic
    if (!hit) return null;
    let o = hit.object; while (o && !(o.userData && o.userData.role)) o = o.parent;
    return o ? { objet: o, u: { ...hit.object.userData, ...o.userData, nom: hit.object.userData.nom || o.userData.nom, detail: hit.object.userData.detail || o.userData.detail } } : null;
  }
  // Le clic : une pièce (la prendre), un support (la poser), une disquette (l'insérer), les boutons, l'écran.
  // Une pièce en main : un clic sur autre chose qu'une pièce ou un support la repose, sans rien
  // déclencher d'autre (g02) ; un clic sur elle-même la repose aussi.
  clic(e) {
    if (this.vol) return;
    const t = this.toucher(e), sel = this.selection && this.pieces[this.selection];
    if (!t) { if (sel) this.reposer(); return; }
    const u = t.u;
    if (u.role === "piece" && this.pieces[u.id] && this.pieces[u.id].posee) {
      // une pièce montée : le radiateur se pose sur le processeur ; une pièce du même type en main la remplace
      if (u.piece === "cpu" && sel && sel.type === "refroidissement") this.poser("refroidissement");
      else if (sel && sel.type === u.piece) this.poser(u.piece);
      else if (sel) this.reposer();
      return;
    }
    if (u.role === "piece" && this.pieces[u.id]) { if (sel && sel.id === u.id) this.reposer(); else this.prendre(u.id); return; }
    if (u.role === "support") { if (u.piece === "cpu" && sel && sel.type === "refroidissement") this.poser("refroidissement"); else this.poser(u.piece); return; }
    if (sel) { this.reposer(); return; }
    if (u.role === "disquette") this.insererDisquette(u.disquette);
    else if (u.role === "bouton") this.sur({ type: "bouton" });
    else if (u.role === "reset") this.sur({ type: "reset" });
    else if (u.role === "ecran") this.sur({ type: "ecran" });
  }
  // La pièce glissée suit le pointeur, à hauteur constante au-dessus du bureau.
  suivre(id, e) {
    const p = this.pieces[id]; if (!p || p.posee) return;
    const r = this.canvas.getBoundingClientRect();
    this.pointeur.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); this.raycaster.setFromCamera(this.pointeur, this.camera);
    const h = p.repos.y + 0.9, pt = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -h), pt)) return;
    p.groupe.position.set(Math.max(-9, Math.min(11, pt.x)), h, Math.max(-8, Math.min(9, pt.z)));
    if (this.cables[p.type]) this.majCable(this.cables[p.type]);
  }
  // Relâchée : sur sa cible (son support, ou le processeur pour le radiateur, ou la pièce montée
  // du même type) elle se pose ; sur un autre support, le refus dit lequel ; ailleurs elle reste en main.
  deposer(id, e) {
    const p = this.pieces[id]; if (!p || p.posee) return;
    const t = this.toucher(e, p.groupe), u = t && t.u;
    const pourRadiateur = (piece) => piece === "cpu" && p.type === "refroidissement";
    if (u && u.role === "support") this.poser(pourRadiateur(u.piece) ? "refroidissement" : u.piece);
    else if (u && u.role === "piece" && this.pieces[u.id] && this.pieces[u.id].posee && (u.piece === p.type || pourRadiateur(u.piece))) this.poser(p.type);
    if (!p.posee) this.glisser(p.groupe, p.repos.clone().add(V(0, 0.6, 0)), 350, this.cables[p.type] ? () => this.majCable(this.cables[p.type]) : null);
  }
  // Reposer la pièce en main sur le plateau (Échap, clic droit, clic hors cible).
  reposer() {
    const p = this.selection && this.pieces[this.selection]; if (!p) return false;
    this.selection = null; this.eclairer(p.groupe, 0); this.cacherGuide();
    this.glisser(p.groupe, p.repos, 350, this.cables[p.type] ? () => this.majCable(this.cables[p.type]) : null);
    if (this.cadree) { this.cadree = false; clearTimeout(this.retourTimer); this.retourPrevu = true; this.vue("etabli").then(() => { this.retourPrevu = false; }); }
    this.sur({ type: "repose", piece: p.type, palier: p.palier }); return true;
  }
  survoler(t) {
    const avant = this.survol && this.survol.objet; const apres = t && t.objet;
    if (avant !== apres) {
      if (avant) this.eclairer(avant, avant.userData.id && this.selection === avant.userData.id ? 0.35 : 0);
      if (apres && !(apres.userData.role === "piece" && this.pieces[apres.userData.id] && this.pieces[apres.userData.id].posee)) this.eclairer(apres, apres.userData.id && this.selection === apres.userData.id ? 0.5 : 0.12);
      this.canvas.style.cursor = apres ? "pointer" : "";
      // une pièce du plateau se soulève d'un millimètre sous le pointeur
      const leve = (o, oui) => { const p = o && o.userData.id && this.pieces[o.userData.id]; if (!p || p.posee || this.selection === p.id || this.anims.length) return; p.groupe.position.y = p.repos.y + (oui ? 0.05 : 0); };
      leve(avant, false); leve(apres, true);
    }
    const memeNom = this.survol && t && this.survol.u.nom === t.u.nom;
    this.survol = t;
    if (avant !== apres && !memeNom) this.sur({ type: "survol", nom: t ? t.u.nom : null, detail: t ? t.u.detail : "" });
  }
  eclairer(objet, intensite) { objet.traverse((o) => { if (o.isMesh && o.material.emissive && o !== this.bande) { o.material.emissive.set(C.or); o.material.emissiveIntensity = intensite; } }); }

  // ─── Les gestes ──────────────────────────────────────────────────────────
  // cadrer : la caméra glisse pour voir la pièce et son support (pas quand on la glisse à la main) ;
  // lever : la pièce monte au-dessus de sa place (pas quand le pointeur la tient déjà).
  prendre(id, { cadrer = true, lever = true } = {}) {
    const p = this.pieces[id]; if (!p || p.posee) return;
    if (this.verrou) { this.sur({ type: "refus", piece: p.type, raison: "éteins la machine avant de toucher aux pièces" }); return; }
    if (this.selection && this.selection !== id && this.pieces[this.selection]) this.eclairer(this.pieces[this.selection].groupe, 0);
    this.selection = id; this.eclairer(p.groupe, 0.35);
    clearTimeout(this.retourTimer); this.retourPrevu = false;   // une nouvelle pièce en main : pas de retour à l'établi entre-temps
    for (const q of Object.values(this.pieces)) if (!q.posee && (q.id !== id || lever)) this.glisser(q.groupe, q.id === id ? q.repos.clone().add(V(0, 0.6, 0)) : q.repos, 400, this.cables[q.type] ? () => this.majCable(this.cables[q.type]) : null);
    // la pièce bondit un peu vers la caméra
    const g = p.groupe, r0 = g.rotation.x, t0 = performance.now(); this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 420); g.rotation.x = r0 + Math.sin(k * Math.PI) * 0.12; return k < 1; });
    this.montrerGuide(p); if (cadrer) this.cadrer(p);
    this.sur({ type: "selection", piece: p.type, palier: p.palier, rotation: p.rotation, cle: TYPES[p.type].cle });
  }
  // Plus de rotation (Kevin, 1/1) : la pièce s'oriente seule en se posant.
  tourner() { /* rien */ }
  // Poser la pièce choisie sur le support de son type. Une pièce du même type déjà montée
  // retourne au plateau (le remplacement) ; le refroidissement suit le processeur qu'on retire.
  poser(type) {
    const p = this.selection && this.pieces[this.selection];
    if (!p) { this.sur({ type: "refus", piece: type, raison: "prends d'abord la pièce sur le plateau" }); return; }
    if (p.type !== type) { this.sur({ type: "refus", piece: type, raison: `${p.groupe.userData.nom} ne va pas là (${TYPES[type].support.toLowerCase()})` }); return; }
    if (this.verrou) { this.sur({ type: "refus", piece: type, raison: "éteins la machine avant de toucher aux pièces" }); return; }
    if (type === "refroidissement" && !this.etat.cpu) { this.sur({ type: "refus", piece: type, raison: "pose d'abord le processeur" }); return; }
    const cible = this.cibleDe(p), cab = this.cables[type];
    this.cacherGuide();
    const remplacee = this.etat[type] ? this.pieces[this.etat[type]] : null;
    if (remplacee) this.demonter(remplacee.id);
    if (type === "cpu" && this.etat.refroidissement) this.demonter(this.etat.refroidissement);
    p.posee = true; this.selection = null; this.eclairer(p.groupe, 0); this.etat[type] = p.id;
    if (type === "cpu") p.groupe.userData.detail = this.detailPiece("cpu", p.palier) + " · le radiateur se pose dessus";
    const g = p.groupe, dep = g.position.clone(), haut = cible.clone().add(V(0, 1.2, 0)), t0 = performance.now();
    this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 800); if (k < 0.5) g.position.lerpVectors(dep, haut, facile(k / 0.5)); else g.position.lerpVectors(haut, cible, Math.pow((k - 0.5) / 0.5, 2)); if (cab) this.majCable(cab); if (k >= 1) { this.enclenchement(p); this.apresPose(); } return k < 1; });
    if (this.cadree) { this.retourPrevu = true; clearTimeout(this.retourTimer); this.retourTimer = setTimeout(() => { this.cadree = false; this.vue("etabli").then(() => { this.retourPrevu = false; }); }, 1300); }
    this.sur({ type: "pose", piece: type, palier: p.palier, remplacee: remplacee ? remplacee.palier : null });
  }
  // Une pièce montée retourne à sa place sur le plateau.
  demonter(id) {
    const p = this.pieces[id]; if (!p || !p.posee) return;
    p.posee = false; this.etat[p.type] = null; const g = p.groupe, cab = this.cables[p.type];
    if (p.type === "cpu") g.userData.detail = this.detailPiece("cpu", p.palier);
    const dep = g.position.clone(), haut = dep.clone().add(V(0, 1.4, 0)), t0 = performance.now();
    this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 900); if (k < 0.35) g.position.lerpVectors(dep, haut, facile(k / 0.35)); else g.position.lerpVectors(haut, p.repos, facile((k - 0.35) / 0.65)); if (cab) this.majCable(cab); return k < 1; });
    this.sur({ type: "demontage", piece: p.type, palier: p.palier });
  }
  // Tout est monté : le boîtier descend sur la machine (sauf si l'élève l'a retiré).
  apresPose() { if (this.montee() && !this.etat.boitier && !this.etat.boitierRetire) this.poserBoitier(true); }
  montee() { return MONTAGE.every((t) => this.etat[t]); }
  poserBoitier(anime = true) {
    this.etat.boitier = true; this.boitier.visible = true; this.ledBoitier.material.color.set(this.etat.allume ? C.ok : "#3a4a3a");
    if (anime) {
      const g = this.boitier, t0 = performance.now(); g.position.y = 3.5; let touche = false;
      this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 1000); const chute = k < 0.6 ? 1 - Math.pow(k / 0.6, 2) : Math.abs(Math.sin((k - 0.6) / 0.4 * Math.PI)) * 0.06 * (1 - (k - 0.6) / 0.4); g.position.y = 3.5 * chute;
        if (k >= 0.6 && !touche) { touche = true; this.secouer(0.9); for (const [x, z] of [[-3.2, -2.7], [5.2, -2.7], [-3.2, 2.9], [5.2, 2.9]]) this.poussiere(V(x, -0.2, z), 10, 0.5); this.sur({ type: "choc", quoi: "boitier" }); }
        if (k >= 1) this.sur({ type: "boitier", pose: true }); return k < 1; });
    }
    else { this.boitier.position.y = 0; this.sur({ type: "boitier", pose: true }); }
    if (this.etat.disquette) this.glisser(this.disquettes[this.etat.disquette].groupe, this.positionDisquette(), 300);
  }
  retirerBoitier() {
    if (!this.etat.boitier) return;
    this.etat.boitier = false; this.etat.boitierRetire = true;
    const g = this.boitier, t0 = performance.now(); this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 700); g.position.y = 3.5 * facile(k); if (k >= 1) { g.visible = false; g.position.y = 0; } return k < 1; });
    if (this.etat.disquette) this.glisser(this.disquettes[this.etat.disquette].groupe, this.positionDisquette(false), 300);
    this.sur({ type: "boitier", pose: false });
  }
  remettreBoitier() { if (this.etat.boitier || !this.montee()) return; this.etat.boitierRetire = false; this.poserBoitier(true); }
  positionDisquette(boitier = this.etat.boitier) { return boitier ? V(4.1, 0.75, 3.6) : V(4.1, 0.45, 2.9); }
  insererDisquette(nom) {
    if (!this.etat.lecteur) { this.sur({ type: "refus", piece: "disquette", raison: "il n'y a pas de lecteur" }); return; }
    if (this.etat.disquette && this.etat.disquette !== nom) { this.sur({ type: "refus", piece: "disquette", raison: `le lecteur contient déjà « ${this.etat.disquette} » : éjecte-la` }); return; }
    if (this.etat.disquette === nom) { this.ejecter(); return; }
    const d = this.disquettes[nom]; this.etat.disquette = nom;
    this.glisser(d.groupe, this.positionDisquette(), 700); setTimeout(() => this.clignoterLecteur(), 600);
    this.sur({ type: "insertion", disquette: nom });
  }
  ejecter() {
    const nom = this.etat.disquette; if (!nom) return;
    const d = this.disquettes[nom]; this.etat.disquette = null; this.glisser(d.groupe, d.repos, 500); this.sur({ type: "ejection", disquette: nom });
  }
  allumer(oui) {
    this.etat.allume = oui; this.verrou = oui;
    const u = this.ecranMat.uniforms.allumage, dep = u.value, t0 = performance.now(); this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / (oui ? 700 : 350)); u.value = dep + ((oui ? 1 : 0) - dep) * k; return k < 1; });
    const b = this.etat.boitier ? this.boutonBoitier : this.bouton, s0 = b.scale.clone(), t1 = performance.now(); this.anims.push(() => { const k = Math.min(1, (performance.now() - t1) / 220); const e = Math.sin(k * Math.PI); b.scale.set(s0.x, s0.y * (1 - 0.35 * e), s0.z); return k < 1; });
    if (oui) this.rampeVentilo = 0;
    for (const b of [this.bouton, this.boutonBoitier]) b.material.color.set(oui ? C.ok : C.alerte);
    this.ledBoitier.material.color.set(oui ? C.ok : "#3a4a3a");
    for (const m of this.ecranMeshes) m.userData.detail = oui ? "clique-le pour le voir en grand" : "éteint tant que la machine ne tourne pas";
  }
  glisser(g, cible, duree = 400, pendant = null) { const dep = g.position.clone(), t0 = performance.now(); this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / duree); g.position.lerpVectors(dep, cible, facile(k)); if (pendant) pendant(); return k < 1; }); }

  // ─── La caméra : plonger sur l'écran, revenir à l'établi ─────────────────
  zoomerEcran(duree = 1500) {
    if (this.zoome) return Promise.resolve();
    this.zoome = true; this.controls.enabled = false;
    this.vueAvant = { position: this.camera.position.clone(), cible: this.controls.target.clone() };
    const t = Math.tan((this.camera.fov / 2) * Math.PI / 180);
    const dist = Math.max((ECRAN.hauteur / 2) / t, (ECRAN.largeur / 2) / (t * this.camera.aspect)) * 1.08;
    return this.voler(ECRAN.centre.clone().add(V(0, 0, dist)), ECRAN.centre.clone(), duree);
  }
  revenir(duree = 1100) {
    if (!this.zoome) return Promise.resolve();
    this.zoome = false; const v = this.vueAvant || VUE;
    return this.voler(v.position, v.cible, duree).then(() => { this.controls.enabled = true; });
  }
  voler(position, cible, duree) {
    const p0 = this.camera.position.clone(), c0 = this.controls.target.clone(), t0 = performance.now();
    if (this.volFin) this.volFin();
    return new Promise((ok) => { this.volFin = ok; this.vol = () => { const k = Math.min(1, (performance.now() - t0) / duree), e = doux(k); this.camera.position.lerpVectors(p0, position, e); this.controls.target.lerpVectors(c0, cible, e); this.camera.lookAt(this.controls.target); if (k >= 1) { this.vol = null; this.volFin = null; ok(); } }; });
  }

  // ─── L'état : à sauver, à restaurer sans animation ───────────────────────
  exporter() {
    const montees = {}, plateau = {};
    for (const p of Object.values(this.pieces)) { if (p.posee) montees[p.type] = p.palier; else plateau[p.type] = p.palier; }
    return { montees, plateau, boitierRetire: this.etat.boitierRetire, palierBoitier: this.etat.palierBoitier, disquette: this.etat.disquette };
  }
  // Les pièces de départ : tout au palier 0, sur le plateau.
  depart() { for (const t of PLATEAU) if (!this.piecesDuType(t).length) this.creerPiece(t, 0); }
  restaurer(etat) {
    if (!etat || !etat.montees) { this.depart(); return; }
    for (const [t, k] of Object.entries(etat.montees)) { const p = this.creerPiece(t, k); if (!p.posee) this.placer(p); }
    for (const [t, k] of Object.entries(etat.plateau || {})) if (PLATEAU.includes(t)) this.creerPiece(t, k);
    this.depart();
    this.etat.boitierRetire = !!etat.boitierRetire;
    if (etat.palierBoitier) this.appliquerBoitier(etat.palierBoitier);
    if (this.montee() && !this.etat.boitierRetire) this.poserBoitier(false);
    if (etat.disquette && this.disquettes[etat.disquette] && this.etat.lecteur) { this.etat.disquette = etat.disquette; this.disquettes[etat.disquette].groupe.position.copy(this.positionDisquette()); }
    for (const c of Object.values(this.cables)) this.majCable(c);
  }
  // Tout monter d'un coup (la partie 2 commence sur une machine montée) : ce qui attend sur le plateau se pose.
  monterTout() {
    for (const t of MONTAGE) { if (this.etat[t]) continue; this.placer(this.surLePlateau(t) || this.creerPiece(t, 0)); }
    for (const c of Object.values(this.cables)) this.majCable(c);
    if (!this.etat.boitier && !this.etat.boitierRetire) this.poserBoitier(false);
  }

  // ─── Pour la boutique et les tests ──────────────────────────────────────
  // Où est un objet à l'écran (coordonnées client) : une pièce (« cpu:0 »), un support
  // (« support:ram »), « bouton », « reset », « ecran », une disquette (« disquette:OS »).
  cible(nom) {
    this.scene.updateMatrixWorld(true);   // les matrices peuvent dater d'avant un rhabillage
    let v = null;
    if (this.pieces[nom]) {   // le centre du plus gros morceau de la pièce (pas le centre du groupe, qui peut tomber entre deux)
      let gros = null, vol = -1;
      this.pieces[nom].groupe.traverse((o) => { if (!o.isMesh) return; const t = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); const vo = t.x * t.y * t.z; if (vo > vol) { vol = vo; gros = o; } });
      v = new THREE.Box3().setFromObject(gros).getCenter(new THREE.Vector3());
    }
    else if (nom.startsWith("support:")) { const m = this.supports[nom.slice(8)]; v = m && m[0].getWorldPosition(new THREE.Vector3()).add(V(0, 0.1, 0)); }   // le connecteur, pas la baie (qu'une pièce voisine peut cacher)
    else if (nom.startsWith("disquette:")) { const d = this.disquettes[nom.slice(10)]; v = d && d.groupe.position.clone().add(V(0, 0, -0.15)); }
    else if (nom === "bouton") v = (this.etat.boitier ? this.boutonBoitier : this.bouton).getWorldPosition(new THREE.Vector3()).add(this.etat.boitier ? V(0, 0, 0.14) : V(0, 0.08, 0));   // la face avant du bouton, pas son centre
    else if (nom === "reset") v = (this.etat.boitier ? this.boitier.children.find((o) => o.userData.role === "reset") : this.scene.children.find((o) => o.userData.role === "reset")).getWorldPosition(new THREE.Vector3()).add(this.etat.boitier ? V(0, 0, 0.14) : V(0, 0.06, 0));
    else if (nom === "ecran") v = ECRAN.centre.clone();
    if (!v) return null;
    const p = v.project(this.camera), r = this.canvas.getBoundingClientRect();
    if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || p.z > 1) return null;   // hors du panneau : pas cliquable
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }
  // Une vignette d'une pièce (ou d'un boîtier) pour la boutique : rendue une fois, en PNG.
  vignette(type, k) {
    const cle = `${type}:${k}`; this.vignettes = this.vignettes || {};
    if (this.vignettes[cle]) return this.vignettes[cle];
    if (!this.mini) {
      const c = document.createElement("canvas"); c.width = 300; c.height = 200;
      const renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
      const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight("#dfe6ff", "#3a2e28", 1.2)); const d = new THREE.DirectionalLight("#fff4e0", 1.8); d.position.set(3, 6, 4); scene.add(d);
      this.mini = { canvas: c, renderer, scene, camera: new THREE.PerspectiveCamera(28, 1.5, 0.05, 60) };
    }
    const g = type === "boitier" ? this.miniBoitier(k) : this.groupe(type, k);
    this.mini.scene.add(g);
    const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), t = b.getSize(new THREE.Vector3()), rayon = Math.max(t.x, t.y * 1.4, t.z);
    this.mini.camera.position.set(c.x + rayon * 1.25, c.y + rayon * 1.0, c.z + rayon * 1.45); this.mini.camera.lookAt(c);
    this.mini.renderer.render(this.mini.scene, this.mini.camera);
    const url = this.mini.canvas.toDataURL("image/png");
    this.mini.scene.remove(g); g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    this.vignettes[cle] = url; return url;
  }
  // Un petit boîtier d'échantillon, dans une finition.
  miniBoitier(k) {
    const g = new THREE.Group();
    const m = k === 0 ? mat("#ffffff", { map: TEX.tole(), roughness: 0.55, metalness: 0.2 }) : k === 1 ? mat("#23252c", { roughness: 0.4, metalness: 0.3 }) : mat("#bfe3ff", { transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false });
    const corps = boite(2.4, 0.6, 1.6, m); const facade = boite(2.42, 0.62, 0.04, k === 0 ? "#cfc9b8" : k === 1 ? "#1b1d22" : mat("#bfe3ff", { transparent: true, opacity: 0.45, depthWrite: false })); facade.position.z = 0.81;
    const fenteB = boite(0.6, 0.05, 0.03, C.noir); fenteB.position.set(0.7, 0.05, 0.83); const bouton = cylindre(0.08, 0.04, C.alerte); bouton.rotation.x = Math.PI / 2; bouton.position.set(-0.8, 0, 0.84);
    g.add(corps, facade, fenteB, bouton);
    if (k === 2) { const carte = boite(1.8, 0.04, 1.2, mat("#ffffff", { map: TEX.circuit() })); carte.position.y = -0.2; g.add(carte); const led = boite(2.3, 0.03, 0.03, mat("#ff4d8b", { emissive: "#ff4d8b", emissiveIntensity: 1.5 })); led.position.set(0, 0.3, 0.8); g.add(led); }
    return g;
  }

  rendre() {
    const t = performance.now();
    for (let i = this.anims.length - 1; i >= 0; i--) if (!this.anims[i]()) this.anims.splice(i, 1);
    if (this.vol) this.vol(); else { this.borner(); this.controls.update(); }
    this.ecranMat.uniforms.temps.value = t / 1000;
    if (this.guide.halo) { const k = 1 + 0.08 * Math.sin(t / 160); this.guide.halo.scale.set(k, k, k); this.guide.halo.material.opacity = 0.55 + 0.3 * Math.sin(t / 160); }
    for (let i = this.poussieres.length - 1; i >= 0; i--) { const d = this.poussieres[i], k = (t - d.t0) / d.duree; if (k >= 1) { this.scene.remove(d.mesh); this.poussieres.splice(i, 1); continue; } d.mesh.position.addScaledVector(d.v, 0.016); d.v.y -= 0.004; d.mesh.material.opacity = 0.6 * (1 - k); d.mesh.scale.setScalar(d.taille * (1 + k * 1.5)); d.mesh.lookAt(this.camera.position); }
    this.ondesChaleur(t);
    if (this.selection && this.pieces[this.selection] && !this.zoome) this.eclairer(this.pieces[this.selection].groupe, 0.3 + 0.15 * Math.sin(performance.now() / 180));
    if (this.dernierPointeur && !this.zoome) { this.survoler(this.toucher(this.dernierPointeur)); }
    // les ventilateurs tournent avec la température (machine éteinte, ils ne tournent pas)
    if (this.etat.allume) this.rampeVentilo = Math.min(1, this.rampeVentilo + 0.012); else this.rampeVentilo = Math.max(0, this.rampeVentilo - 0.03);
    const vitesse = (0.08 + (this.temperature / 100) * 0.5) * this.rampeVentilo;
    for (const p of Object.values(this.pieces)) for (const h of p.helices) h.rotation.y += vitesse;
    if (this.bande.visible) { const c = new THREE.Color().setHSL((t / 6000) % 1, 0.9, 0.6); this.bande.material.color.copy(c); this.bande.material.emissive.copy(c); }
    this.texture.needsUpdate = true;
    // la secousse : un décalage de la caméra pendant le rendu seulement
    let dec = null; if (this.secousse) { const k = (t - this.secousse.t0) / 320; if (k >= 1) this.secousse = null; else { const f = this.secousse.force * R.pc.secousse * R.juice.facteur * (1 - k) * 0.12; dec = V((Math.random() - 0.5) * f, (Math.random() - 0.5) * f, (Math.random() - 0.5) * f); this.camera.position.add(dec); } }
    if (this.qualite.bloom && R.pc.bloom > 0) { this.bloom.strength = R.pc.bloom; this.bloom.threshold = R.pc.bloomSeuil; this.composer.render(); } else this.renderer.render(this.scene, this.camera);
    if (dec) this.camera.position.sub(dec);
    this.mesurer(t);
  }

  // ─── La salle, les modèles, le décor ─────────────────────────────────────
  // Les murs, le sol, le plafond, la plinthe : des matières PBR d'ambientCG.
  construireSalle() {
    const s = this.scene, S = SALLE, L = S.murDroit - S.murGauche, P = S.murDevant - S.murFond;
    const sol = new THREE.Mesh(new THREE.PlaneGeometry(L, P), TEX.pbr("WoodFloor051", [6, 6])); sol.rotation.x = -Math.PI / 2; sol.position.set((S.murGauche + S.murDroit) / 2, S.sol, (S.murFond + S.murDevant) / 2); sol.receiveShadow = true; s.add(sol);
    const platre = () => TEX.pbr("Plaster001", [4, 3], { color: "#cfd6e4" });
    const fond = new THREE.Mesh(new THREE.PlaneGeometry(L, S.plafond - S.sol), platre()); fond.position.set((S.murGauche + S.murDroit) / 2, (S.sol + S.plafond) / 2, S.murFond); fond.receiveShadow = true; s.add(fond);
    const gauche = new THREE.Mesh(new THREE.PlaneGeometry(P, S.plafond - S.sol), platre()); gauche.rotation.y = Math.PI / 2; gauche.position.set(S.murGauche, (S.sol + S.plafond) / 2, (S.murFond + S.murDevant) / 2); gauche.receiveShadow = true; s.add(gauche);
    const droit = new THREE.Mesh(new THREE.PlaneGeometry(P, S.plafond - S.sol), platre()); droit.rotation.y = -Math.PI / 2; droit.position.set(S.murDroit, (S.sol + S.plafond) / 2, (S.murFond + S.murDevant) / 2); s.add(droit);
    const devant = new THREE.Mesh(new THREE.PlaneGeometry(L, S.plafond - S.sol), platre()); devant.rotation.y = Math.PI; devant.position.set((S.murGauche + S.murDroit) / 2, (S.sol + S.plafond) / 2, S.murDevant); s.add(devant);
    const plafond = new THREE.Mesh(new THREE.PlaneGeometry(L, P), mat("#e8e6e0")); plafond.rotation.x = Math.PI / 2; plafond.position.set((S.murGauche + S.murDroit) / 2, S.plafond, (S.murFond + S.murDevant) / 2); s.add(plafond);
    for (const [w, h, d, x, z] of [[L, 1.6, 0.2, (S.murGauche + S.murDroit) / 2, S.murFond + 0.1], [0.2, 1.6, P, S.murGauche + 0.1, (S.murFond + S.murDevant) / 2], [0.2, 1.6, P, S.murDroit - 0.1, (S.murFond + S.murDevant) / 2]]) { const pl = boite(w, h, d, "#e8e6e0"); pl.position.set(x, S.sol + 0.8, z); s.add(pl); }
    // la lampe de bureau éclaire l'établi (le modèle vient après)
    this.lampe = new THREE.SpotLight("#ffe2b0", R.pc.lampe, 40, 0.5, 0.6, 1.0); this.lampe.position.set(-7.0, 7.8, -8.6); this.lampe.target.position.set(0, 0, -0.3); this.lampe.castShadow = true; this.lampe.shadow.mapSize.set(1024, 1024); this.lampe.shadow.bias = -0.0005; s.add(this.lampe, this.lampe.target);
    this.scene.fog = null; this.scene.background = new THREE.Color("#2a2f45");
  }
  // Les modèles libres : le bureau, le moniteur CRT, le clavier, le décor ; puis les pièces se rhabillent.
  async habiller() {
    const s = this.scene, poser = (m, x, y, z, ry = 0, nom = "") => { m.position.set(x, y, z); m.rotation.y = ry; m.userData.nom = nom || m.userData.nom; s.add(m); this.decor.push(m); return m; };
    const [bureau, moniteur, clavier, lecteur, cpu, ram] = await Promise.all([modele("bureau", { taille: 32 }), modele("moniteur", { taille: 7.2, rotation: 2 }), modele("clavier", { taille: 8.6 }), modele("lecteur", { taille: 3.0 }), modele("cpu", { taille: 1.15 }), modele("ram", { taille: 2.8, rotation: 1 })]);
    // le bureau : son plateau sous le tapis, étiré en profondeur
    const dimB = bureau.userData.dimensions; bureau.scale.z *= 24 / dimB.z; dimB.z = 24; bureau.scale.y *= (-0.34 - SALLE.sol) / dimB.y; dimB.y = -0.34 - SALLE.sol;   // 160 × 120 cm, ses pieds sur le sol, son plateau sous le tapis
    poser(bureau, 0, SALLE.sol, 0, 0, "bureau"); this.scene.remove(this.planProvisoire);
    bureau.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set("#d8b48a"); } });   // le meuble, éclairci
    const dessus = boite(32.4, 0.1, dimB.z + 0.4, TEX.pbr("Wood051", [5, 4])); dessus.position.set(0, -0.35, 0); dessus.receiveShadow = true; dessus.userData.nom = "dessus"; s.add(dessus); this.decor.push(dessus);   // le plateau en bois clair
    // le moniteur : la dalle vient se coller sur son tube
    poser(moniteur, ECRAN.centre.x, -0.3, -8.0, 0, "moniteur"); this.scene.remove(this.moniteurProvisoire); this.cliquables = this.cliquables.filter((c) => c !== this.moniteurProvisoire.children[0]);
    moniteur.traverse((o) => { o.userData = { role: "ecran", nom: "L'écran", detail: this.etat.allume ? "clique-le pour le voir en grand" : "éteint tant que la machine ne tourne pas" }; }); moniteur.userData.nom = "moniteur"; this.cliquables.push(moniteur); this.ecranMeshes = [this.dalle, moniteur];
    const bb = new THREE.Box3().setFromObject(moniteur); this.dalle.position.set(ECRAN.centre.x, -0.3 + (bb.max.y + 0.3) * 0.56, bb.max.z - 0.42); ECRAN.centre.copy(this.dalle.position);
    ECRAN.largeur = (bb.max.x - bb.min.x) * 0.76; ECRAN.hauteur = ECRAN.largeur * 0.75; this.dalle.geometry.dispose(); this.dalle.geometry = new THREE.PlaneGeometry(ECRAN.largeur, ECRAN.hauteur);   // la dalle à la taille du tube (4/3)
    this.cables.ecran.points = [V(ECRAN.centre.x, 0.9, bb.min.z + 0.6), V(ECRAN.centre.x + 0.4, -0.22, bb.max.z + 0.3)];
    // le clavier
    // le modèle du clavier est dessiné en diagonale : on cherche l'angle qui rend sa boîte la plus petite, le grand côté le long de x
    // (boîtes précises : les sommets, pas les boîtes locales, puisque le modèle est tourné dans sa géométrie)
    let meilleur = 0, aire = Infinity; for (let a = -Math.PI / 2; a <= Math.PI / 2; a += Math.PI / 90) { clavier.rotation.y = a; clavier.updateMatrixWorld(true); const t = new THREE.Box3().setFromObject(clavier, true).getSize(new THREE.Vector3()); if (t.x * t.z < aire && t.x > t.z) { aire = t.x * t.z; meilleur = a; } }
    poser(clavier, 1.2, -0.3, 5.6, meilleur, "clavier"); this.scene.remove(this.clavierProvisoire); this.cliquables = this.cliquables.filter((c) => c !== this.clavierProvisoire); clavier.traverse((o) => { o.userData = { role: "clavier", nom: "Le clavier", detail: "ce que tu tapes va dans la mémoire, case 1792" }; }); clavier.userData.nom = "clavier"; this.cliquables.push(clavier);
    // le processeur, la barrette et le lecteur : les modèles entrent dans les pièces
    cpu.children[0].rotation.x = -Math.PI / 2; cpu.updateMatrixWorld(true); const bc = new THREE.Box3().setFromObject(cpu); cpu.children[0].position.y -= bc.min.y;
    const [priseVga, portVga, prisePs2, portPs2, priseAtx, portAtx] = await Promise.all(["prise-vga", "port-vga", "prise-ps2", "port-ps2", "prise-atx", "port-atx"].map((n) => modele(n, { taille: { "prise-vga": 1.2, "port-vga": 1.4, "prise-ps2": 1.25, "port-ps2": 0.64, "prise-atx": 1.02, "port-atx": 1.1 }[n] })));
    this.modeles = { cpu, ram, lecteur, "prise-vga": priseVga, "prise-ps2": prisePs2, "prise-atx": priseAtx };
    // les ports du fond : le modèle prend la place du port dessiné (même position, même rôle)
    for (const [type, porteur] of [["ecran", portVga], ["clavier", portPs2], ["alim", portAtx]]) {
      const ancien = this.supports[type][0], m = this.instance(porteur === portVga ? "port-vga" : porteur === portPs2 ? "port-ps2" : "port-atx") || porteur.clone(true);
      this.modeles[type === "ecran" ? "port-vga" : type === "clavier" ? "port-ps2" : "port-atx"] = porteur;
      m.position.set(ancien.position.x, 0.06, ancien.position.z); m.traverse((o) => { o.userData = { role: "support", piece: type, nom: TYPES[type].support, detail: TYPES[type].supportDetail }; });
      this.scene.remove(ancien); this.cliquables = this.cliquables.filter((c) => c !== ancien); this.scene.add(m); this.cliquables.push(m); this.supports[type][0] = m;
    }
    this.rhabiller();
    // le décor
    const [chaise, lampe, etagere, fenetre, tableau, plante, tasse, tournevis, boiteDisquettes, carton] = await Promise.all([modele("chaise", { taille: 22 }), modele("lampe", { taille: 9, rotation: 1 }), modele("etagere", { taille: 32 }), modele("fenetre", { taille: 30 }), modele("tableau", { taille: 18 }), modele("plante", { taille: 10 }), modele("tasse", { taille: 2.0 }), modele("tournevis", { taille: 4.0 }), modele("boite-disquettes", { taille: 3.4 }), modele("carton", { taille: 8 })]);
    poser(chaise, 17, SALLE.sol, 20, 2.8, "chaise"); poser(lampe, -8.6, -0.3, -9.2, 0, "lampe"); poser(etagere, 17.0, SALLE.sol, SALLE.murFond + 3.4, 0, "etagere"); poser(fenetre, SALLE.murGauche + 0.9, 4, -4, Math.PI / 2, "fenetre");
    poser(tableau, -1.0, 8.5, SALLE.murFond + 0.1, 0, "tableau"); this.tableau = tableau; this.etapesMur(this.etapesEnAttente || []);
    poser(plante, 11.5, -0.3, -8.5, 0, "plante"); poser(tasse, -5.4, -0.3, 9.2, -0.6, "tasse"); poser(tournevis, 1.5, -0.3, 9.8, 0.3, "tournevis"); poser(boiteDisquettes, 12.9, -0.3, 5.0, -0.3, "boite-disquettes");
    poser(carton, SALLE.murGauche + 5.5, SALLE.sol, SALLE.murFond + 5.0, 0.3, "carton"); const carton2 = carton.clone(true); poser(carton2, SALLE.murGauche + 6.0, SALLE.sol + carton.userData.dimensions.y * 0.78, SALLE.murFond + 5.2, -0.2, "carton2");
    this.modeles.carton = carton;
    // une fenêtre dans le mur : un rectangle clair derrière les carreaux
    const jour = new THREE.Mesh(new THREE.PlaneGeometry(27, 25), new THREE.MeshBasicMaterial({ color: "#dfefff" })); jour.rotation.y = Math.PI / 2; jour.position.set(SALLE.murGauche + 0.05, 4 + 12.5, -4); s.add(jour);
    this.sur({ type: "modeles" });
  }
  // Les pièces déjà là se refont avec les modèles (même état, mêmes positions).
  rhabiller() {
    for (const p of Object.values(this.pieces)) {
      if (!["cpu", "ram", "lecteur", "ecran", "clavier", "alim"].includes(p.type)) continue;
      const contenu = this.groupe(p.type, p.palier), g = new THREE.Group(); const b0 = new THREE.Box3().setFromObject(contenu), centre = b0.getCenter(new THREE.Vector3()); centre.y = 0; contenu.position.sub(centre); g.add(contenu);
      p.centre = centre; g.position.copy(p.posee ? this.cibleDe(p) : p.groupe.position); g.rotation.copy(p.groupe.rotation); g.userData = p.groupe.userData; g.traverse((o) => { o.userData.piece = p.type; o.userData.id = p.id; });
      this.scene.remove(p.groupe); this.cliquables = this.cliquables.filter((c) => c !== p.groupe); this.scene.add(g); this.cliquables.push(g); g.updateMatrixWorld(true);   // à jour tout de suite : un clic peut arriver avant la prochaine image
      p.groupe = g; p.helices = contenu.helices || []; p.led = contenu.led || null; if (!p.posee) p.repos.copy(g.position);
    }
    for (const c of Object.values(this.cables)) this.majCable(c);
  }
  // Le tableau de liège : les étapes sur des post-it ; une étape faite est barrée.
  etapesMur(liste) {
    this.etapesEnAttente = liste; if (!this.tableau) return;
    for (const n of this.notes) this.scene.remove(n); this.notes = [];
    const cols = 4, w = 3.4, h = 3.4;
    liste.slice(0, 8).forEach((e, i) => {
      const c = document.createElement("canvas"); c.width = 256; c.height = 256; const g = c.getContext("2d");
      g.fillStyle = ["#fff07a", "#ffd27a", "#b8f07a", "#7ad8ff"][i % 4]; g.fillRect(0, 0, 256, 256); g.fillStyle = "#1b1d26"; g.font = "bold 30px sans-serif"; g.fillText(`${i + 1}.`, 16, 40);
      g.font = "26px sans-serif"; const mots = e.texte.split(" "); let ligne = "", y = 82; for (const m of mots) { if (g.measureText(ligne + m).width > 224) { g.fillText(ligne, 16, y); y += 32; ligne = ""; if (y > 236) break; } ligne += m + " "; } if (y <= 236) g.fillText(ligne, 16, y);
      if (e.fait) { g.strokeStyle = "#e14b4b"; g.lineWidth = 10; g.beginPath(); g.moveTo(24, 150); g.lineTo(232, 110); g.stroke(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const note = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
      note.position.set(this.tableau.position.x - 6.3 + (i % cols) * 4.2, this.tableau.position.y + 8.2 - Math.floor(i / cols) * 4.1, SALLE.murFond + 0.5); note.rotation.z = (i % 2 ? -1 : 1) * 0.04; note.castShadow = true;
      this.scene.add(note); this.notes.push(note);
    });
  }

  // ─── Le juice : poussière, secousse, éclair, LED, ondes de chaleur ───────
  poussiere(position, n = 12, force = 0.35) {
    if (!R.pc.poussiere) return;
    if (!this.texPoussiere) { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(230,220,200,1)"); r.addColorStop(1, "rgba(230,220,200,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); this.texPoussiere = new THREE.CanvasTexture(c); }
    for (let i = 0; i < Math.round(n * R.pc.poussiere * R.juice.facteur); i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.texPoussiere, transparent: true, opacity: 0.6, depthWrite: false }));
      const a = Math.random() * Math.PI * 2; m.position.copy(position); const taille = 0.15 + Math.random() * 0.2; m.scale.setScalar(taille);
      this.scene.add(m); this.poussieres.push({ mesh: m, v: V(Math.cos(a) * force * (0.5 + Math.random()), 0.08 + Math.random() * 0.1, Math.sin(a) * force * (0.5 + Math.random())), t0: performance.now(), duree: 500 + Math.random() * 400, taille });
    }
  }
  secouer(force = 1) { if (force * R.pc.secousse > 0) this.secousse = { t0: performance.now(), force }; }
  // La pièce s'enclenche : elle s'écrase d'un dixième et reprend sa forme, un éclair doré sur le support, de la poussière.
  enclenchement(p) {
    const g = p.groupe, t0 = performance.now(); this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 260); const e = Math.sin(k * Math.PI); g.scale.set(1 + 0.08 * e, 1 - 0.12 * e, 1 + 0.08 * e); if (k >= 1) g.scale.set(1, 1, 1); return k < 1; });
    const supports = this.supports[p.type] || (p.type === "refroidissement" && this.etat.cpu ? [this.pieces[this.etat.cpu].groupe] : []);
    for (const m of supports) { const t1 = performance.now(); this.anims.push(() => { const k = Math.min(1, (performance.now() - t1) / 450); this.eclairer(m, 0.9 * (1 - k)); return k < 1; }); }
    this.poussiere(g.position.clone().add(V(0, 0.05, 0)), 8, 0.3);
    this.sur({ type: "choc", quoi: p.type });
  }
  clignoterLecteur() {
    const p = this.pieces[this.etat.lecteur]; if (!p || !p.led) return;
    const t0 = performance.now(); this.anims.push(() => { const k = (performance.now() - t0) / 900; p.led.material.emissiveIntensity = k < 1 && Math.floor(k * 8) % 2 === 0 ? 2.5 : 0; return k < 1; });
  }
  // Au-dessus de 70 degrés, l'air tremble au-dessus du processeur.
  ondesChaleur(t) {
    const cpu = this.pieces[this.etat.cpu];
    if (!R.pc.chaleurOndes || !cpu || this.temperature < 70 || this.etat.boitier) { for (const o of this.ondes) this.scene.remove(o); this.ondes = []; return; }
    if (!this.ondes.length) for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), new THREE.MeshBasicMaterial({ color: "#ffd0a0", transparent: true, opacity: 0.18, depthWrite: false })); m.userData.phase = i / 5; this.scene.add(m); this.ondes.push(m); }
    this.ondes.forEach((m, i) => { const k = ((t / 1400) + m.userData.phase) % 1; m.position.set(cpu.groupe.position.x + Math.sin(t / 300 + i) * 0.25, cpu.groupe.position.y + 0.9 + k * 1.6, cpu.groupe.position.z); m.material.opacity = 0.2 * (1 - k) * Math.min(1, (this.temperature - 70) / 20); m.lookAt(this.camera.position); });
  }

  // ─── Le guide : la cible qui respire, le fantôme de la pièce ─────────────
  montrerGuide(p) {
    this.cacherGuide(); if (!R.pc.guide) return;
    const d = TYPES[p.type], cible = this.cibleDe(p);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.95, 48), new THREE.MeshBasicMaterial({ color: C.or, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })); halo.rotation.x = -Math.PI / 2; halo.position.set(cible.x, cible.y + 0.12, cible.z); halo.renderOrder = 5; this.scene.add(halo);
    const fantome = new THREE.Group(); const matF = new THREE.MeshBasicMaterial({ color: "#a7f070", transparent: true, opacity: 0.32, depthWrite: false });
    p.groupe.traverse((o) => { if (o.isMesh) { const m = new THREE.Mesh(o.geometry, matF); o.updateWorldMatrix(true, false); m.matrixAutoUpdate = false; m.matrix.copy(p.groupe.matrixWorld.clone().invert().multiply(o.matrixWorld)); fantome.add(m); } });
    fantome.position.copy(cible).add(V(0, 0.35, 0)); fantome.rotation.y = p.angle; fantome.renderOrder = 6; this.scene.add(fantome);
    this.guide = { halo, fantome, type: p.type, mat: matF }; this.majGuide(p);
  }
  majGuide(p) { if (!this.guide.fantome) return; this.guide.mat.color.set("#a7f070"); this.guide.halo.material.color.set("#a7f070"); this.guide.fantome.rotation.y = p.angle; }
  cacherGuide() { if (this.guide.halo) this.scene.remove(this.guide.halo); if (this.guide.fantome) this.scene.remove(this.guide.fantome); this.guide = { halo: null, fantome: null, type: null }; }

  // ─── La caméra : les vues, le cadrage, les bornes, la qualité ────────────
  vue(nom) { if (this.zoome || this.introVol) return Promise.resolve(); const v = nom === "carte" ? VUES.carte : VUE; this.controls.enabled = false; return this.voler(v.position, v.cible, 900).then(() => { this.controls.enabled = true; }); }
  // Un vol en cours est remplacé par le nouveau (la promesse de l'ancien se résout aussi).

  // Une pièce en main : la caméra glisse pour voir la pièce et son support ensemble.
  cadrer(p) {
    if (this.zoome || this.introVol || this.vol) return;
    const a = p.groupe.position.clone(), b = this.cibleDe(p), milieu = a.clone().add(b).multiplyScalar(0.5); milieu.y = 0.3;
    // assez loin pour que la pièce et son support tiennent tous deux dans la largeur du panneau
    const demiFov = Math.atan(Math.tan((this.camera.fov / 2) * Math.PI / 180) * this.camera.aspect);
    const dist = Math.max(9, (a.distanceTo(b) / 2 + 2.8) / Math.tan(demiFov)), dir = this.camera.position.clone().sub(this.controls.target).normalize(); dir.y = Math.max(dir.y, 0.6); dir.normalize();
    this.cadree = true; this.controls.enabled = false; this.voler(milieu.clone().add(dir.multiplyScalar(dist)), milieu, 700).then(() => { this.controls.enabled = true; });
  }
  // La caméra est-elle en train de bouger (intro, vol, retour prévu) ? Les tests attendent qu'elle se pose.
  occupee() { return !!(this.vol || this.introVol || this.retourPrevu); }
  // Les boîtes englobantes (monde) de tout ce qui est solide : pour les tests de collision.
  solides() {
    const out = [], boite = (o) => new THREE.Box3().setFromObject(o, true);
    for (const p of Object.values(this.pieces)) out.push({ nom: p.id, type: "piece", posee: p.posee, b: boite(p.groupe) });
    for (const [nom, d] of Object.entries(this.disquettes)) out.push({ nom: "disquette:" + nom, type: "disquette", b: boite(d.groupe) });
    for (const m of this.decor) out.push({ nom: "decor:" + (m.userData.nom || m.children[0]?.name || out.length), type: "decor", b: boite(m) });
    if (this.boitier.visible) out.push({ nom: "boitier", type: "boitier", b: boite(this.boitier) });
    for (const n of this.notes) out.push({ nom: "note", type: "note", b: boite(n) });
    return out.map((s) => ({ ...s, b: { min: s.b.min.toArray(), max: s.b.max.toArray() } }));
  }
  borner() { const c = this.controls.target; c.x = Math.max(-10, Math.min(12, c.x)); c.y = Math.max(-0.3, Math.min(6, c.y)); c.z = Math.max(-9, Math.min(10, c.z)); if (this.camera.position.y < 0.2) this.camera.position.y = 0.2; }
  appliquerQualite(niveau) {
    const haute = niveau === "haute"; this.qualite.bloom = haute; this.qualite.ombres = haute && !!R.pc.ombres;
    this.renderer.shadowMap.enabled = this.qualite.ombres; this.renderer.setPixelRatio(haute ? Math.min(1.5, devicePixelRatio) : 1);
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    this.qualite.niveau = niveau;
  }
  // Les premières secondes : si la machine rame, le bloom et les ombres se coupent.
  mesurer(t) {
    if (this.qualite.decidee) return; const m = this.qualite.mesure; m.push(t); if (m.length < 30 && t - m[0] < 5000) return;
    const ips = 1000 / ((m[m.length - 1] - m[0]) / (m.length - 1)); this.qualite.decidee = true;
    if (ips < 24) { this.appliquerQualite("basse"); this.sur({ type: "qualite", niveau: "basse", ips }); }
  }
  // La livraison d'une pièce achetée : un carton tombe sur le plateau, s'ouvre, la pièce en sort.
  livrer(type, k) {
    const p = this.creerPiece(type, k); if (!p) return p;
    const carton = this.modeles.carton ? this.modeles.carton.clone(true) : null; if (!carton) { p.groupe.position.y += 3; this.glisser(p.groupe, p.repos, 700); return p; }
    carton.position.copy(p.repos).setY(3.5); carton.rotation.y = 0.2; this.scene.add(carton);
    const g = p.groupe, repos = p.repos.clone(); g.position.copy(repos).setY(repos.y - 0.6); g.visible = false;
    const t0 = performance.now();
    this.anims.push(() => {
      const k = (performance.now() - t0) / 1000;
      if (k < 0.5) carton.position.y = -0.3 + 3.8 * (1 - Math.pow(k / 0.5, 2));
      else if (k < 0.55) { if (carton.position.y !== -0.3) { carton.position.y = -0.3; this.poussiere(repos.clone().setY(-0.2), 8, 0.3); this.secouer(0.3); this.sur({ type: "choc", quoi: "carton" }); } }
      else if (k < 1.2) { g.visible = true; g.position.y = repos.y - 0.6 + 1.3 * facile((k - 0.55) / 0.65); }
      else if (k < 1.5) { g.visible = true; g.position.y = repos.y + 0.7 - 0.7 * facile((k - 1.2) / 0.3); carton.position.x += 0.06; carton.scale.multiplyScalar(0.96); }
      else { g.visible = true; g.position.copy(repos); this.scene.remove(carton); return false; }   // (une image lente peut sauter les étapes du milieu)
      return true;
    });
    return p;
  }
}
