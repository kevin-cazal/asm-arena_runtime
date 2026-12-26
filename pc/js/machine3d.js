// La machine en 3D (three.js) : le bureau, la carte mère et ses supports, le plateau des pièces,
// l'écran, le clavier, les prises, le boîtier. Kevin, 17/12 : pas de glisser libre, des rotations
// de 90° et des détrompeurs. Kevin, 26/12 : plus de collisions, une pièce choisie est surlignée,
// une infobulle nomme ce qu'on survole, la rotation tourne toujours dans le même sens, l'étape
// « brancher » (écran, clavier, bloc d'alimentation), le boîtier qui se pose seul, la caméra qui
// plonge sur l'écran à l'allumage. Puis la boutique (page « PC Boutique et pièces ») : chaque
// pièce a un type et un palier (pc/js/pieces.js), une pièce achetée arrive sur le plateau, une
// pièce remplacée y retourne, le refroidissement se pose sur le processeur, les ventilateurs
// tournent avec la température, trois boîtiers.
// On clique une pièce (elle se soulève), on la tourne (R ou le bouton), on clique son support :
// si le détrompeur passe, elle se pose ; sinon elle cogne et revient.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import * as TEX from "./textures.js";
import { CATALOGUE } from "./pieces.js";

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

// Les types de pièces : le nom du support, où la pièce se pose, où elle attend sur le plateau,
// le quart de tour de départ (jamais 0 : elle arrive toujours mal tournée), la raison du refus.
export const TYPES = {
  cpu: { support: "Support du processeur", supportDetail: "le triangle doré dans un coin", cible: V(-1.6, 0.19, -0.9), attente: V(-5.4, -0.26, -4.6), rotation: 2, cle: true, raison: "le point doré du processeur n'est pas dans le coin du triangle", etape: "cpu" },
  refroidissement: { support: "Le processeur", supportDetail: "le refroidissement se pose dessus", cible: V(-1.6, 0.37, -0.9), attente: V(-5.4, -0.26, -3.0), rotation: 1, cle: false, raison: "", etape: "radiateur" },
  ram: { support: "Fente de la barrette", supportDetail: "l'ergot doré décalé", cible: V(1.1, 0.2, 0.1), attente: V(-5.4, -0.26, -0.9), rotation: 1, cle: true, raison: "l'encoche de la barrette n'est pas en face de l'ergot", etape: "ram" },
  lecteur: { support: "Connecteur de la nappe", supportDetail: "le creux doré d'un côté", cible: V(2.4, 0.17, 1.9), attente: V(-5.4, -0.26, 1.7), rotation: 2, cle: true, raison: "l'ergot de la nappe n'est pas en face du creux", etape: "lecteur" },
  ecran: { nom: "Prise de l'écran", detail: "la sortie : ce que la machine affiche", support: "Port de l'écran", supportDetail: "un trapèze : le grand côté vers l'arrière", cible: V(0.2, 0.2, -2.0), attente: V(0.4, -0.22, -3.6), rotation: 2, cle: true, raison: "la prise de l'écran est à l'envers : le grand côté du trapèze va vers l'arrière", etape: "brancher" },
  clavier: { nom: "Prise du clavier", detail: "l'entrée : ce que tu tapes", support: "Port du clavier", supportDetail: "l'ergot doré", cible: V(-2.6, 0.2, -2.0), attente: V(-2.8, -0.22, -3.6), rotation: 1, cle: true, raison: "l'encoche de la prise du clavier n'est pas en face de l'ergot", etape: "brancher" },
  alim: { support: "Connecteur d'alimentation", supportDetail: "le loquet doré d'un côté", cible: V(2.1, 0.24, -2.0), attente: V(-5.4, -0.26, 4.1), rotation: 2, cle: true, raison: "le clip de la prise d'alimentation n'est pas du côté du loquet", etape: "brancher" },
};
// Ce qu'il faut pour que la machine soit montée.
export const MONTAGE = ["cpu", "refroidissement", "ram", "lecteur", "ecran", "clavier", "alim"];
const PLATEAU = ["cpu", "refroidissement", "ram", "lecteur", "alim"];
const DETAILS = { cpu: (p) => `exécute ${p.cycles} instructions par seconde`, ram: (p) => `${p.cases} cases, vides à l'allumage`, lecteur: (p) => `lit des disquettes de ${p.mots} mots au plus`, alim: (p) => `fournit ${p.fournit} W à la carte mère`, refroidissement: (p) => `absorbe la chaleur ${p.absorbe}` };
const VUE = { position: V(1.0, 12.2, 15.2), cible: V(-1.0, 0.0, -0.5) };
const ECRAN = { centre: V(-0.6, 2.6, -5.17), largeur: 4.0, hauteur: 2.5 };

export class Machine3D {
  // canvas : où dessiner ; textureCanvas : le canvas de l'écran texte ; sur(evt) : ce qui se passe
  constructor(canvas, textureCanvas, sur = () => {}) {
    this.sur = sur; this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); this.renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene(); this.scene.background = TEX.fond(); this.scene.fog = new THREE.Fog("#242a44", 18, 34);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100); this.camera.position.copy(VUE.position);
    this.controls = new OrbitControls(this.camera, canvas); this.controls.target.copy(VUE.cible); this.controls.enableDamping = true; this.controls.maxPolarAngle = 1.45; this.controls.minDistance = 4; this.controls.maxDistance = 22;
    this.scene.add(new THREE.HemisphereLight("#dfe6ff", "#3a2e28", 0.9));
    const soleil = new THREE.DirectionalLight("#fff4e0", 1.6); soleil.position.set(6, 11, 5); soleil.castShadow = true; soleil.shadow.mapSize.set(1536, 1536);
    Object.assign(soleil.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 30 }); soleil.shadow.bias = -0.0005; soleil.shadow.camera.updateProjectionMatrix(); this.scene.add(soleil);
    const contre = new THREE.DirectionalLight("#9ab0ff", 0.5); contre.position.set(-6, 5, -6); this.scene.add(contre);
    this.raycaster = new THREE.Raycaster(); this.pointeur = new THREE.Vector2();
    this.anims = []; this.cliquables = []; this.selection = null; this.survol = null; this.zoome = false; this.vol = null;
    this.verrou = false;          // la machine tourne : on ne touche pas aux pièces
    this.temperature = 0;         // 0 à 100, la page la met à jour : les ventilateurs suivent
    this.etat = { cpu: null, refroidissement: null, ram: null, lecteur: null, ecran: null, clavier: null, alim: null, disquette: null, allume: false, boitier: false, boitierRetire: false, palierBoitier: 0 };
    this.pieces = {};
    this.construire(textureCanvas);
    canvas.addEventListener("pointerdown", (e) => { this.depart = [e.clientX, e.clientY]; });
    canvas.addEventListener("pointerup", (e) => { if (this.depart && Math.hypot(e.clientX - this.depart[0], e.clientY - this.depart[1]) < 6) this.clic(e); this.depart = null; });
    canvas.addEventListener("pointermove", (e) => { this.dernierPointeur = e; });
    canvas.addEventListener("pointerleave", () => { this.dernierPointeur = null; this.survoler(null); });
    this.redimensionner(); new ResizeObserver(() => this.redimensionner()).observe(canvas.parentElement || canvas);
  }
  redimensionner() {
    const el = this.canvas.parentElement || this.canvas; const w = Math.max(200, el.clientWidth), h = Math.max(200, el.clientHeight);
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  // ─── La scène ───────────────────────────────────────────────────────────
  construire(textureCanvas) {
    const s = this.scene;
    // le bureau et le tapis sous la carte
    const bureau = new THREE.Mesh(new THREE.PlaneGeometry(30, 22), mat("#ffffff", { map: TEX.bois(), roughness: 0.85 })); bureau.rotation.x = -Math.PI / 2; bureau.position.y = -0.3; bureau.receiveShadow = true; s.add(bureau);
    const tapis = boite(9.4, 0.04, 6.6, "#262b3a", { roughness: 0.95 }); tapis.position.set(1.0, -0.28, 0.1); s.add(tapis);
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
    const conn = boite(0.3, 0.16, 1.1, C.noir); conn.position.set(2.4, 0.14, 1.9); s.add(conn);
    const creux = boite(0.12, 0.17, 0.22, C.or); creux.position.set(2.4, 0.14, 1.9 + 0.6); s.add(creux);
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
    const baie = new THREE.Group(); const fond = boite(2.0, 0.08, 1.4, C.plastique); fond.position.y = -0.24; const railG = boite(0.08, 0.6, 1.4, C.plastique); railG.position.set(-0.96, 0.02, 0); const railD = railG.clone(); railD.position.x = 0.96; baie.add(fond, railG, railD); baie.position.set(4.0, 0, 1.9); s.add(baie);
    const baieAlim = new THREE.Group(); const fondA = boite(1.7, 0.08, 1.7, C.plastique); fondA.position.y = -0.24; const railA = boite(0.08, 0.7, 1.7, C.plastique); railA.position.set(-0.81, 0.07, 0); const railB = railA.clone(); railB.position.x = 0.81; baieAlim.add(fondA, railA, railB); baieAlim.position.set(4.3, 0, -2.0); s.add(baieAlim);
    // les boutons de la carte : allumer (rouge) et redémarrer (petit)
    this.bouton = cylindre(0.2, 0.18, C.alerte); this.bouton.position.set(-2.5, 0.15, 2.0); this.bouton.userData = { role: "bouton", nom: "Bouton d'allumage", detail: "allume, ou éteint" }; s.add(this.bouton); this.cliquables.push(this.bouton);
    const reset = cylindre(0.11, 0.14, "#9aa5c1"); reset.position.set(-1.95, 0.13, 2.0); reset.userData = { role: "reset", nom: "Bouton de redémarrage", detail: "la machine repart du BIOS" }; s.add(reset); this.cliquables.push(reset);
    // le moniteur : la texture de l'écran texte
    this.texture = new THREE.CanvasTexture(textureCanvas); this.texture.magFilter = THREE.NearestFilter; this.texture.colorSpace = THREE.SRGBColorSpace;
    this.ecranMat = new THREE.MeshBasicMaterial({ map: this.texture, color: "#2a2d36" });
    const ecran = new THREE.Mesh(new THREE.PlaneGeometry(ECRAN.largeur, ECRAN.hauteur), this.ecranMat); ecran.position.copy(ECRAN.centre); s.add(ecran);
    const cadre = boite(4.6, 3.0, 0.36, "#d8d3c4"); cadre.position.set(ECRAN.centre.x, ECRAN.centre.y, ECRAN.centre.z - 0.23); s.add(cadre);
    const vitre = boite(4.2, 2.7, 0.02, "#0b0c12"); vitre.position.set(ECRAN.centre.x, ECRAN.centre.y, ECRAN.centre.z - 0.03); s.add(vitre);
    const colonne = boite(0.8, 1.2, 0.5, "#c8c3b4"); colonne.position.set(ECRAN.centre.x, 0.3, ECRAN.centre.z - 0.35); s.add(colonne);
    const socle = boite(2.0, 0.08, 1.3, "#c8c3b4"); socle.position.set(ECRAN.centre.x, -0.26, ECRAN.centre.z - 0.3); s.add(socle);
    this.ecranMeshes = [ecran, cadre, vitre]; for (const m of this.ecranMeshes) { m.userData = { role: "ecran", nom: "L'écran", detail: "éteint tant que la machine ne tourne pas" }; this.cliquables.push(m); }
    // le clavier, devant : une plaque et ses touches
    const clavier = new THREE.Group(); const plaqueC = boite(4.2, 0.22, 1.5, C.plastique); clavier.add(plaqueC);
    const touche = TEX.touche();
    for (let r = 0; r < 4; r++) for (let k = 0; k < 14; k++) { if (r === 3 && k > 2 && k < 11) continue; const t = boite(0.24, 0.1, 0.24, mat("#ffffff", { map: touche, roughness: 0.5 })); t.position.set(-1.85 + k * 0.285 + r * 0.07, 0.16, -0.5 + r * 0.32); clavier.add(t); }
    const espace = boite(2.2, 0.1, 0.24, mat("#ffffff", { map: touche, roughness: 0.5 })); espace.position.set(0.1, 0.16, 0.46); clavier.add(espace);
    clavier.position.set(0.3, -0.19, 4.6); clavier.traverse((o) => { o.userData = { role: "clavier", nom: "Le clavier", detail: "ce que tu tapes va dans la mémoire, case 1792" }; }); s.add(clavier); this.cliquables.push(clavier);
    // le plateau des pièces, à gauche
    const plateau = boite(3.3, 0.08, 10.8, "#20242f"); plateau.position.set(-5.4, -0.3, -0.2); s.add(plateau);
    const bordure = boite(3.4, 0.12, 10.9, "#2b2f3c"); bordure.position.set(-5.4, -0.34, -0.2); s.add(bordure);
    // les supports, pour le clic et l'infobulle
    this.supports = { cpu: [socket], ram: [fente, ergot], lecteur: [conn, creux, baie], ecran: [portEcran], clavier: [portClavier], alim: [portAlim, baieAlim] };
    for (const [type, meshes] of Object.entries(this.supports)) for (const m of meshes) { m.traverse((o) => { o.userData = { role: "support", piece: type, nom: TYPES[type].support, detail: TYPES[type].supportDetail }; }); this.cliquables.push(m); }
    // les prises de l'écran et du clavier (un seul palier)
    this.creerPiece("ecran", 0); this.creerPiece("clavier", 0);
    // les câbles : de l'appareil à sa prise, recalculés quand la prise bouge
    this.cables = {
      ecran: this.cable("#3d4660", [V(ECRAN.centre.x, 0.9, ECRAN.centre.z - 0.4), V(ECRAN.centre.x + 0.3, -0.22, ECRAN.centre.z + 0.5)], "ecran", V(0, 0, -0.3)),
      clavier: this.cable("#3d4660", [V(-1.7, -0.15, 3.9), V(-3.5, -0.24, 3.2), V(-3.55, -0.24, -2.6), V(-3.3, -0.22, -3.7)], "clavier", V(-0.3, 0, 0)),
      alim: this.cable("#15171f", [V(7.5, -0.24, -8.5), V(6.0, -0.24, -5.0)], "alim", V(2.2, 0.4, -0.7)),
    };
    this.disquettes = {};
    this.boitier = this.construireBoitier(); this.boitier.visible = false; s.add(this.boitier);
  }

  // ─── Les pièces : un groupe par instance (type + palier) ─────────────────
  // Le détrompeur est à l'endroit qui convient quand la rotation vaut 0.
  cpu(k) { const g = new THREE.Group(); const c = boite(1.2, 0.14, 1.2, C.cpu, { metalness: 0.3, roughness: 0.4 }); const d = boite(0.9, 0.22, 0.9, k === 0 ? "#6b7590" : k === 1 ? "#3a5a9a" : "#8a6a2a", { metalness: 0.5, roughness: 0.35 }); d.position.y = 0.18; const pt = cylindre(0.07, 0.03, C.or, 16); pt.position.set(-0.48, 0.085, -0.48); const e = plaque(0.6, 0.3, String(CATALOGUE.cpu.paliers[k].cycles), ACCENT[k]); e.position.set(0, 0.3, 0); g.add(c, d, pt, e); return g; }
  barrette(k) { const g = new THREE.Group(); const b = boite(0.12, 1.0, 2.8, k === 2 ? "#2b1d53" : C.ram); b.position.y = 0.5; const n = 4 + 2 * k; for (let i = 0; i < n; i++) { const p = boite(0.14, 0.3, 0.3, k === 0 ? C.noir : k === 1 ? "#1b2d4a" : "#3a2a10"); p.position.set(0, 0.55, -1.1 + i * (2.2 / (n - 1))); g.add(p); } for (let i = 0; i < 28; i++) { const c = boite(0.13, 0.08, 0.06, C.or); c.position.set(0, 0.04, -1.35 + i * 0.1); g.add(c); } const enc = boite(0.14, 0.12, 0.14, C.or); enc.position.set(0, 0.06, -0.6); const e = plaque(0.3, 0.9, `${CATALOGUE.ram.paliers[k].cases / 1024} Ki`, ACCENT[k]); e.rotation.z = -Math.PI / 2; e.rotation.y = Math.PI / 2; e.position.set(0.075, 0.5, 0.9); g.add(b, enc, e); return g; }
  lecteur(k) {
    const g = new THREE.Group();
    const l = boite(1.7, 0.45, 1.1, C.lecteur); l.position.set(1.6, 0.22, 0);
    const face = boite(1.7, 0.47, 0.06, k === 0 ? "#e8e6e0" : k === 1 ? "#cfdcf5" : "#f0e2b8"); face.position.set(1.6, 0.22, 0.55);
    const fenteL = boite(1.0, 0.07, 0.08, C.noir); fenteL.position.set(1.6, 0.26, 0.58);
    const led = boite(0.1, 0.06, 0.04, C.ok); led.position.set(2.2, 0.1, 0.59);
    const nappe = boite(0.75, 0.04, 0.6, C.nappe); nappe.position.set(0.42, 0.05, 0);
    const prise = boite(0.3, 0.16, 1.0, C.noir); prise.position.set(0, 0.1, 0);
    const ergotN = boite(0.12, 0.17, 0.22, C.or); ergotN.position.set(0, 0.1, 0.55);
    const e = plaque(0.8, 0.4, String(CATALOGUE.lecteur.paliers[k].mots), ACCENT[k], "mots"); e.position.set(1.6, 0.455, -0.15);
    g.add(l, face, fenteL, led, nappe, prise, ergotN, e); return g;
  }
  alimentation(k) {
    const g = new THREE.Group();
    const bloc = boite(1.4, 1.0, 1.4, k === 1 ? "#4a5a7a" : k === 2 ? "#3a3030" : "#8a8f9f", { metalness: 0.4, roughness: 0.45 }); bloc.position.set(2.2, 0.5, 0);
    for (let i = 0; i < 5; i++) { const t = boite(1.2, 0.04, 0.03, C.noir); t.position.set(2.2, 0.2 + i * 0.16, -0.71); g.add(t); }
    const e = plaque(0.9, 0.5, `${CATALOGUE.alim.paliers[k].fournit} W`, ACCENT[k]); e.position.set(2.2, 1.01, 0);
    const prisemur = boite(0.5, 0.3, 0.1, C.noir); prisemur.position.set(2.2, 0.4, -0.72);
    const corps = boite(1.02, 0.34, 0.42, "#e8e4d8"); corps.position.y = 0.17; const clip = boite(0.3, 0.38, 0.08, C.or); clip.position.set(0, 0.19, 0.25);
    const FILS = ["#ffd21f", "#e14b4b", "#1b1d26", "#ff8c1a", "#1b1d26", "#e14b4b", "#ffd21f", "#1b1d26", "#8b5cf6", "#1b1d26", "#e14b4b", "#3d8bff"];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 12; i++) {
      const x = -0.41 + i * 0.075, z = -0.1 + r * 0.2;
      const trou = boite(0.05, 0.02, 0.05, C.noir); trou.position.set(x, 0.345, z); g.add(trou);
      const courbe = new THREE.CatmullRomCurve3([V(x, 0.36, z), V(x + 0.3, 0.42, z * 0.6), V(1.4, 0.3 + r * 0.06, 0)]);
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
  // La prise VGA : la coque bleue en trapèze et ses 15 broches, le capot gris, deux vis moletées.
  priseEcran() {
    const g = new THREE.Group();
    const corps = new THREE.Mesh(trapeze(0.72, 0.54, 0.28, 0.22), mat(C.ecran)); corps.castShadow = true; g.add(corps);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { const b = cylindre(0.014, 0.1, C.or, 6); b.position.set(-0.24 + i * 0.12 + (r - 1) * 0.03, -0.05, -0.08 + r * 0.08); g.add(b); }
    const capot = boite(1.0, 0.34, 0.52, "#5a5f6e", { roughness: 0.7 }); capot.position.set(0, 0.39, 0); g.add(capot);
    const serre = boite(0.5, 0.2, 0.3, "#5a5f6e"); serre.position.set(0, 0.62, -0.05); g.add(serre);
    for (const x of [-0.6, 0.6]) { const vis = cylindre(0.07, 0.36, "#9aa5c1", 12); vis.position.set(x, 0.3, 0); const tete = cylindre(0.09, 0.06, "#c2c3c7", 8); tete.position.set(x, 0.5, 0); g.add(vis, tete); }
    return g;
  }
  // La prise PS/2 : une bague métal, six broches, la clé plastique (le détrompeur), le corps violet.
  priseClavier() {
    const g = new THREE.Group();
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
    const d = TYPES[type], g = this.groupe(type, k);
    g.rotation.y = d.rotation * Math.PI / 2; g.position.copy(d.attente);
    // la pièce est centrée sur sa place d'attente, quelle que soit sa forme (plus de collisions)
    const b = new THREE.Box3().setFromObject(g), centre = b.getCenter(new THREE.Vector3());
    g.position.x += d.attente.x - centre.x; g.position.z += d.attente.z - centre.z; g.position.y = d.attente.y;
    g.userData = { role: "piece", piece: type, id, nom: this.nomPiece(type, k), detail: this.detailPiece(type, k) }; g.traverse((o) => { o.userData.piece = type; o.userData.id = id; });
    this.scene.add(g); this.cliquables.push(g);
    const p = { id, type, palier: k, groupe: g, rotation: d.rotation, angle: g.rotation.y, posee: false, repos: g.position.clone(), helices: g.helices || [] };
    this.pieces[id] = p;
    if (posee) this.placer(p);
    else if (anime) { g.position.y += 3; this.glisser(g, p.repos, 700); }
    if (this.cables && this.cables[type]) this.majCable(this.cables[type]);
    return p;
  }
  // Poser une pièce d'un coup, sans animation (l'état restauré, la partie 2 qui commence montée).
  placer(p) {
    p.posee = true; p.rotation = 0; p.angle = 0; p.groupe.rotation.y = 0; p.groupe.position.copy(TYPES[p.type].cible); this.etat[p.type] = p.id;
    if (p.type === "cpu") p.groupe.userData.detail = this.detailPiece("cpu", p.palier) + " · le refroidissement se pose dessus";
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
    const g = p.groupe, fin = g.position.clone().add(c.decalage.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y));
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
    const fenteB = boite(1.15, 0.12, 0.06, C.noir); fenteB.position.set(4.0, 0.75, 3.19);
    const trait = boite(1.7, 0.5, 0.02, "#bfb9a8"); trait.position.set(4.0, 0.75, 3.185); this.traitBoitier = trait;
    const led = boite(0.14, 0.06, 0.04, C.ok); led.position.set(3.3, 0.5, 3.19); this.ledBoitier = led;
    const bouton = cylindre(0.24, 0.1, C.alerte); bouton.rotation.x = Math.PI / 2; bouton.position.set(-2.4, 0.65, 3.2); bouton.userData = { role: "bouton", nom: "Bouton d'allumage", detail: "allume, ou éteint" }; this.boutonBoitier = bouton;
    const reset = cylindre(0.12, 0.1, "#9aa5c1"); reset.rotation.x = Math.PI / 2; reset.position.set(-1.7, 0.65, 3.2); reset.userData = { role: "reset", nom: "Bouton de redémarrage", detail: "la machine repart du BIOS" };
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
    const g = new THREE.Group(); const d = boite(0.9, 0.04, 0.9, "#1b1d26"); const et = boite(0.6, 0.045, 0.38, mat("#ffffff", { map: TEX.etiquette(nom, couleur), roughness: 0.9 })); et.position.set(0, 0.005, -0.22);
    const vol = boite(0.32, 0.045, 0.3, "#9aa5c1", { metalness: 0.6, roughness: 0.3 }); vol.position.set(0.12, 0.005, 0.22); const trou = cylindre(0.1, 0.05, "#444a60", 16); trou.position.set(0, 0, 0.1); g.add(d, et, vol, trou);
    g.userData = { role: "disquette", nom }; g.traverse((o) => { o.userData.disquette = nom; o.userData.nom = `Disquette « ${nom} »`; o.userData.detail = description; });
    const k = Object.keys(this.disquettes).length, rang = k < 3 ? 0 : 1; g.position.set(3.5 + (k % 3) * 1.1 + rang * 0.55, -0.26, 4.0 + rang * 1.1); this.scene.add(g); this.cliquables.push(g);
    this.disquettes[nom] = { groupe: g, repos: g.position.clone(), couleur };
  }

  // ─── Le pointeur : le clic, le survol et l'infobulle ─────────────────────
  toucher(e) {
    const r = this.canvas.getBoundingClientRect();
    this.pointeur.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointeur, this.camera);
    const hit = this.raycaster.intersectObjects(this.cliquables.filter((o) => o.visible), true)[0];   // le boîtier retiré ne bloque pas le clic
    if (!hit) return null;
    let o = hit.object; while (o && !(o.userData && o.userData.role)) o = o.parent;
    return o ? { objet: o, u: { ...hit.object.userData, ...o.userData, nom: hit.object.userData.nom || o.userData.nom, detail: hit.object.userData.detail || o.userData.detail } } : null;
  }
  // Le clic : une pièce (la prendre), un support (la poser), une disquette (l'insérer), les boutons, l'écran.
  clic(e) {
    if (this.vol) return;
    const t = this.toucher(e); if (!t) return;
    const u = t.u, sel = this.selection && this.pieces[this.selection];
    if (u.role === "piece" && this.pieces[u.id] && this.pieces[u.id].posee) {
      // une pièce montée : le refroidissement se pose sur le processeur ; une pièce du même type en main la remplace
      if (u.piece === "cpu" && sel && sel.type === "refroidissement") this.poser("refroidissement");
      else if (sel && sel.type === u.piece) this.poser(u.piece);
      return;
    }
    if (u.role === "piece" && this.pieces[u.id]) { this.prendre(u.id); return; }
    if (u.role === "disquette") { this.insererDisquette(u.disquette); return; }
    if (u.role === "support") { if (u.piece === "cpu" && sel && sel.type === "refroidissement") this.poser("refroidissement"); else this.poser(u.piece); }
    else if (u.role === "bouton") this.sur({ type: "bouton" });
    else if (u.role === "reset") this.sur({ type: "reset" });
    else if (u.role === "ecran") this.sur({ type: "ecran" });
  }
  survoler(t) {
    const avant = this.survol && this.survol.objet; const apres = t && t.objet;
    if (avant !== apres) {
      if (avant) this.eclairer(avant, avant.userData.id && this.selection === avant.userData.id ? 0.35 : 0);
      if (apres && !(apres.userData.role === "piece" && this.pieces[apres.userData.id] && this.pieces[apres.userData.id].posee)) this.eclairer(apres, apres.userData.id && this.selection === apres.userData.id ? 0.5 : 0.12);
      this.canvas.style.cursor = apres ? "pointer" : "";
    }
    const memeNom = this.survol && t && this.survol.u.nom === t.u.nom;
    this.survol = t;
    if (avant !== apres && !memeNom) this.sur({ type: "survol", nom: t ? t.u.nom : null, detail: t ? t.u.detail : "" });
  }
  eclairer(objet, intensite) { objet.traverse((o) => { if (o.isMesh && o.material.emissive && o !== this.bande) { o.material.emissive.set(C.or); o.material.emissiveIntensity = intensite; } }); }

  // ─── Les gestes ──────────────────────────────────────────────────────────
  prendre(id) {
    const p = this.pieces[id]; if (!p || p.posee) return;
    if (this.verrou) { this.sur({ type: "refus", piece: p.type, raison: "éteins la machine avant de toucher aux pièces" }); return; }
    if (this.selection && this.selection !== id && this.pieces[this.selection]) this.eclairer(this.pieces[this.selection].groupe, 0);
    this.selection = id; this.eclairer(p.groupe, 0.35);
    for (const q of Object.values(this.pieces)) if (!q.posee) this.glisser(q.groupe, q.id === id ? q.repos.clone().add(V(0, 0.6, 0)) : q.repos, 400, this.cables[q.type] ? () => this.majCable(this.cables[q.type]) : null);
    this.sur({ type: "selection", piece: p.type, palier: p.palier, rotation: p.rotation, cle: TYPES[p.type].cle });
  }
  // Un quart de tour, toujours dans le même sens (l'angle s'accumule : pas de retour en arrière).
  tourner() {
    const p = this.selection && this.pieces[this.selection]; if (!p || p.posee) return;
    p.rotation = (p.rotation + 1) % 4; const depart = p.angle, cible = depart + Math.PI / 2; p.angle = cible;
    const g = p.groupe, t0 = performance.now(), cab = this.cables[p.type];
    this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 260); g.rotation.y = depart + (cible - depart) * facile(k); if (cab) this.majCable(cab); return k < 1; });
    this.sur({ type: "rotation", piece: p.type, rotation: p.rotation, cle: TYPES[p.type].cle });
  }
  // Poser la pièce choisie sur le support de son type. Une pièce du même type déjà montée
  // retourne au plateau (le remplacement) ; le refroidissement suit le processeur qu'on retire.
  poser(type) {
    const p = this.selection && this.pieces[this.selection];
    if (!p) { this.sur({ type: "refus", piece: type, raison: "prends d'abord la pièce sur le plateau" }); return; }
    if (p.type !== type) { this.sur({ type: "refus", piece: type, raison: `${p.groupe.userData.nom} ne va pas là (${TYPES[type].support.toLowerCase()})` }); return; }
    if (this.verrou) { this.sur({ type: "refus", piece: type, raison: "éteins la machine avant de toucher aux pièces" }); return; }
    if (type === "refroidissement" && !this.etat.cpu) { this.sur({ type: "refus", piece: type, raison: "pose d'abord le processeur" }); return; }
    const d = TYPES[type], cible = d.cible, cab = this.cables[type];
    if (d.cle && p.rotation !== 0) {
      // le détrompeur bloque : la pièce vient au-dessus, cogne, tremble, revient
      const g = p.groupe, dep = g.position.clone(), haut = cible.clone().add(V(0, 0.9, 0)), t0 = performance.now();
      this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 900); const e = k < 0.4 ? facile(k / 0.4) : 1; g.position.lerpVectors(dep, haut, e); if (k > 0.4 && k < 0.75) g.position.x += Math.sin(k * 90) * 0.04; if (k > 0.75) g.position.lerpVectors(haut, dep, (k - 0.75) / 0.25); if (cab) this.majCable(cab); return k < 1; });
      this.sur({ type: "refus", piece: type, raison: d.raison });
      return;
    }
    const remplacee = this.etat[type] ? this.pieces[this.etat[type]] : null;
    if (remplacee) this.demonter(remplacee.id);
    if (type === "cpu" && this.etat.refroidissement) this.demonter(this.etat.refroidissement);
    p.posee = true; this.selection = null; this.eclairer(p.groupe, 0); this.etat[type] = p.id;
    if (type === "cpu") p.groupe.userData.detail = this.detailPiece("cpu", p.palier) + " · le refroidissement se pose dessus";
    const g = p.groupe, dep = g.position.clone(), haut = cible.clone().add(V(0, 1.2, 0)), t0 = performance.now();
    this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 800); if (k < 0.5) g.position.lerpVectors(dep, haut, facile(k / 0.5)); else g.position.lerpVectors(haut, cible, Math.pow((k - 0.5) / 0.5, 2)); if (cab) this.majCable(cab); if (k >= 1) this.apresPose(); return k < 1; });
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
    if (anime) { const g = this.boitier, t0 = performance.now(); g.position.y = 3.5; this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 900); g.position.y = 3.5 * (1 - doux(k)); if (k >= 1) this.sur({ type: "boitier", pose: true }); return k < 1; }); }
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
  positionDisquette(boitier = this.etat.boitier) { return boitier ? V(4.0, 0.75, 3.35) : V(4.0, 0.42, 2.3); }
  insererDisquette(nom) {
    if (!this.etat.lecteur) { this.sur({ type: "refus", piece: "disquette", raison: "il n'y a pas de lecteur" }); return; }
    if (this.etat.disquette && this.etat.disquette !== nom) { this.sur({ type: "refus", piece: "disquette", raison: `le lecteur contient déjà « ${this.etat.disquette} » : éjecte-la` }); return; }
    if (this.etat.disquette === nom) { this.ejecter(); return; }
    const d = this.disquettes[nom]; this.etat.disquette = nom;
    this.glisser(d.groupe, this.positionDisquette(), 700);
    this.sur({ type: "insertion", disquette: nom });
  }
  ejecter() {
    const nom = this.etat.disquette; if (!nom) return;
    const d = this.disquettes[nom]; this.etat.disquette = null; this.glisser(d.groupe, d.repos, 500); this.sur({ type: "ejection", disquette: nom });
  }
  allumer(oui) {
    this.etat.allume = oui; this.verrou = oui; this.ecranMat.color.set(oui ? "#ffffff" : "#2a2d36");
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
    return new Promise((ok) => { this.vol = () => { const k = Math.min(1, (performance.now() - t0) / duree), e = doux(k); this.camera.position.lerpVectors(p0, position, e); this.controls.target.lerpVectors(c0, cible, e); this.camera.lookAt(this.controls.target); if (k >= 1) { this.vol = null; ok(); } }; });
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
    let v = null;
    if (this.pieces[nom]) {   // le centre du plus gros morceau de la pièce (pas le centre du groupe, qui peut tomber entre deux)
      let gros = null, vol = -1;
      this.pieces[nom].groupe.traverse((o) => { if (!o.isMesh) return; const t = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); const vo = t.x * t.y * t.z; if (vo > vol) { vol = vo; gros = o; } });
      v = new THREE.Box3().setFromObject(gros).getCenter(new THREE.Vector3());
    }
    else if (nom.startsWith("support:")) { const m = this.supports[nom.slice(8)]; v = m && m[m.length - 1].getWorldPosition(new THREE.Vector3()); }
    else if (nom.startsWith("disquette:")) { const d = this.disquettes[nom.slice(10)]; v = d && d.groupe.position.clone().add(V(0, 0, -0.15)); }
    else if (nom === "bouton") v = (this.etat.boitier ? this.boutonBoitier : this.bouton).getWorldPosition(new THREE.Vector3());
    else if (nom === "reset") v = (this.etat.boitier ? this.boitier.children.find((o) => o.userData.role === "reset") : this.scene.children.find((o) => o.userData.role === "reset")).getWorldPosition(new THREE.Vector3());
    else if (nom === "ecran") v = ECRAN.centre.clone();
    if (!v) return null;
    const p = v.project(this.camera), r = this.canvas.getBoundingClientRect();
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
    const fenteB = boite(0.5, 0.05, 0.03, C.noir); fenteB.position.set(0.7, 0.05, 0.83); const bouton = cylindre(0.08, 0.04, C.alerte); bouton.rotation.x = Math.PI / 2; bouton.position.set(-0.8, 0, 0.84);
    g.add(corps, facade, fenteB, bouton);
    if (k === 2) { const carte = boite(1.8, 0.04, 1.2, mat("#ffffff", { map: TEX.circuit() })); carte.position.y = -0.2; g.add(carte); const led = boite(2.3, 0.03, 0.03, mat("#ff4d8b", { emissive: "#ff4d8b", emissiveIntensity: 1.5 })); led.position.set(0, 0.3, 0.8); g.add(led); }
    return g;
  }

  rendre() {
    for (let i = this.anims.length - 1; i >= 0; i--) if (!this.anims[i]()) this.anims.splice(i, 1);
    if (this.vol) this.vol(); else this.controls.update();
    if (this.selection && this.pieces[this.selection] && !this.zoome) this.eclairer(this.pieces[this.selection].groupe, 0.3 + 0.15 * Math.sin(performance.now() / 180));
    if (this.dernierPointeur && !this.zoome) { this.survoler(this.toucher(this.dernierPointeur)); }
    // les ventilateurs tournent avec la température (machine éteinte, ils ne tournent pas)
    const vitesse = this.etat.allume ? 0.08 + (this.temperature / 100) * 0.5 : 0;
    for (const p of Object.values(this.pieces)) for (const h of p.helices) h.rotation.y += vitesse;
    if (this.bande.visible) { const c = new THREE.Color().setHSL((performance.now() / 6000) % 1, 0.9, 0.6); this.bande.material.color.copy(c); this.bande.material.emissive.copy(c); }
    this.texture.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
}
