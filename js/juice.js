// Le « jus » : ce qui fait réagir l'écran à chaque événement. Tween, compteur qui roule,
// secousse, tampon, toast, confettis, sons de synthèse. Sans dépendance.

import { iconifier } from "./icones.js";
import { R } from "./reglages.js";

export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeOutBack = (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);

// Une valeur qui glisse vers sa cible : `.vers(x)` puis `.lire()` à chaque image.
export class Glisse {
  constructor(v = 0, vitesse = 0.18) { this.v = v; this.cible = v; this.vitesse = vitesse; }
  vers(x) { this.cible = x; return this; }
  lire() { this.v += (this.cible - this.v) * this.vitesse; if (Math.abs(this.cible - this.v) < 0.05) this.v = this.cible; return this.v; }
}

// Un nombre qui roule jusqu'à sa cible dans un élément.
const compteurs = new WeakMap();
export function rouler(el, cible, duree = 500) {
  const depart = compteurs.has(el) ? compteurs.get(el) : (Number(el.textContent) || 0);
  if (depart === cible) { el.textContent = String(cible); compteurs.set(el, cible); return; }
  const t0 = performance.now();
  const tick = (t) => {
    const k = Math.min(1, (t - t0) / duree);
    el.textContent = String(Math.round(depart + (cible - depart) * easeOut(k)));
    if (k < 1) requestAnimationFrame(tick); else compteurs.set(el, cible);
  };
  requestAnimationFrame(tick);
}

// Le facteur de juice (Kevin, 16/12 : « réduit légèrement ») : secousses, zooms, particules,
// confettis sont multipliés par lui ; réglable dans le panneau de debug (R.juice.facteur).
export const JUICE = () => R.juice.facteur;

export function secouer(el, force = 1) {
  el.style.setProperty("--force", force * R.juice.facteur * R.juice.secousse);
  el.classList.remove("secousse"); void el.offsetWidth; el.classList.add("secousse");
}
export function flash(el, classe = "flash") {
  el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe);
}

// Un tampon posé sur un point de la page, qui grossit puis s'efface.
export function tampon(texte, x, y, couleur = "#ffcd75", parent = document.body) {
  const el = document.createElement("div");
  el.className = "tampon"; el.textContent = texte; el.style.color = couleur;
  el.style.left = x + "px"; el.style.top = y + "px";
  parent.appendChild(el);
  setTimeout(() => el.remove(), R.juice.tamponDuree);
}

export function toast(texte, type = "info", duree = null) {
  duree = duree ?? R.juice.toastDuree;
  let zone = document.getElementById("toasts");
  if (!zone) { zone = document.createElement("div"); zone.id = "toasts"; document.body.appendChild(zone); }
  const el = document.createElement("div");
  el.className = "toast " + type; el.textContent = texte;
  zone.appendChild(el);
  setTimeout(() => { el.classList.add("sortie"); setTimeout(() => el.remove(), 400); }, duree);
}

// Les lignes d'une liste qui glissent vers leur nouvelle place (FLIP), repérées par data-id.
export function avant(conteneur) {
  const pos = new Map();
  for (const el of conteneur.querySelectorAll("[data-id]")) pos.set(el.dataset.id, el.getBoundingClientRect().top);
  return pos;
}
export function apres(conteneur, pos) {
  for (const el of conteneur.querySelectorAll("[data-id]")) {
    const avantY = pos.get(el.dataset.id);
    if (avantY === undefined) { el.classList.add("arrivee"); continue; }
    const d = avantY - el.getBoundingClientRect().top;
    if (Math.abs(d) < 1) continue;
    el.style.transform = `translateY(${d}px)`; el.style.transition = "none";
    requestAnimationFrame(() => { el.style.transition = "transform .55s cubic-bezier(.2,.9,.2,1)"; el.style.transform = ""; });
    el.classList.add(d > 0 ? "monte" : "descend");
    setTimeout(() => el.classList.remove("monte", "descend"), 900);
  }
}

// Les confettis : des particules sur un canvas posé par-dessus la page.
export function confettis(couleurs = ["#3d8bff", "#ffcd75", "#a7f070", "#f4f4f4"], n = null, duree = 3200) {
  n = n ?? Math.round(R.juice.confettis * R.juice.facteur);
  const c = document.createElement("canvas");
  c.className = "confettis"; c.width = innerWidth; c.height = innerHeight;
  document.body.appendChild(c);
  const ctx = c.getContext("2d");
  const parts = Array.from({ length: n }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 200, y: innerHeight * 0.45,
    vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 16 - 6, r: 4 + Math.random() * 6,
    couleur: couleurs[Math.floor(Math.random() * couleurs.length)], a: Math.random() * Math.PI, va: (Math.random() - 0.5) * 0.3,
  }));
  const t0 = performance.now();
  const tick = (t) => {
    const k = (t - t0) / duree;
    ctx.clearRect(0, 0, c.width, c.height);
    for (const p of parts) {
      p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.a += p.va;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.fillStyle = p.couleur; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore();
    }
    if (k < 1) requestAnimationFrame(tick); else c.remove();
  };
  requestAnimationFrame(tick);
}

// Une explosion de pixels depuis un point du canvas (plantage, clone).
export class Particules {
  constructor() { this.liste = []; }
  eclat(x, y, couleur, n = 18, vitesse = 6) {
    for (let i = 0; i < Math.round(n * R.juice.facteur * R.juice.particules); i++) {
      const a = Math.random() * Math.PI * 2, v = vitesse * (0.4 + Math.random());
      this.liste.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vie: 1, couleur, r: 3 + Math.random() * 4 });
    }
  }
  dessiner(ctx) {
    this.liste = this.liste.filter((p) => p.vie > 0);
    for (const p of this.liste) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.25; p.vx *= 0.96; p.vie -= 0.03;
      ctx.globalAlpha = Math.max(0, p.vie); ctx.fillStyle = p.couleur;
      ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r);
    }
    ctx.globalAlpha = 1;
  }
}

// Les sons : de petits oscillateurs, un bouton pour couper. Rien ne joue avant un clic.
export class Sons {
  constructor() { this.ctx = null; this.coupe = true; this.dernier = {}; try { this.coupe = JSON.parse(localStorage.getItem("tournoi.sons.coupe") ?? "true"); } catch { /* */ } }
  reveiller() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; } } if (this.ctx && this.ctx.state === "suspended") this.ctx.resume(); }
  basculer() { this.coupe = !this.coupe; try { localStorage.setItem("tournoi.sons.coupe", JSON.stringify(this.coupe)); } catch { /* */ } if (!this.coupe) this.reveiller(); return this.coupe; }
  note(freq, duree = 0.08, type = "square", gain = 0.06, quand = 0, glisse = null) {
    if (this.coupe || !this.ctx) return;
    gain *= R.sons.gain;
    const t = this.ctx.currentTime + quand;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glisse) o.frequency.exponentialRampToValueAtTime(glisse, t + duree);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + duree + 0.02);
  }
  limite(cle, ms) { const n = performance.now(); if ((this.dernier[cle] || 0) + ms > n) return false; this.dernier[cle] = n; return true; }
  peinture(couleur) { if (!this.limite("p", 45)) return; const base = couleur === 1 ? 523 : 392; const gamme = [0, 2, 4, 7, 9]; this.note(base * Math.pow(2, gamme[Math.floor(Math.random() * 5)] / 12), 0.05, "triangle", 0.035); }
  plantage() { this.note(220, 0.35, "sawtooth", 0.08, 0, 40); this.note(110, 0.4, "square", 0.05, 0.05, 30); }
  clone() { this.note(523, 0.1, "square", 0.05); this.note(659, 0.1, "square", 0.05, 0.1); this.note(784, 0.18, "square", 0.05, 0.2); }
  appel() { this.note(880, 0.04, "sine", 0.04); }
  victoire() { [523, 659, 784, 1047].forEach((f, i) => this.note(f, 0.22, "square", 0.06, i * 0.13)); this.note(1047, 0.6, "triangle", 0.05, 0.55); }
  fin() { this.note(330, 0.3, "triangle", 0.05); this.note(262, 0.5, "triangle", 0.05, 0.25); }
  depart() { this.note(392, 0.08, "square", 0.05); this.note(784, 0.16, "square", 0.05, 0.1); }
  clic() { this.note(1200, 0.03, "square", 0.03); }
}

// ─── Le mode muet : plus de secousse, de confettis, de zoom, de ralenti, ni de son ───
export const muet = {
  actif: (() => { try { return JSON.parse(localStorage.getItem("tournoi.muet") || "false"); } catch { return false; } })(),
  basculer() { this.actif = !this.actif; try { localStorage.setItem("tournoi.muet", JSON.stringify(this.actif)); } catch { /* */ } document.body.classList.toggle("muet", this.actif); return this.actif; },
  appliquer() { document.body.classList.toggle("muet", this.actif); },
};

// Un bouton « muet » dans la barre du haut, commun aux trois pages.
export function boutonMuet(barre, sons) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "son"; b.id = "muet";
  const texte = () => iconifier(b, muet.actif ? "juiceCoupe" : "juice", muet.actif ? "Effets coupés (muet) : cliquer pour les remettre" : "Effets actifs : cliquer pour les couper (muet)");
  b.addEventListener("click", () => { muet.basculer(); texte(); if (sons && muet.actif) sons.coupe = true; });
  texte(); barre.appendChild(b); muet.appliquer();
  return b;
}

// Le zoom de la caméra sur un point du cadre (en fraction 0..1), puis retour.
export function zoomSur(el, fx, fy, force = null, entree = null, tenue = null, sortie = null) {
  if (muet.actif) return;
  force = 1 + ((force ?? R.juice.zoomCss) - 1) * R.juice.facteur;
  entree = entree ?? R.juice.zoomEntree; tenue = tenue ?? R.juice.zoomTenue; sortie = sortie ?? R.juice.zoomSortie;
  el.style.transformOrigin = `${(fx * 100).toFixed(1)}% ${(fy * 100).toFixed(1)}%`;
  el.style.transition = `transform ${entree}ms cubic-bezier(.2,.9,.2,1)`;
  el.style.transform = `scale(${force})`;
  clearTimeout(el._zoomT);
  el._zoomT = setTimeout(() => { el.style.transition = `transform ${sortie}ms ease-in-out`; el.style.transform = ""; }, entree + tenue);
}

// Une petite courbe SVG : plusieurs séries [[x, y1, y2], …].
export function sparkline(courbe, couleurs, largeur = 320, hauteur = 70, maxY = 128) {
  if (!courbe.length) return "";
  const maxX = courbe[courbe.length - 1][0] || 1;
  const chemins = couleurs.map((c, k) => {
    const pts = courbe.map(([x, ...ys]) => `${((x / maxX) * (largeur - 4) + 2).toFixed(1)},${(hauteur - 2 - (ys[k] / maxY) * (hauteur - 4)).toFixed(1)}`);
    return `<polyline fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" points="${pts.join(" ")}"/>`;
  });
  return `<svg class="sparkline" viewBox="0 0 ${largeur} ${hauteur}" width="${largeur}" height="${hauteur}"><line x1="2" y1="${hauteur / 2}" x2="${largeur - 2}" y2="${hauteur / 2}" stroke="#333c57" stroke-dasharray="3 4"/>${chemins.join("")}</svg>`;
}

// Le compte à rebours 3, 2, 1 avant un match : résout quand il est fini.
export function compteARebours(sons) {
  return new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = "voile compte"; document.body.appendChild(el);
    let n = 3;
    const tick = () => {
      if (n === 0) { el.innerHTML = `<div class="chiffre go">GO</div>`; if (sons) sons.depart(); setTimeout(() => { el.remove(); resolve(); }, 500); return; }
      el.innerHTML = `<div class="chiffre">${n}</div>`; if (sons) sons.note(n === 1 ? 880 : 660, 0.12, "square", 0.06);
      n--; setTimeout(tick, 900);
    };
    tick();
  });
}

// La musique du match : deux oscillateurs, huit mesures en boucle, un tempo qui monte avec
// l'avancement (110 à 160), un silence quand le meneur plante, l'accord final à la fin.
export class Musique {
  constructor(sons) { this.sons = sons; this.timer = null; this.pas = 0; this.prochain = 0; this.progres = 0; this.silence = 0; this.gain = null; }
  get ctx() { return this.sons.ctx; }
  // 8 mesures × 16 doubles-croches ; la basse sur une suite de degrés, la mélodie sur la pentatonique.
  static BASSE = [0, 0, 7, 7, 5, 5, 3, 3];
  static MELODIE = [0, 4, 7, 4, 9, 7, 4, 2, 0, 2, 4, 7, 9, 12, 9, 7];
  demarrer() {
    if (this.timer || !this.ctx || this.sons.coupe || muet.actif) return;
    this.gain = this.ctx.createGain(); this.gain.gain.value = 0.07; this.gain.connect(this.ctx.destination);
    this.prochain = this.ctx.currentTime + 0.05; this.pas = 0;
    this.timer = setInterval(() => this.planifier(), 60);
  }
  arreter() { if (this.timer) clearInterval(this.timer); this.timer = null; if (this.gain) { try { this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1); } catch { /* */ } } }
  tempo() { return R.sons.tempoMin + (R.sons.tempoMax - R.sons.tempoMin) * Math.min(1, Math.max(0, this.progres)); }
  note(freq, t, duree, type, gain) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g); g.connect(this.gain); o.start(t); o.stop(t + duree + 0.02);
  }
  planifier() {
    if (!this.ctx) return;
    const dc = 60 / this.tempo() / 4;        // une double-croche
    while (this.prochain < this.ctx.currentTime + 0.15) {
      const t = this.prochain, i = this.pas % 16, mesure = Math.floor(this.pas / 16) % 8;
      if (this.ctx.currentTime >= this.silence) {
        const base = 110 * Math.pow(2, Musique.BASSE[mesure] / 12);
        if (i % 4 === 0) this.note(base, t, dc * 1.6, "square", 0.5);
        if (i % 4 === 2) this.note(base * 2, t, dc * 0.8, "square", 0.25);
        const deg = Musique.MELODIE[(i + mesure * 3) % 16];
        if (i % 2 === 0) this.note(440 * Math.pow(2, (deg + (mesure >= 4 ? 3 : 0)) / 12), t, dc * 1.2, "triangle", 0.45);
        if (i % 8 === 4) this.note(1760, t, 0.03, "square", 0.12);   // le charley
      }
      this.prochain += dc; this.pas++;
    }
  }
  taire(ms) { if (this.ctx) this.silence = this.ctx.currentTime + ms / 1000; }
  final() {
    if (!this.ctx || !this.gain) return;
    const t = this.ctx.currentTime;
    for (const f of [220, 277, 330, 440]) this.note(f, t, 1.4, "triangle", 0.5);
    setTimeout(() => this.arreter(), 1500);
  }
}

// Le battement de cœur de la fin du match.
export function battement(sons, force = 1) {
  if (!sons || sons.coupe || muet.actif) return;
  sons.note(60, 0.12, "sine", 0.12 * force); sons.note(50, 0.16, "sine", 0.1 * force, 0.14);
}
