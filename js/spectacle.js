// Le spectacle d'un match, partagé par l'arène de l'atelier (js/ui.js) et le rejeu du
// tournoi (tournoi/js/replay.js) : les cases qui sautent, la caméra, la traînée, le
// ralenti du moment décisif et de la fin, le bandeau de commentaires, la barre de
// territoire, l'écran de fin avec les statistiques et la feuille de match, les sons.
//
// La page fournit les éléments (canvas, zone, barre, bandeau, états) et une fabrique qui
// construit le match (une Arena avec ses deux programmes) ; le spectacle fait le reste.
import { Suivi } from "./match.js";
import { dessinerMemoire, statut, centreCase, pointCase, COLORS } from "./dessin.js";
import { Glisse, secouer, flash, tampon, confettis, Particules, muet, zoomSur, sparkline, battement } from "./juice.js";
import { icone } from "./icones.js";
import { R } from "./reglages.js";

const echap = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export class Spectacle {
  // el : { canvas, zone, terr, terrA, terrB, front, nA, nB, bandeau, etats, cycle }
  // options : { noms(c), avatars(c) -> html, sons, musique, regs(p, arena) -> html, cols,
  //             cameraAuto } — cameraAuto (le rejeu) : la caméra zoome sur les départs au
  //             lancement, puis dézoome, et zoome sur chaque action (plantage, clone, appel
  //             système, prise de tête) avant de revenir à la vue d'ensemble.
  constructor(el, options = {}) {
    this.el = el; this.o = options;
    this.cols = options.cols || 16;
    // La caméra : le zoom (1 = toute la mémoire) et le centre de la vue, en cases ; ils glissent.
    this.cam = { zoom: new Glisse(1, 0.14), cx: new Glisse(8, 0.14), cy: new Glisse(4, 0.14),
                 auto: !!options.cameraAuto, libre: false, jusque: 0, intro: null };
    this.vueCourante = { zoom: 1, cx: 8, cy: 4 };
    this.cameras = new WeakSet();          // les canvas déjà équipés (l'arène et l'écran en ont chacun un)
    if (el.canvas && el.zone) this.installerCamera();
    this.sons = options.sons || null; this.musique = options.musique || null;
    this.fx = { pops: new Map(), maintenant: 0, trainee: true };
    this.particules = new Particules();
    this.barres = { 1: new Glisse(0, 0.2), 2: new Glisse(0, 0.2) };
    this.nombres = { 1: new Glisse(0, 0.25), 2: new Glisse(0, 0.25) };
    this.arena = null; this.fabrique = null;
  }

  nom(c) { return this.o.noms ? this.o.noms(c) : (c === 1 ? "toi" : "le bot"); }

  // Un passage à blanc, sans écran : où bascule le match.
  reperer() {
    const a = this.fabrique(); const s = new Suivi(a);
    while (!a.finished) { a.step(); s.cycle(); }
    return s.bilan();
  }

  // Un nouveau match depuis la fabrique, avancé sans écran jusqu'au cycle `jusquA`.
  attacher(fabrique, jusquA = 0) {
    this.fabrique = fabrique;
    this.decisif = this.o.libre ? -1 : this.reperer().decisif;
    this.arena = fabrique();
    this.suivi = new Suivi(this.arena);
    const g = this.el.canvas;
    g.height = (this.arena.size / this.cols) * (g.width / this.cols);
    this.cadrerTout(true);
    this.cam.jusque = 0; this.cam.intro = this.cam.auto && !this.cam.libre && jusquA === 0 ? "attente" : null;   // l'intro part au lancement
    while (this.arena.cycle < jusquA && !this.arena.finished) { this.arena.step(); this.suivi.cycle(); }
    this.ownerAvant = Uint8Array.from(this.arena.owner);
    this.vuEvents = this.arena.events.length; this.fini = false; this.fx.pops.clear(); this.particules.liste = [];
    this.acc = 0; this.ralenti = null; this.ralentiDecisifFait = jusquA > 0; this.lignes = []; this.derniereTete = this.suivi.tete; this.battementT = 0;
    this.cligne50 = { 1: this.arena.score(1) > this.arena.size / 2, 2: this.arena.score(2) > this.arena.size / 2 };
    if (this.el.bandeau) this.el.bandeau.innerHTML = "";
    if (jusquA) this.commenter(`reprise au cycle ${this.arena.cycle}, cent cycles avant le moment décisif`);
    for (const c of [1, 2]) { this.barres[c].v = this.barres[c].cible = this.arena.score(c); this.nombres[c].v = this.nombres[c].cible = this.arena.score(c); }
    this.dessiner();
    return this.arena;
  }

  commenter(texte) {
    this.lignes.push({ cycle: this.arena.cycle, texte });
    const b = this.el.bandeau; if (!b) return;
    b.insertAdjacentHTML("beforeend", `<div class="ligne"><span class="c">cycle ${this.arena.cycle}</span>${echap(texte)}</div>`);
    while (b.children.length > R.juice.bandeauLignes) b.firstElementChild.remove();
  }
  banniere(texte, classe = "") {
    if (muet.actif && classe !== "fin") return;
    const el = document.createElement("div"); el.className = "banniere " + classe; el.textContent = texte;
    document.body.appendChild(el); setTimeout(() => el.remove(), R.juice.banniereDuree);
  }
  zoomCase(cell, force = 1.6) {
    const rows = this.arena.size / this.cols;
    zoomSur(this.el.zone, ((cell % this.cols) + 0.5) / this.cols, (Math.floor(cell / this.cols) + 0.5) / rows, force);
  }
  pointCanvas(cell) { return pointCase(this.el.canvas, this.arena, cell, this.cols, this.vueCourante); }

  // ─── La caméra ───────────────────────────────────────────────────────────
  // Vise une case : le zoom et le centre glissent vers elle ; `duree` (ms) : la caméra
  // automatique revient ensuite à la vue d'ensemble.
  viser(cell, zoom = 2.2, duree = 0, immediat = false) {
    const c = this.cam;
    zoom = 1 + (zoom - 1) * R.juice.facteur;          // le facteur de juice adoucit le zoom
    c.zoom.vers(zoom); c.cx.vers((cell % this.cols) + 0.5); c.cy.vers(Math.floor(cell / this.cols) + 0.5);
    if (immediat) { c.zoom.v = zoom; c.cx.v = c.cx.cible; c.cy.v = c.cy.cible; }
    if (duree) c.jusque = performance.now() + duree;
  }
  cadrerTout(immediat = false) {
    const c = this.cam, rows = this.arena ? this.arena.size / this.cols : 8;
    c.zoom.vers(1); c.cx.vers(this.cols / 2); c.cy.vers(rows / 2);
    if (immediat) { c.zoom.v = 1; c.cx.v = this.cols / 2; c.cy.v = rows / 2; }
    c.jusque = 0;
  }
  // Une action à montrer : la caméra automatique zoome dessus ; sinon le coup de zoom CSS.
  // Dans les deux cas la machine ralentit le temps de l'effet, pour qu'un humain voie l'action
  // (Kevin, 16/12) ; pas plus d'un ralenti toutes les 2,5 s, sinon un programme qui plante en
  // boucle figerait le match.
  focaliser(cell, zoom = 2.2, duree = 1400) {
    if (this.cam.auto && !this.cam.libre) { this.cam.intro = null; this.viser(cell, zoom, duree); }
    else if (!this.cam.auto) this.zoomCase(cell, Math.min(1.6, zoom * 0.7));
    this.ralentirPour(duree);
  }
  ralentirPour(duree, facteur = null) {
    facteur = facteur ?? R.ralenti.facteurEffet;
    const t = performance.now();
    if (muet.actif || t < (this.ralentiEvtJusque || 0) + R.ralenti.intervalle) return;
    this.ralenti = { jusque: t + duree, facteur };
    this.ralentiEvtJusque = t + duree;
  }
  // Le zoom à la main : autour du centre de la vue (ou d'un point du canvas, en pixels), par un facteur.
  zoomer(facteur, px = null, py = null) {
    const c = this.cam, g = this.el.canvas, rows = this.arena.size / this.cols;
    const z0 = c.zoom.cible, z1 = Math.max(R.camera.zoomMin, Math.min(R.camera.zoomMax, z0 * facteur));
    if (px !== null) {
      // la case sous le pointeur reste sous le pointeur
      const w0 = (g.width / this.cols) * z0, w1 = (g.width / this.cols) * z1;
      const cellX = c.cx.cible + (px - g.width / 2) / w0, cellY = c.cy.cible + (py - g.height / 2) / (w0 * (g.height / rows) / (g.width / this.cols));
      c.cx.vers(cellX - (px - g.width / 2) / w1); c.cy.vers(cellY - (py - g.height / 2) / (w1 * (g.height / rows) / (g.width / this.cols)));
    }
    c.zoom.vers(z1);
    this.manuel();
  }
  deplacer(dxPx, dyPx) {
    const c = this.cam, g = this.el.canvas, rows = this.arena.size / this.cols;
    const w = (g.width / this.cols) * c.zoom.cible, h = (g.height / rows) * c.zoom.cible;
    c.cx.vers(c.cx.cible - dxPx / w); c.cy.vers(c.cy.cible - dyPx / h);
    c.cx.v = c.cx.cible; c.cy.v = c.cy.cible;
    this.manuel();
  }
  manuel() {
    const c = this.cam; c.jusque = 0; c.intro = null;
    if (c.auto && !c.libre) { c.libre = true; this.majBoutonsCamera(); }
    this.animerCamera();
  }
  // Match à l'arrêt : la caméra glisse quand même, quelques images.
  animerCamera() {
    if (this.camAnim) return;
    let n = 0;
    const t = () => { this.dessiner(); if (n++ < 45) this.camAnim = requestAnimationFrame(t); else this.camAnim = null; };
    this.camAnim = requestAnimationFrame(t);
  }
  majBoutonsCamera() {
    const b = this.el.zone && this.el.zone.querySelector(".cam-auto");    // le bouton du panneau courant
    if (b) { b.innerHTML = icone(this.cam.libre ? "cameraLibre" : "camera"); b.title = this.cam.libre ? "Caméra libre : elle reste où tu la mets (cliquer pour l'automatique)" : "Caméra automatique : elle suit l'action (cliquer pour la rendre libre)"; b.setAttribute("aria-label", b.title); }
  }
  // Les boutons et la souris : − et + pour zoomer autour du centre, glisser pour déplacer,
  // double clic pour tout revoir. En rejeu, un bouton rend la caméra automatique ou libre.
  installerCamera() {
    const g = this.el.canvas, zone = this.el.zone;
    if (!g || this.cameras.has(g)) return;
    this.cameras.add(g);
    const barre = document.createElement("div"); barre.className = "cam-boutons";
    barre.innerHTML = `<button type="button" class="cam-moins icone-seule" title="Dézoomer : les couleurs et les cadres" aria-label="Dézoomer">${icone("zoomMoins")}</button><button type="button" class="cam-plus icone-seule" title="Zoomer : les mots et les valeurs" aria-label="Zoomer">${icone("zoomPlus")}</button><button type="button" class="cam-tout icone-seule" title="Toute la mémoire" aria-label="Toute la mémoire">${icone("tout")}</button>` +
      (this.cam.auto ? `<button type="button" class="cam-auto icone-seule" title="Caméra automatique : elle suit l'action (cliquer pour la rendre libre)" aria-label="Caméra automatique">${icone("camera")}</button>` : "");
    g.insertAdjacentElement("afterend", barre);
    barre.querySelector(".cam-plus").addEventListener("click", () => this.zoomer(R.camera.pasBouton));
    barre.querySelector(".cam-moins").addEventListener("click", () => this.zoomer(1 / R.camera.pasBouton));
    barre.querySelector(".cam-tout").addEventListener("click", () => { this.cadrerTout(); this.manuel(); });
    const auto = barre.querySelector(".cam-auto");
    if (auto) auto.addEventListener("click", () => { this.cam.libre = !this.cam.libre; if (!this.cam.libre) this.cadrerTout(); this.majBoutonsCamera(); this.animerCamera(); });
    const pixel = (ev) => { const r = g.getBoundingClientRect(); return [((ev.clientX - r.left) / r.width) * g.width, ((ev.clientY - r.top) / r.height) * g.height]; };
    // Kevin, 16/12 : « simply use a zoom + and zoom − button with pan ». Pas de molette : les
    // boutons zooment autour du centre de la vue, glisser déplace, double clic revient à tout.
    let glisse = null;
    g.addEventListener("pointerdown", (ev) => { glisse = { x: ev.clientX, y: ev.clientY, bouge: false }; g.setPointerCapture(ev.pointerId); });
    g.addEventListener("pointermove", (ev) => {
      if (!glisse) return;
      const r = g.getBoundingClientRect(), dx = ev.clientX - glisse.x, dy = ev.clientY - glisse.y;
      if (!glisse.bouge && Math.hypot(dx, dy) < 4) return;
      glisse.bouge = true; glisse.x = ev.clientX; glisse.y = ev.clientY;
      this.deplacer((dx / r.width) * g.width, (dy / r.height) * g.height); this.dessiner();
    });
    const fin = () => { glisse = null; };
    g.addEventListener("pointerup", fin); g.addEventListener("pointercancel", fin);
    g.addEventListener("dblclick", () => { this.cadrerTout(); this.manuel(); this.dessiner(); });
    g.style.cursor = "grab"; g.style.touchAction = "none";
  }
  // La vue de cette image : la caméra automatique revient à la vue d'ensemble après une action.
  vue() {
    const c = this.cam, t = performance.now();
    if (c.auto && !c.libre) {
      if (c.intro !== null && c.intro !== "attente" && this.arena) {
        // le lancement : le départ de chacun, puis toute la mémoire
        if (c.intro === 0) c.intro = t;
        const age = t - c.intro, s = this.arena.starts || [0, this.arena.size / 2];
        if (age < R.camera.introEtape) this.viser(s[0], R.camera.zoomIntro);
        else if (age < 2 * R.camera.introEtape) this.viser(s[1], R.camera.zoomIntro);
        else { this.cadrerTout(); c.intro = null; }
      } else if (c.jusque && t > c.jusque) this.cadrerTout();
    }
    // la vue d'ensemble de la caméra automatique : les couleurs et les cadres, sans les mots
    const ensemble = c.auto && !c.libre && c.zoom.cible === 1;
    c.zoom.vitesse = c.cx.vitesse = c.cy.vitesse = R.camera.glisse;
    this.vueCourante = { zoom: c.zoom.lire(), cx: c.cx.lire(), cy: c.cy.lire(), detail: ensemble ? false : undefined };
    return this.vueCourante;
  }

  // Après des cycles : les cases écrites, les événements, la tête.
  reagir() {
    const a = this.arena, g = this.el.canvas, zone = this.el.zone, s = this.sons;
    for (let i = 0; i < a.size; i++) {
      if (a.owner[i] !== this.ownerAvant[i]) { this.fx.pops.set(i, performance.now()); if (s) s.peinture(a.owner[i]); this.ownerAvant[i] = a.owner[i]; }
    }
    for (; this.vuEvents < a.events.length; this.vuEvents++) {
      const e = a.events[this.vuEvents];
      const proc = a.procs.find((p) => p.color === e.color);
      const couleur = COLORS[e.color], qui = this.nom(e.color);
      const cell = proc ? proc.pc : 0;
      const c = centreCase(g, a, cell, this.cols, this.vueCourante);
      if (e.kind === "crash") {
        if (!muet.actif) { secouer(zone, 1.4); flash(zone, "flash"); }
        if (s) s.plantage(); if (this.musique && this.suivi.tete === e.color) this.musique.taire(1000);
        tampon("PLANTÉ", c.x, c.y, "#e14b4b"); this.focaliser(cell, R.camera.zoomPlantage, R.camera.dureePlantage);
        this.particules.eclat(...this.pointCanvas(cell), couleur, 26, 7);
        this.commenter(`${qui} plante : ${e.detail}`);
      } else if (e.kind === "respawn") {
        tampon("REDÉMARRE", c.x, c.y, couleur); if (!muet.actif) flash(zone, "flashbleu");
        this.commenter(`${qui} redémarre avec son code d'origine`);
      } else if (e.kind === "fork") {
        const clone = a.team(e.color).at(-1), cc = clone ? clone.pc : cell;
        const p = centreCase(g, a, cc, this.cols, this.vueCourante);
        tampon("CLONE", p.x, p.y, couleur); if (s) s.clone(); if (!muet.actif) secouer(zone, 0.5);
        this.focaliser(cc, R.camera.zoomClone, R.camera.dureeClone); this.particules.eclat(...this.pointCanvas(cc), couleur, 30, 8);
        this.commenter(`${qui} a un clone : les deux exécutent le même code`);
      } else if (e.kind === "fork-refused") {
        tampon("CLONE REFUSÉ", c.x, c.y, "#9aa5c1"); this.commenter(`${qui} demande un clone de trop : refusé`);
      } else if (e.kind === "syscall") {
        if (this.o.libre && ["vsync", "putc", "putn"].includes(e.detail)) continue;   // à chaque image : ni tampon ni zoom
        if (s) s.appel();
        const mots = { random: "ALÉATOIRE", fork: "CLONE…", memset: "REMPLISSAGE", getc: "TOUCHE ?", getn: "NOMBRE ?", vsync: "IMAGE", sprite: "SPRITE" };
        if (!this.o.libre || e.detail !== "putc" && e.detail !== "putn") tampon(mots[e.detail] || e.detail.toUpperCase(), c.x, c.y - 10, "#ffcd75");
        this.focaliser(cell, e.detail === "memset" ? R.camera.zoomMemset : R.camera.zoomSyscall, e.detail === "memset" ? R.camera.dureeMemset : R.camera.dureeSyscall);
        this.commenter(`${qui} appelle ${e.detail} : bloqué pendant l'appel`);
      } else if (e.kind === "faulty") {
        this.commenter(`${qui} n'a jamais atteint STP : fautif, ses cases ne comptent pas`);
      }
    }
    if (this.o.libre) return;
    if (this.suivi.tete !== this.derniereTete && this.suivi.tete !== 0) {
      this.derniereTete = this.suivi.tete;
      this.commenter(`${this.nom(this.suivi.tete)} prend la tête`);
      if (a.cycle > 1) {
        this.banniere("PRISE DE TÊTE"); if (s) s.clone();
        const meneur = a.procs.find((p) => p.color === this.suivi.tete && p.state !== "dead");
        if (meneur && this.cam.auto) this.focaliser(meneur.pc, R.camera.zoomTete, R.camera.dureeTete);
      }
    }
    for (const c of [1, 2]) {
      const passe = a.score(c) > a.size / 2;
      if (passe && !this.cligne50[c]) { const b = this.el.terr; if (b) { b.classList.remove("cligne"); void b.offsetWidth; b.classList.add("cligne"); } this.commenter(`${this.nom(c)} dépasse la moitié de la mémoire`); }
      this.cligne50[c] = passe;
    }
  }

  regs(p) {
    if (this.o.regs) return this.o.regs(p, this.arena);
    return p.regs.map((v, i) => `<span class="reg">r${i}=${v}</span>`).join("") + `<span class="reg">pc=${this.arena.pcOf(p)}</span><span class="reg">sr=${p.flags.z ? "Z" : p.flags.n ? "N" : "–"}</span>`;
  }

  dessiner() {
    const a = this.arena, el = this.el;
    this.fx.maintenant = performance.now(); this.fx.trainee = !muet.actif;
    dessinerMemoire(el.canvas, a, this.cols, this.fx, this.vue());
    if (!muet.actif) this.particules.dessiner(el.canvas.getContext("2d"));
    if (el.cycle) el.cycle.textContent = Number.isFinite(a.opt.cycles) ? `cycle ${a.cycle} / ${a.opt.cycles}${this.ralenti ? " · ralenti" : ""}` : `cycle ${a.cycle}`;
    const s1 = a.score(1), s2 = a.score(2);
    const f1 = a.finished && a.finalScore(1) === 0 && s1 > 0, f2 = a.finished && a.finalScore(2) === 0 && s2 > 0;
    this.barres[1].vers(f1 ? 0 : s1); this.barres[2].vers(f2 ? 0 : s2); this.nombres[1].vers(f1 ? 0 : s1); this.nombres[2].vers(f2 ? 0 : s2);
    const pa = (100 * this.barres[1].lire()) / a.size, pb = (100 * this.barres[2].lire()) / a.size;
    if (el.terrA) { el.terrA.style.width = pa + "%"; el.terrB.style.width = pb + "%"; el.front.style.left = `calc(${pa}% - 1px)`; }
    if (el.nA) { el.nA.textContent = f1 ? `${s1} → 0` : Math.round(this.nombres[1].lire()); el.nB.textContent = f2 ? `${s2} → 0` : Math.round(this.nombres[2].lire()); }
    if (el.etats) el.etats.innerHTML = a.procs.map((p) => {
      const cls = p.state === "crashed" || p.state === "dead" ? "touche" : p.state === "blocked" ? "bloque" : "";
      return `<div class="etat ${cls}" style="border-left-color:${COLORS[p.color]}"><div class="nom">${echap(p.name)}</div><div class="regs">${this.regs(p)}</div><div class="statut ${p.state === "faulty" ? "fautif" : ""}">${statut(p, a)}</div></div>`;
    }).join("");
  }

  // Combien de cycles par image, pour une vitesse en cycles par seconde : le ralenti du
  // moment décisif (÷ 5 pendant 2 s) et des 60 derniers cycles (battement qui accélère).
  cyclesParImage(vitesse) {
    const a = this.arena, reste = a.opt.cycles - a.cycle;
    let facteur = 1;
    if (!muet.actif) {
      if (this.ralenti && performance.now() < this.ralenti.jusque) facteur = this.ralenti.facteur;
      else if (this.ralenti) this.ralenti = null;
      if (!this.ralenti && this.decisif > R.ralenti.decisifSeuil && a.cycle >= this.decisif - R.ralenti.decisifAvant && a.cycle < this.decisif + 5 && !this.ralentiDecisifFait) {
        this.ralentiDecisifFait = true; this.ralenti = { jusque: performance.now() + R.ralenti.decisifDuree, facteur: R.ralenti.decisifFacteur };
        this.banniere("MOMENT DÉCISIF"); this.commenter("moment décisif : le dernier changement de tête du match");
      }
      if (reste <= R.ralenti.finCycles) {
        facteur = Math.min(facteur, R.ralenti.finFacteur); this.ralenti = this.ralenti || { jusque: performance.now() + 9000, facteur: R.ralenti.finFacteur };
        const periode = 200 + reste * 12;
        if (performance.now() - this.battementT > periode) { this.battementT = performance.now(); battement(this.sons, 1 + (60 - reste) / 60); }
      }
    }
    return (vitesse / 60) * facteur;
  }

  // Avance le match d'une image à la vitesse donnée ; renvoie vrai quand le match est fini.
  image(vitesse) {
    if (this.cam.intro === "attente") { this.cam.intro = 0; this.ralentirPour(R.ralenti.dureeIntro, R.ralenti.facteurIntro); }   // le lancement, au ralenti
    this.acc += this.cyclesParImage(vitesse);
    while (this.acc >= 1 && !this.arena.finished) { this.arena.step(); this.suivi.cycle(); this.acc -= 1; }
    if (this.musique) this.musique.progres = this.arena.cycle / this.arena.opt.cycles;
    this.reagir(); this.dessiner();
    return this.arena.finished;
  }
  pas() {
    if (this.arena.finished) return true;
    this.arena.step(); this.suivi.cycle(); this.reagir(); this.dessiner();
    return this.arena.finished;
  }
  // Les glissements continuent quelques images après l'arrêt.
  finirDessin() { let n = 0; const t = () => { this.dessiner(); if (n++ < 60) requestAnimationFrame(t); }; t(); }

  feuille(titre) {
    const a = this.arena;
    const corps = this.lignes.map((l) => `cycle ${String(l.cycle).padStart(4)} · ${l.texte}`);
    const pied = ["", `Résultat : ${a.finalScore(1)} – ${a.finalScore(2)} cases`, `Plantages : ${this.nom(1)} ${a.team(1).reduce((n, p) => n + p.crashes, 0)}, ${this.nom(2)} ${a.team(2).reduce((n, p) => n + p.crashes, 0)}`];
    return [titre, `${a.size} cases · ${a.opt.cycles} cycles`, "", ...corps, ...pied].join("\n");
  }

  // L'écran de fin : le vainqueur, le score, la carte des statistiques, la feuille, les boutons.
  // `boutons` : [{ id, label, primaire, action }] ; `extra` : du HTML sous le score ; renvoie le voile.
  terminer({ titre = "fin du match", boutons = [], extra = "", avatars = null } = {}) {
    if (this.fini) return null;
    this.fini = true;
    const a = this.arena, s = this.sons;
    this.finirDessin();
    this.banniere("FIN", "fin"); if (this.musique) this.musique.final();
    const w = a.winner(), fa = a.finalScore(1), fb = a.finalScore(2);
    this.commenter(`fin du match : ${fa} – ${fb}${w ? `, ${this.nom(w)} gagne` : ", égalité"}`);
    const fautifs = [1, 2].filter((c) => a.team(c).some((p) => p.state === "faulty")).map((c) => this.nom(c));
    const sys = (c) => a.events.filter((e) => e.kind === "syscall" && e.color === c).length;
    const crash = (c) => a.team(c).reduce((n, p) => n + p.crashes, 0);
    const voile = document.createElement("div");
    voile.className = "voile";
    voile.innerHTML = `<div class="fin"><div class="titre-fin">${echap(titre)} · ${a.cycle} cycles</div>` +
      (w ? `<div class="gagnant" style="color:${COLORS[w]};text-shadow:0 0 30px ${COLORS[w]}">${avatars ? avatars(w) : ""}${echap(this.nom(w))}</div><div class="titre-fin">gagne</div>` : `<div class="gagnant" style="color:#ffcd75">Égalité</div>`) +
      `<div class="score-fin"><span style="color:${COLORS[1]}">${fa}</span> – <span style="color:${COLORS[2]}">${fb}</span> cases</div>` +
      (fautifs.length ? `<div class="fautif">fautif, pas de STP : ${fautifs.map(echap).join(", ")}</div>` : "") + extra +
      `<div class="stats">` +
        `<div class="stat"><b>plantages</b><span><span style="color:${COLORS[1]}">${crash(1)}</span> · <span style="color:${COLORS[2]}">${crash(2)}</span></span></div>` +
        `<div class="stat"><b>appels système</b><span><span style="color:${COLORS[1]}">${sys(1)}</span> · <span style="color:${COLORS[2]}">${sys(2)}</span></span></div>` +
        `<div class="stat"><b>moment décisif</b><span>${this.decisif > R.ralenti.decisifSeuil ? `cycle ${this.decisif}` : "aucun changement de tête après le départ"}</span></div>` +
        `<div class="stat"><b>changements de tête</b><span>${this.suivi.bascules.length}</span></div>` +
        `<div class="courbe"><b style="font:500 .74rem var(--mono);color:var(--muted);text-transform:uppercase;letter-spacing:.06em">cases au fil des cycles</b>${sparkline(this.suivi.courbe, [COLORS[1], COLORS[2]], 480, 80, a.size)}</div>` +
        `<div class="feuille">${this.lignes.map((l) => `cycle ${l.cycle} · ${echap(l.texte)}`).join("<br>")}</div>` +
      `</div><div class="boutons">${boutons.map((b) => `<button type="button" ${b.primaire ? 'class="primaire"' : ""} data-b="${b.id}">${echap(b.label)}</button>`).join("")}</div></div>`;
    document.body.appendChild(voile);
    setTimeout(() => { if (w && !muet.actif) confettis([COLORS[w], "#ffcd75", "#f4f4f4"]); if (s) { if (w) s.victoire(); else s.fin(); } }, 350);
    voile.fermer = () => { voile.classList.add("sortie"); setTimeout(() => voile.remove(), 400); };
    for (const b of boutons) voile.querySelector(`[data-b="${b.id}"]`).addEventListener("click", () => b.action(voile));
    return voile;
  }

  // Reprend le match cent cycles avant le moment décisif, au ralenti.
  revoirDecisif() {
    this.attacher(this.fabrique, Math.max(0, this.decisif - 100));
    this.ralenti = { jusque: performance.now() + 6000, facteur: 0.2 };
  }
  telecharger(titre, nomFichier) {
    const blob = new Blob([this.feuille(titre)], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nomFichier; a.click();
  }
}
