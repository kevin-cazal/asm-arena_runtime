// La machine en 3D (three.js) : la carte mère et ses supports, le plateau des pièces, le
// moniteur qui affiche l'écran texte. Kevin, 17/12 : pas de glisser libre, mais des rotations de
// 90° et des détrompeurs : le point du processeur, l'encoche de la barrette, l'ergot de la nappe.
// On clique une pièce du plateau, on la tourne (R ou le bouton), on clique son support : si le
// détrompeur passe, elle se pose ; sinon elle refuse et tremble.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const C = { carte: "#1f6b3a", piste: "#c9a63c", support: "#3a3f55", noir: "#111318", cpu: "#9aa5c1", ram: "#1d2b53", lecteur: "#c2c3c7", nappe: "#6b7590", or: "#ffcd75", alerte: "#e14b4b", ok: "#a7f070" };
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.1, ...o });
const boite = (w, h, d, c, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, o)); m.castShadow = m.receiveShadow = true; return m; };

export class Machine3D {
  // canvas : où dessiner ; texture : le canvas de l'écran texte ; sur(evt) : ce qui se passe
  constructor(canvas, textureCanvas, sur = () => {}) {
    this.sur = sur; this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); this.renderer.setPixelRatio(Math.min(2, devicePixelRatio)); this.renderer.shadowMap.enabled = true;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color("#15171f");
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100); this.camera.position.set(2.6, 5.2, 8.6);
    this.controls = new OrbitControls(this.camera, canvas); this.controls.target.set(0, 0.8, -0.6); this.controls.enableDamping = true; this.controls.maxPolarAngle = 1.45; this.controls.minDistance = 4; this.controls.maxDistance = 16;
    this.scene.add(new THREE.HemisphereLight("#cfd8ff", "#202030", 1.1));
    const soleil = new THREE.DirectionalLight("#ffffff", 1.5); soleil.position.set(5, 9, 4); soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048); this.scene.add(soleil);
    this.raycaster = new THREE.Raycaster(); this.pointeur = new THREE.Vector2();
    this.anims = []; this.cliquables = []; this.selection = null;
    this.etat = { cpu: false, ram: false, lecteur: false, disquette: null, allume: false };
    this.construire(textureCanvas);
    canvas.addEventListener("pointerdown", (e) => { this.depart = [e.clientX, e.clientY]; });
    canvas.addEventListener("pointerup", (e) => { if (this.depart && Math.hypot(e.clientX - this.depart[0], e.clientY - this.depart[1]) < 6) this.clic(e); this.depart = null; });
    this.redimensionner(); new ResizeObserver(() => this.redimensionner()).observe(canvas.parentElement || canvas);
  }
  redimensionner() {
    const el = this.canvas.parentElement || this.canvas; const w = Math.max(200, el.clientWidth), h = Math.max(200, el.clientHeight);
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  construire(textureCanvas) {
    const s = this.scene;
    const carte = boite(6, 0.12, 5, C.carte); s.add(carte);
    for (let i = 0; i < 5; i++) { const p = boite(5.6, 0.01, 0.03, C.piste); p.position.set(0, 0.065, -2 + i); s.add(p); }
    // le support du processeur : un carré creux, un triangle doré dans un coin (le détrompeur)
    const socket = boite(1.5, 0.08, 1.5, C.support); socket.position.set(-1.6, 0.1, -0.9); s.add(socket);
    const tri = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.02, 3), mat(C.or)); tri.rotation.y = Math.PI / 4; tri.position.set(-1.6 - 0.62, 0.15, -0.9 - 0.62); s.add(tri);
    // le port de la barrette : une fente avec un ergot décalé
    const fente = boite(0.22, 0.14, 3.0, C.noir); fente.position.set(1.1, 0.13, 0.1); s.add(fente);
    const ergot = boite(0.26, 0.1, 0.12, C.or); ergot.position.set(1.1, 0.2, 0.1 - 0.6); s.add(ergot);
    // le connecteur de la nappe : une rangée de broches, un creux d'un côté (le détrompeur)
    const conn = boite(1.3, 0.16, 0.3, C.noir); conn.position.set(2.0, 0.14, -2.0); s.add(conn);
    const creux = boite(0.22, 0.17, 0.12, C.or); creux.position.set(2.0 + 0.3, 0.14, -2.0 - 0.1); s.add(creux);
    // la baie du lecteur (à côté de la carte)
    const baie = boite(1.9, 0.6, 1.3, "#2b2f3c"); baie.position.set(2.2, 0.3, -3.2); s.add(baie);
    // le bouton d'allumage
    this.bouton = boite(0.4, 0.3, 0.4, C.alerte); this.bouton.position.set(-2.5, 0.27, 2.1); this.bouton.userData = { role: "bouton" }; s.add(this.bouton); this.cliquables.push(this.bouton);
    // le moniteur : la texture de l'écran texte
    this.texture = new THREE.CanvasTexture(textureCanvas); this.texture.magFilter = THREE.NearestFilter;
    this.ecranMat = new THREE.MeshBasicMaterial({ map: this.texture, color: "#333" });
    const ecran = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.75), this.ecranMat); ecran.position.set(0.2, 2.4, -4.0); s.add(ecran);
    const cadre = boite(4.9, 3.3, 0.25, "#0b0c12"); cadre.position.set(0.2, 2.4, -4.16); s.add(cadre);
    const pied = boite(0.6, 0.9, 0.6, "#0b0c12"); pied.position.set(0.2, 0.45, -4.3); s.add(pied);
    // les supports, pour le clic
    this.supports = { cpu: socket, ram: fente, lecteur: conn, lecteurBaie: baie };
    for (const [role, m] of Object.entries(this.supports)) { m.userData = { role: "support", piece: role === "lecteurBaie" ? "lecteur" : role }; this.cliquables.push(m); }
    // le plateau des pièces, devant la carte
    const plateau = boite(7, 0.08, 1.6, "#20242f"); plateau.position.set(0, -0.3, 3.9); s.add(plateau);
    this.pieces = {};
    this.piece("cpu", this.cpu(), -2.4, 2);                 // le processeur arrive tourné d'un demi-tour
    this.piece("ram", this.barrette(), -0.9, 1);           // la barrette, à plat, dans le mauvais sens
    this.piece("lecteur", this.lecteur(), 0.8, 2);         // le lecteur et sa nappe, retournés
    this.disquettes = {};
  }
  // Les pièces : un groupe avec son détrompeur ; `cle` = le quart de tour qui convient (0).
  cpu() { const g = new THREE.Group(); const c = boite(1.2, 0.14, 1.2, C.cpu); const d = boite(0.9, 0.22, 0.9, "#6b7590"); d.position.y = 0.18; const pt = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 16), mat(C.or)); pt.position.set(-0.48, 0.085, -0.48); g.add(c, d, pt); return g; }
  barrette() { const g = new THREE.Group(); const b = boite(0.12, 1.0, 2.8, C.ram); b.position.y = 0.5; for (let k = 0; k < 6; k++) { const p = boite(0.14, 0.3, 0.3, C.noir); p.position.set(0, 0.55, -1.1 + k * 0.44); g.add(p); } const enc = boite(0.14, 0.12, 0.14, C.or); enc.position.set(0, 0.06, -0.6); g.add(b, enc); return g; }
  lecteur() { const g = new THREE.Group(); const l = boite(1.7, 0.45, 1.1, C.lecteur); l.position.set(0, 0.22, -1.2); const fente = boite(1.0, 0.06, 0.1, C.noir); fente.position.set(0, 0.22, -0.64); const nappe = boite(1.3, 0.04, 1.4, C.nappe); nappe.position.set(0, 0.05, 0.1); const prise = boite(1.3, 0.16, 0.3, C.noir); prise.position.set(0, 0.1, 0.8); const ergot = boite(0.22, 0.17, 0.12, C.or); ergot.position.set(0.3, 0.1, 0.9); g.add(l, fente, nappe, prise, ergot); return g; }
  piece(nom, groupe, x, rotation) {
    groupe.position.set(x, -0.26, 3.9); groupe.rotation.y = rotation * Math.PI / 2;
    groupe.userData = { role: "piece", nom }; groupe.traverse((o) => { o.userData.piece = nom; });
    this.scene.add(groupe); this.pieces[nom] = { groupe, rotation, posee: false, repos: groupe.position.clone() }; this.cliquables.push(groupe);
  }
  disquette(nom, couleur) {
    const g = new THREE.Group(); const d = boite(0.9, 0.04, 0.9, "#1b1d26"); const et = boite(0.6, 0.045, 0.35, couleur); et.position.set(0, 0.005, -0.2); const vol = boite(0.3, 0.045, 0.3, "#9aa5c1"); vol.position.set(0.1, 0.005, 0.2); g.add(d, et, vol);
    g.userData = { role: "disquette", nom }; g.traverse((o) => { o.userData.disquette = nom; });
    const k = Object.keys(this.disquettes).length; g.position.set(2.0 + k * 1.0, -0.26, 3.6 + (k % 2) * 0.35); this.scene.add(g); this.cliquables.push(g);
    this.disquettes[nom] = { groupe: g, repos: g.position.clone(), couleur };
  }
  // Le clic : une pièce (la prendre), un support (la poser), une disquette (l'insérer), le bouton.
  clic(e) {
    const r = this.canvas.getBoundingClientRect();
    this.pointeur.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointeur, this.camera);
    const hit = this.raycaster.intersectObjects(this.cliquables, true)[0];
    if (!hit) return;
    const u = hit.object.userData;
    if (u.piece && !this.pieces[u.piece].posee && !(u.role === "support")) { this.prendre(u.piece); return; }
    if (u.disquette) { this.insererDisquette(u.disquette); return; }
    let o = hit.object; while (o && !(o.userData && o.userData.role)) o = o.parent;
    if (!o) return;
    if (o.userData.role === "support") this.poser(o.userData.piece);
    else if (o.userData.role === "bouton") this.sur({ type: "bouton" });
  }
  prendre(nom) {
    this.selection = nom; const p = this.pieces[nom];
    for (const [n, q] of Object.entries(this.pieces)) if (!q.posee) this.glisser(q.groupe, n === nom ? q.repos.clone().add(new THREE.Vector3(0, 0.6, 0)) : q.repos);
    this.sur({ type: "selection", piece: nom, rotation: p.rotation });
  }
  tourner() {
    const p = this.selection && this.pieces[this.selection]; if (!p || p.posee) return;
    p.rotation = (p.rotation + 1) % 4; const cible = p.rotation * Math.PI / 2;
    const g = p.groupe, depart = g.rotation.y, t0 = performance.now();
    this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 250); g.rotation.y = depart + (cible - depart) * (1 - Math.pow(1 - k, 3)); return k < 1; });
    this.sur({ type: "rotation", piece: this.selection, rotation: p.rotation });
  }
  poser(nom) {
    const p = this.pieces[nom]; if (!p || p.posee) return;
    if (this.selection !== nom) { this.sur({ type: "refus", piece: nom, raison: "prends d'abord la pièce sur le plateau" }); return; }
    const cibles = { cpu: new THREE.Vector3(-1.6, 0.19, -0.9), ram: new THREE.Vector3(1.1, 0.2, 0.1), lecteur: new THREE.Vector3(2.0, 0.17, -2.9) };
    if (p.rotation !== 0) {
      // le détrompeur bloque : la pièce vient au-dessus, cogne, tremble, revient
      const g = p.groupe, dep = g.position.clone(), haut = cibles[nom].clone().add(new THREE.Vector3(0, 0.9, 0)), t0 = performance.now();
      this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 900); const e = k < 0.4 ? k / 0.4 : 1; g.position.lerpVectors(dep, haut, e); if (k > 0.4 && k < 0.75) g.position.x += Math.sin(k * 90) * 0.04; if (k > 0.75) g.position.lerpVectors(haut, dep, (k - 0.75) / 0.25); return k < 1; });
      this.sur({ type: "refus", piece: nom, raison: { cpu: "le point doré du processeur n'est pas dans le coin du triangle", ram: "l'encoche de la barrette n'est pas en face de l'ergot", lecteur: "l'ergot de la nappe n'est pas en face du creux" }[nom] });
      return;
    }
    p.posee = true; this.selection = null;
    const g = p.groupe, dep = g.position.clone(), haut = cibles[nom].clone().add(new THREE.Vector3(0, 1.2, 0)), t0 = performance.now();
    this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / 800); if (k < 0.5) g.position.lerpVectors(dep, haut, k / 0.5); else g.position.lerpVectors(haut, cibles[nom], Math.pow((k - 0.5) / 0.5, 2)); return k < 1; });
    this.etat[nom] = true; this.sur({ type: "pose", piece: nom });
  }
  insererDisquette(nom) {
    if (!this.etat.lecteur) { this.sur({ type: "refus", piece: "disquette", raison: "il n'y a pas de lecteur" }); return; }
    if (this.etat.disquette && this.etat.disquette !== nom) { this.sur({ type: "refus", piece: "disquette", raison: `le lecteur contient déjà « ${this.etat.disquette} » : éjecte-la` }); return; }
    if (this.etat.disquette === nom) { this.ejecter(); return; }
    const d = this.disquettes[nom]; this.etat.disquette = nom;
    this.glisser(d.groupe, new THREE.Vector3(2.0, 0.42, -2.75), 700);
    this.sur({ type: "insertion", disquette: nom });
  }
  ejecter() {
    const nom = this.etat.disquette; if (!nom) return;
    const d = this.disquettes[nom]; this.etat.disquette = null; this.glisser(d.groupe, d.repos, 500); this.sur({ type: "ejection", disquette: nom });
  }
  allumer(oui) { this.etat.allume = oui; this.ecranMat.color.set(oui ? "#ffffff" : "#333333"); this.bouton.material.color.set(oui ? C.ok : C.alerte); }
  glisser(g, cible, duree = 400) { const dep = g.position.clone(), t0 = performance.now(); this.anims.push(() => { const k = Math.min(1, (performance.now() - t0) / duree); g.position.lerpVectors(dep, cible, 1 - Math.pow(1 - k, 3)); return k < 1; }); }
  rendre() { for (let i = this.anims.length - 1; i >= 0; i--) if (!this.anims[i]()) this.anims.splice(i, 1); this.texture.needsUpdate = true; this.controls.update(); this.renderer.render(this.scene, this.camera); }
}
