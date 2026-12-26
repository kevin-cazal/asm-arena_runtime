// La machine en 3D (three.js) : le bureau, la carte mère et ses supports, le plateau des pièces,
// l'écran, le clavier, les prises, le boîtier. Kevin, 17/12 : pas de glisser libre, des rotations
// de 90° et des détrompeurs. Kevin, 26/12 : plus de collisions entre les pièces, une pièce
// choisie est surlignée, une infobulle nomme ce qu'on survole, la rotation tourne toujours dans le
// même sens, une étape « brancher » (écran, clavier, alimentation), le boîtier qui se pose seul
// quand tout est monté, la caméra qui plonge sur l'écran à l'allumage.
// On clique une pièce (elle se soulève), on la tourne (R ou le bouton), on clique son support :
// si le détrompeur passe, elle se pose ; sinon elle cogne et revient.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import * as TEX from "./textures.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = { piste: "#c9a63c", support: "#3a3f55", noir: "#111318", cpu: "#9aa5c1", ram: "#1d2b53", lecteur: "#c2c3c7", nappe: "#6b7590", or: "#ffcd75", alerte: "#e14b4b", ok: "#a7f070", plastique: "#2b2f3c", ecran: "#3d8bff", clavier: "#8b5cf6", alim: "#ebe6d8" };
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.1, ...o });
const boite = (w, h, d, c, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), c instanceof THREE.Material ? c : mat(c, o)); m.castShadow = m.receiveShadow = true; return m; };
const cylindre = (r, h, c, n = 24) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, n), mat(c)); m.castShadow = m.receiveShadow = true; return m; };
const facile = (k) => 1 - Math.pow(1 - k, 3);
const doux = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
// Un trapèze (la prise de l'écran, façon D-sub) : extrudé vers le haut.
function trapeze(haut, bas, prof, h) {
  const s = new THREE.Shape(); s.moveTo(-haut / 2, -prof / 2); s.lineTo(haut / 2, -prof / 2); s.lineTo(bas / 2, prof / 2); s.lineTo(-bas / 2, prof / 2); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); return g;
}

// Les pièces : le nom (l'infobulle), le support, où elle se pose, où elle attend, le quart de
// tour de départ (jamais 0 : la pièce arrive toujours mal tournée), la raison du refus.
export const PIECES = {
  cpu: { nom: "Processeur", detail: "exécute une instruction par cycle", support: "Support du processeur", supportDetail: "le triangle doré dans un coin", cible: V(-1.6, 0.19, -0.9), attente: V(-5.4, -0.26, -4.0), rotation: 2, raison: "le point doré du processeur n'est pas dans le coin du triangle", etape: "cpu" },
  ram: { nom: "Barrette de mémoire", detail: "8192 cases, vides à l'allumage", support: "Fente de la barrette", supportDetail: "l'ergot doré décalé", cible: V(1.1, 0.2, 0.1), attente: V(-5.4, -0.26, -2.0), rotation: 1, raison: "l'encoche de la barrette n'est pas en face de l'ergot", etape: "ram" },
  lecteur: { nom: "Lecteur de disquette", detail: "et sa nappe, à brancher sur la carte", support: "Connecteur de la nappe", supportDetail: "le creux doré d'un côté", cible: V(2.4, 0.17, 1.9), attente: V(-5.4, -0.26, 0.7), rotation: 2, raison: "l'ergot de la nappe n'est pas en face du creux", etape: "lecteur" },
  ecran: { nom: "Prise de l'écran", detail: "la sortie : ce que la machine affiche", support: "Port de l'écran", supportDetail: "un trapèze : le grand côté vers l'arrière", cible: V(-1.0, 0.2, -2.0), attente: V(-1.0, -0.22, -3.6), rotation: 2, raison: "la prise de l'écran est à l'envers : le grand côté du trapèze va vers l'arrière", etape: "brancher" },
  clavier: { nom: "Prise du clavier", detail: "l'entrée : ce que tu tapes", support: "Port du clavier", supportDetail: "l'ergot doré", cible: V(-2.2, 0.2, -2.0), attente: V(-2.6, -0.22, -3.6), rotation: 1, raison: "l'encoche de la prise du clavier n'est pas en face de l'ergot", etape: "brancher" },
  alim: { nom: "Bloc d'alimentation", detail: "transforme le courant du mur pour la carte mère", support: "Connecteur d'alimentation", supportDetail: "le loquet doré d'un côté", cible: V(2.1, 0.24, -2.0), attente: V(-5.4, -0.26, 3.3), rotation: 2, raison: "le clip de la prise d'alimentation n'est pas du côté du loquet", etape: "brancher" },
};
const ORDRE = ["cpu", "ram", "lecteur", "ecran", "clavier", "alim"];
const VUE = { position: V(1.6, 11.0, 14.2), cible: V(-0.5, 0.0, -0.4) };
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
    this.etat = { cpu: false, ram: false, lecteur: false, ecran: false, clavier: false, alim: false, disquette: null, allume: false, boitier: false, boitierRetire: false };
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
    const plaque = boite(6.4, 0.2, 5.4, "#3a3f55"); plaque.position.set(0, -0.16, 0); s.add(plaque);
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
    const portEcran = new THREE.Mesh(trapeze(0.9, 0.7, 0.42, 0.12), mat(C.support)); portEcran.position.set(-1.0, 0.06, -2.0); portEcran.castShadow = true; s.add(portEcran);
    const trouEcran = new THREE.Mesh(trapeze(0.72, 0.54, 0.28, 0.08), mat(C.ecran)); trouEcran.position.set(-1.0, 0.1, -2.0); s.add(trouEcran);
    const portClavier = cylindre(0.32, 0.12, C.support); portClavier.position.set(-2.2, 0.12, -2.0); s.add(portClavier);
    const trouClavier = cylindre(0.2, 0.06, C.clavier); trouClavier.position.set(-2.2, 0.19, -2.0); s.add(trouClavier);
    const ergotClavier = boite(0.08, 0.1, 0.1, C.or); ergotClavier.position.set(-2.2 + 0.24, 0.2, -2.0); s.add(ergotClavier);
    const portAlim = boite(1.0, 0.14, 0.5, C.noir); portAlim.position.set(2.1, 0.13, -2.0); s.add(portAlim);
    const loquet = boite(0.3, 0.2, 0.08, C.or); loquet.position.set(2.1, 0.16, -2.0 + 0.27); s.add(loquet);
    // la baie du lecteur, à droite de la carte : un fond et deux rails
    const baie = new THREE.Group(); const fond = boite(2.0, 0.08, 1.4, C.plastique); fond.position.y = -0.24; const railG = boite(0.08, 0.6, 1.4, C.plastique); railG.position.set(-0.96, 0.02, 0); const railD = railG.clone(); railD.position.x = 0.96; baie.add(fond, railG, railD); baie.position.set(4.0, 0, 1.9); s.add(baie);
    // la baie du bloc d'alimentation, au fond à droite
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
    const plateau = boite(3.3, 0.08, 9.8, "#20242f"); plateau.position.set(-5.4, -0.3, -0.3); s.add(plateau);
    const bordure = boite(3.4, 0.12, 9.9, "#2b2f3c"); bordure.position.set(-5.4, -0.34, -0.3); s.add(bordure);
    // les supports, pour le clic et l'infobulle
    this.supports = { cpu: [socket], ram: [fente, ergot], lecteur: [conn, creux, baie], ecran: [portEcran, trouEcran], clavier: [portClavier, trouClavier, ergotClavier], alim: [portAlim, loquet, baieAlim] };
    for (const [piece, meshes] of Object.entries(this.supports)) for (const m of meshes) { m.traverse((o) => { o.userData = { role: "support", piece, nom: PIECES[piece].support, detail: PIECES[piece].supportDetail }; }); this.cliquables.push(m); }
    // les pièces
    this.pieces = {};
    this.piece("cpu", this.cpu()); this.piece("ram", this.barrette()); this.piece("lecteur", this.lecteur());
    this.piece("ecran", this.priseEcran()); this.piece("clavier", this.priseClavier()); this.piece("alim", this.alimentation());
    // les câbles : de l'appareil à sa prise, recalculés quand la prise bouge
    this.cables = {
      ecran: this.cable("#3d4660", [V(ECRAN.centre.x, 0.9, ECRAN.centre.z - 0.4), V(ECRAN.centre.x - 0.2, -0.22, ECRAN.centre.z + 0.4)], "ecran", V(0, 0, -0.3)),
      clavier: this.cable("#3d4660", [V(-1.7, -0.15, 3.9), V(-3.5, -0.24, 3.2), V(-3.55, -0.24, -2.6), V(-3.3, -0.22, -3.7)], "clavier", V(-0.3, 0, 0)),
      alim: this.cable("#15171f", [V(7.5, -0.24, -8.5), V(6.0, -0.24, -5.0)], "alim", V(2.2, 0.4, -0.7)),
    };
    this.disquettes = {};
    this.boitier = this.construireBoitier(); this.boitier.visible = false; s.add(this.boitier);
  }
  // Les pièces : un groupe, son détrompeur à l'endroit qui convient quand la rotation vaut 0.
  cpu() { const g = new THREE.Group(); const c = boite(1.2, 0.14, 1.2, C.cpu, { metalness: 0.3, roughness: 0.4 }); const d = boite(0.9, 0.22, 0.9, "#6b7590", { metalness: 0.5, roughness: 0.35 }); d.position.y = 0.18; const pt = cylindre(0.07, 0.03, C.or, 16); pt.position.set(-0.48, 0.085, -0.48); g.add(c, d, pt); return g; }
  barrette() { const g = new THREE.Group(); const b = boite(0.12, 1.0, 2.8, C.ram); b.position.y = 0.5; for (let k = 0; k < 6; k++) { const p = boite(0.14, 0.3, 0.3, C.noir); p.position.set(0, 0.55, -1.1 + k * 0.44); g.add(p); } for (let k = 0; k < 28; k++) { const c = boite(0.13, 0.08, 0.06, C.or); c.position.set(0, 0.04, -1.35 + k * 0.1); g.add(c); } const enc = boite(0.14, 0.12, 0.14, C.or); enc.position.set(0, 0.06, -0.6); g.add(b, enc); return g; }
  lecteur() {
    const g = new THREE.Group();
    const l = boite(1.7, 0.45, 1.1, C.lecteur); l.position.set(1.6, 0.22, 0);
    const face = boite(1.7, 0.47, 0.06, "#e8e6e0"); face.position.set(1.6, 0.22, 0.55);
    const fente = boite(1.0, 0.07, 0.08, C.noir); fente.position.set(1.6, 0.26, 0.58);
    const led = boite(0.1, 0.06, 0.04, C.ok); led.position.set(2.2, 0.1, 0.59);
    const nappe = boite(0.75, 0.04, 0.6, C.nappe); nappe.position.set(0.42, 0.05, 0);
    const prise = boite(0.3, 0.16, 1.0, C.noir); prise.position.set(0, 0.1, 0);
    const ergot = boite(0.12, 0.17, 0.22, C.or); ergot.position.set(0, 0.1, 0.55);
    g.add(l, face, fente, led, nappe, prise, ergot); return g;
  }
  priseEcran() { const g = new THREE.Group(); const corps = new THREE.Mesh(trapeze(0.7, 0.52, 0.26, 0.22), mat(C.ecran)); corps.castShadow = true; const capot = boite(0.9, 0.3, 0.5, C.plastique); capot.position.set(0, 0.37, 0); const vis = cylindre(0.05, 0.3, "#9aa5c1", 10); vis.position.set(0.46, 0.3, 0); const vis2 = vis.clone(); vis2.position.x = -0.46; g.add(corps, capot, vis, vis2); return g; }
  priseClavier() { const g = new THREE.Group(); const corps = cylindre(0.19, 0.2, C.clavier); corps.position.y = 0.1; const enc = boite(0.08, 0.2, 0.1, C.or); enc.position.set(0.19, 0.1, 0); const capot = cylindre(0.3, 0.4, C.plastique); capot.position.y = 0.4; g.add(corps, enc, capot); return g; }
  // Le bloc d'alimentation : la boîte (dans sa baie), sa grille, le câble jusqu'à la prise à clip.
  alimentation() {
    const g = new THREE.Group();
    const bloc = boite(1.4, 1.0, 1.4, "#8a8f9f", { metalness: 0.4, roughness: 0.45 }); bloc.position.set(2.2, 0.5, 0);
    for (let k = 0; k < 5; k++) { const t = boite(1.2, 0.04, 0.03, C.noir); t.position.set(2.2, 0.2 + k * 0.16, -0.71); g.add(t); }
    const etiquette = boite(0.8, 0.5, 0.02, "#f4f1e8"); etiquette.position.set(2.2, 0.55, 0.71);
    const bande = boite(0.8, 0.12, 0.025, C.alerte); bande.position.set(2.2, 0.74, 0.71);
    const prisemur = boite(0.5, 0.3, 0.1, C.noir); prisemur.position.set(2.2, 0.4, -0.72);
    const fils = boite(1.1, 0.1, 0.3, C.alim); fils.position.set(0.95, 0.16, 0);
    const corps = boite(0.92, 0.3, 0.42, C.alim); corps.position.y = 0.15; const clip = boite(0.3, 0.34, 0.08, C.or); clip.position.set(0, 0.17, 0.25);
    for (let k = 0; k < 4; k++) { const f = boite(0.14, 0.05, 0.3, C.noir); f.position.set(-0.33 + k * 0.22, 0.32, 0); g.add(f); }
    g.add(bloc, etiquette, bande, prisemur, fils, corps, clip); return g;
  }
  piece(nom, groupe) {
    const d = PIECES[nom];
    groupe.rotation.y = d.rotation * Math.PI / 2; groupe.position.copy(d.attente);
    // la pièce est centrée sur sa place d'attente, quelle que soit sa forme (plus de collisions)
    const b = new THREE.Box3().setFromObject(groupe), centre = b.getCenter(new THREE.Vector3());
    groupe.position.x += d.attente.x - centre.x; groupe.position.z += d.attente.z - centre.z; groupe.position.y = d.attente.y;
    groupe.userData = { role: "piece", piece: nom, nom: d.nom, detail: d.detail }; groupe.traverse((o) => { o.userData.piece = nom; });
    this.scene.add(groupe); this.pieces[nom] = { groupe, rotation: d.rotation, angle: groupe.rotation.y, posee: false, repos: groupe.position.clone() }; this.cliquables.push(groupe);
  }
  // Un câble : un tube qui suit l'appareil jusqu'à la prise (le dernier point suit la pièce).
  cable(couleur, points, piece, decalage) {
    const c = { couleur, points, piece, decalage, mesh: null }; this.majCable(c); return c;
  }
  majCable(c) {
    const p = this.pieces[c.piece].groupe, fin = p.position.clone().add(c.decalage.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), p.rotation.y));
    const courbe = new THREE.CatmullRomCurve3([...c.points, fin.clone().add(V(0, 0.05, 0))], false, "catmullrom", 0.4);
    const geo = new THREE.TubeGeometry(courbe, 48, 0.045, 10, false);
    if (c.mesh) { c.mesh.geometry.dispose(); c.mesh.geometry = geo; } else { c.mesh = new THREE.Mesh(geo, mat(c.couleur, { roughness: 0.8 })); c.mesh.castShadow = true; this.scene.add(c.mesh); }
    if (c.piece === "alim") c.mesh.visible = this.pieces.alim.posee;   // le cordon mural n'existe qu'une fois le bloc dans sa baie
  }
  // Le boîtier : une tôle beige autour de la carte et de la baie, la fente et les boutons devant.
  construireBoitier() {
    const g = new THREE.Group(); const tole = mat("#ffffff", { map: TEX.tole(), roughness: 0.55, metalness: 0.2 });
    const corps = boite(8.8, 1.9, 6.0, tole); corps.position.set(1.0, 0.65, 0.1);
    const facade = boite(8.9, 1.95, 0.08, "#cfc9b8"); facade.position.set(1.0, 0.65, 3.14);
    const fente = boite(1.15, 0.12, 0.06, C.noir); fente.position.set(4.0, 0.75, 3.19);
    const trait = boite(1.7, 0.5, 0.02, "#bfb9a8"); trait.position.set(4.0, 0.75, 3.185);
    const led = boite(0.14, 0.06, 0.04, C.ok); led.position.set(3.3, 0.5, 3.19); this.ledBoitier = led;
    const bouton = cylindre(0.24, 0.1, C.alerte); bouton.rotation.x = Math.PI / 2; bouton.position.set(-2.4, 0.65, 3.2); bouton.userData = { role: "bouton", nom: "Bouton d'allumage", detail: "allume, ou éteint" }; this.boutonBoitier = bouton;
    const reset = cylindre(0.12, 0.1, "#9aa5c1"); reset.rotation.x = Math.PI / 2; reset.position.set(-1.7, 0.65, 3.2); reset.userData = { role: "reset", nom: "Bouton de redémarrage", detail: "la machine repart du BIOS" };
    for (let i = 0; i < 9; i++) { const v = boite(0.03, 1.2, 0.08, "#8f8a7c"); v.position.set(5.41, 0.65, -2.2 + i * 0.3); g.add(v); }
    const sortie = boite(5.5, 0.6, 0.04, C.noir); sortie.position.set(0.3, 0.1, -2.9); g.add(sortie);
    g.add(corps, facade, fente, trait, led, bouton, reset);
    g.traverse((o) => { if (!o.userData.role) o.userData = { role: "boitier", nom: "Le boîtier", detail: "« Retirer le boîtier » pour revoir la carte" }; });
    this.cliquables.push(g);
    return g;
  }
  disquette(nom, couleur, description = "") {
    const g = new THREE.Group(); const d = boite(0.9, 0.04, 0.9, "#1b1d26"); const et = boite(0.6, 0.045, 0.38, mat("#ffffff", { map: TEX.etiquette(nom, couleur), roughness: 0.9 })); et.position.set(0, 0.005, -0.22); et.rotation.y = 0;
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
    const hit = this.raycaster.intersectObjects(this.cliquables, true)[0];
    if (!hit) return null;
    let o = hit.object; while (o && !(o.userData && o.userData.role)) o = o.parent;
    return o ? { objet: o, u: { ...hit.object.userData, ...o.userData, nom: hit.object.userData.nom || o.userData.nom, detail: hit.object.userData.detail || o.userData.detail } } : null;
  }
  // Le clic : une pièce (la prendre), un support (la poser), une disquette (l'insérer), les boutons, l'écran.
  clic(e) {
    if (this.vol) return;
    const t = this.toucher(e); if (!t) return;
    const u = t.u;
    if (u.role === "piece" && !this.pieces[u.piece].posee) { this.prendre(u.piece); return; }
    if (u.role === "disquette") { this.insererDisquette(u.disquette); return; }
    if (u.role === "support") this.poser(u.piece);
    else if (u.role === "bouton") this.sur({ type: "bouton" });
    else if (u.role === "reset") this.sur({ type: "reset" });
    else if (u.role === "ecran") this.sur({ type: "ecran" });
  }
  survoler(t) {
    const avant = this.survol && this.survol.objet; const apres = t && t.objet;
    if (avant !== apres) {
      if (avant) this.eclairer(avant, avant.userData.piece && this.selection === avant.userData.piece ? 0.35 : 0);
      if (apres && !(apres.userData.piece && this.pieces[apres.userData.piece] && this.pieces[apres.userData.piece].posee && apres.userData.role === "piece")) this.eclairer(apres, apres.userData.piece && this.selection === apres.userData.piece ? 0.5 : 0.12);
      this.canvas.style.cursor = apres ? "pointer" : "";
    }
    const memeNom = this.survol && t && this.survol.u.nom === t.u.nom;
    this.survol = t;
    if (avant !== apres && !memeNom) this.sur({ type: "survol", nom: t ? t.u.nom : null, detail: t ? t.u.detail : "" });
  }
  eclairer(objet, intensite) { objet.traverse((o) => { if (o.isMesh && o.material.emissive) { o.material.emissive.set(C.or); o.material.emissiveIntensity = intensite; } }); }

  // ─── Les gestes ──────────────────────────────────────────────────────────
  prendre(nom) {
    if (this.selection && this.selection !== nom) this.eclairer(this.pieces[this.selection].groupe, 0);
    this.selection = nom; const p = this.pieces[nom]; this.eclairer(p.groupe, 0.35);
    for (const [n, q] of Object.entries(this.pieces)) if (!q.posee) this.glisser(q.groupe, n === nom ? q.repos.clone().add(V(0, 0.6, 0)) : q.repos, 400, this.cables[n] ? () => this.majCable(this.cables[n]) : null);
    this.sur({ type: "selection", piece: nom, rotation: p.rotation });
  }
  // Un quart de tour, toujours dans le même sens (l'angle s'accumule : pas de retour en arrière).
  tourner() {
    const p = this.selection && this.pieces[this.selection]; if (!p || p.posee) return;
    p.rotation = (p.rotation + 1) % 4; const depart = p.angle, cible = depart + Math.PI / 2; p.angle = cible;
    const g = p.groupe, t0 = performance.now(), cab = this.cables[this.selection];
    this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 260); g.rotation.y = depart + (cible - depart) * facile(k); if (cab) this.majCable(cab); return k < 1; });
    this.sur({ type: "rotation", piece: this.selection, rotation: p.rotation });
  }
  poser(nom) {
    const p = this.pieces[nom]; if (!p || p.posee) return;
    if (this.selection !== nom) { this.sur({ type: "refus", piece: nom, raison: "prends d'abord la pièce sur le plateau" }); return; }
    const cible = PIECES[nom].cible, cab = this.cables[nom];
    if (p.rotation !== 0) {
      // le détrompeur bloque : la pièce vient au-dessus, cogne, tremble, revient
      const g = p.groupe, dep = g.position.clone(), haut = cible.clone().add(V(0, 0.9, 0)), t0 = performance.now();
      this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 900); const e = k < 0.4 ? facile(k / 0.4) : 1; g.position.lerpVectors(dep, haut, e); if (k > 0.4 && k < 0.75) g.position.x += Math.sin(k * 90) * 0.04; if (k > 0.75) g.position.lerpVectors(haut, dep, (k - 0.75) / 0.25); if (cab) this.majCable(cab); return k < 1; });
      this.sur({ type: "refus", piece: nom, raison: PIECES[nom].raison });
      return;
    }
    p.posee = true; this.selection = null; this.eclairer(p.groupe, 0);
    const g = p.groupe, dep = g.position.clone(), haut = cible.clone().add(V(0, 1.2, 0)), t0 = performance.now();
    this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 800); if (k < 0.5) g.position.lerpVectors(dep, haut, facile(k / 0.5)); else g.position.lerpVectors(haut, cible, Math.pow((k - 0.5) / 0.5, 2)); if (cab) this.majCable(cab); if (k >= 1) this.apresPose(); return k < 1; });
    this.etat[nom] = true; this.sur({ type: "pose", piece: nom });
  }
  // Tout est monté : le boîtier descend sur la machine (sauf si l'élève l'a retiré).
  apresPose() { if (this.montee() && !this.etat.boitier && !this.etat.boitierRetire) this.poserBoitier(true); }
  montee() { return ORDRE.every((n) => this.etat[n]); }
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
    this.etat.allume = oui; this.ecranMat.color.set(oui ? "#ffffff" : "#2a2d36");
    for (const b of [this.bouton, this.boutonBoitier]) b.material.color.set(oui ? C.ok : C.alerte);
    this.ledBoitier.material.color.set(oui ? C.ok : "#3a4a3a");
    for (const m of this.ecranMeshes) m.userData.detail = oui ? "clique-le pour le voir en grand" : "éteint tant que la machine ne tourne pas";
  }
  glisser(g, cible, duree = 400, pendant = null) { const dep = g.position.clone(), t0 = performance.now(); this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / duree); g.position.lerpVectors(dep, cible, facile(k)); if (pendant) pendant(); return k < 1; }); }

  // ─── La caméra : plonger sur l'écran, revenir à l'établi ─────────────────
  // La caméra vole devant l'écran (il remplit la vue) ; la page affiche ensuite le terminal.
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
  exporter() { return { poses: ORDRE.filter((n) => this.etat[n]), boitierRetire: this.etat.boitierRetire, disquette: this.etat.disquette }; }
  restaurer(etat) {
    if (!etat) return;
    for (const n of etat.poses || []) { const p = this.pieces[n]; if (!p || p.posee) continue; p.posee = true; p.rotation = 0; p.angle = 0; p.groupe.rotation.y = 0; p.groupe.position.copy(PIECES[n].cible); this.etat[n] = true; if (this.cables[n]) this.majCable(this.cables[n]); }
    this.etat.boitierRetire = !!etat.boitierRetire;
    if (this.montee() && !this.etat.boitierRetire) this.poserBoitier(false);
    if (etat.disquette && this.disquettes[etat.disquette] && this.etat.lecteur) { this.etat.disquette = etat.disquette; this.disquettes[etat.disquette].groupe.position.copy(this.positionDisquette()); }
  }
  // Tout poser d'un coup (la partie 2 commence sur une machine montée).
  monterTout() { this.restaurer({ poses: ORDRE, boitierRetire: this.etat.boitierRetire, disquette: this.etat.disquette }); }

  rendre() {
    for (let i = this.anims.length - 1; i >= 0; i--) if (!this.anims[i]()) this.anims.splice(i, 1);
    if (this.vol) this.vol(); else this.controls.update();
    if (this.selection && !this.zoome) this.eclairer(this.pieces[this.selection].groupe, 0.3 + 0.15 * Math.sin(performance.now() / 180));
    if (this.dernierPointeur && !this.zoome) { this.survoler(this.toucher(this.dernierPointeur)); }
    this.texture.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
}
