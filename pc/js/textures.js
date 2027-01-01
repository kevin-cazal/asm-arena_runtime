// Les textures de la machine, dessinées sur des canvas (pas de fichiers image) : le bois du
// bureau, le circuit imprimé, la tôle du boîtier, l'étiquette d'une disquette, le fond de la pièce.
// Style simplifié (Kevin, 26/12 : « des textures, mais garder le style simplifié »).
import * as THREE from "three";

const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const texture = (c, repeat = null) => {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
};
// Un générateur déterministe : la même machine à chaque chargement.
const alea = (graine) => () => { graine = (graine * 1664525 + 1013904223) >>> 0; return graine / 4294967296; };

// Le bureau : des planches de bois clair, le fil du bois en lignes fines.
export function bois() {
  const c = canvas(1024, 1024), g = c.getContext("2d"), r = alea(7);
  g.fillStyle = "#a9794a"; g.fillRect(0, 0, 1024, 1024);
  for (let p = 0; p < 6; p++) {
    const y0 = p * 171, teinte = 160 + Math.floor(r() * 30);
    g.fillStyle = `rgb(${teinte}, ${Math.floor(teinte * 0.68)}, ${Math.floor(teinte * 0.42)})`; g.fillRect(0, y0, 1024, 171);
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = `rgba(80, 45, 20, ${0.08 + r() * 0.12})`; g.lineWidth = 1 + r() * 2;
      g.beginPath(); let y = y0 + r() * 171; g.moveTo(0, y);
      for (let x = 0; x <= 1024; x += 64) { y += (r() - 0.5) * 6; g.lineTo(x, Math.min(y0 + 170, Math.max(y0 + 1, y))); }
      g.stroke();
    }
    g.fillStyle = "rgba(40, 20, 8, .45)"; g.fillRect(0, y0 + 168, 1024, 3);
  }
  return texture(c, [2, 2]);
}

// Le circuit imprimé : vert, des pistes claires, des pastilles dorées, des petits composants.
export function circuit() {
  const c = canvas(1024, 853), g = c.getContext("2d"), r = alea(42);
  g.fillStyle = "#1f6b3a"; g.fillRect(0, 0, 1024, 853);
  g.lineWidth = 3; g.lineCap = "round";
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(190, 215, 150, ${0.18 + r() * 0.2})`;
    let x = r() * 1024, y = r() * 853; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 3; k++) { if (r() < 0.5) x += (r() - 0.5) * 300; else y += (r() - 0.5) * 300; g.lineTo(x, y); }
    g.stroke();
    g.fillStyle = "#d8b85a"; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = r() < 0.5 ? "#111318" : "#c9a63c"; const w = 10 + r() * 30, h = 6 + r() * 14;
    g.fillRect(r() * 1000, r() * 830, w, h);
  }
  g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 2;
  for (let i = 0; i < 18; i++) g.strokeRect(r() * 980, r() * 810, 24 + r() * 60, 14 + r() * 40);
  return texture(c);
}

// La tôle du boîtier : beige, brossée à l'horizontale.
export function tole() {
  const c = canvas(512, 512), g = c.getContext("2d"), r = alea(3);
  g.fillStyle = "#d8d3c4"; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) { g.fillStyle = `rgba(0,0,0,${r() * 0.06})`; g.fillRect(0, y, 512, 1); }
  return texture(c, [2, 1]);
}

// L'étiquette d'une disquette : une bande de couleur et le nom, lisible de dessus.
export function etiquette(nom, couleur) {
  const c = canvas(256, 160), g = c.getContext("2d");
  g.fillStyle = "#f4f1e8"; g.fillRect(0, 0, 256, 160);
  g.fillStyle = couleur; g.fillRect(0, 0, 256, 44);
  g.fillStyle = "#15171f"; g.font = "bold 44px sans-serif"; g.textBaseline = "middle"; g.textAlign = "center";
  const [titre, sous] = nom.split(" · ");
  g.fillText(titre, 128, sous ? 82 : 100); if (sous) { g.font = "30px sans-serif"; g.fillText(sous, 128, 128); }
  for (let y = 10; y < 44; y += 8) { g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(12, y, 232, 2); }
  return texture(c);
}

// Le fond de la pièce : un dégradé, sombre en haut, chaud vers le bureau.
export function fond() {
  const c = canvas(16, 512), g = c.getContext("2d");
  const d = g.createLinearGradient(0, 0, 0, 512);
  d.addColorStop(0, "#0e1120"); d.addColorStop(0.55, "#242a44"); d.addColorStop(1, "#4a3b33");
  g.fillStyle = d; g.fillRect(0, 0, 16, 512);
  return texture(c);
}

// La face d'une touche de clavier : gris clair, un reflet.
export function touche() {
  const c = canvas(64, 64), g = c.getContext("2d");
  g.fillStyle = "#cfd1d6"; g.fillRect(0, 0, 64, 64);
  g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(8, 6, 48, 20);
  return texture(c);
}

// La plaque d'une pièce : son palier en gros (« 1500 », « 8 Ki », « 256 »), lisible de dessus.
export function plaque(texte, accent = "#9aa5c1", sous = "") {
  const c = canvas(256, 128), g = c.getContext("2d");
  g.fillStyle = "#f4f1e8"; g.fillRect(0, 0, 256, 128);
  g.fillStyle = accent; g.fillRect(0, 0, 256, 18); g.fillRect(0, 110, 256, 18);
  g.fillStyle = "#15171f"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `bold ${texte.length > 5 ? 44 : 60}px sans-serif`; g.fillText(texte, 128, sous ? 54 : 64);
  if (sous) { g.font = "24px sans-serif"; g.fillText(sous, 128, 92); }
  return texture(c);
}

// Une matière PBR d'ambientCG (CC0, pc/textures/<Id>/Color, NormalGL, Roughness en JPG 512 px) :
// chargée en arrière-plan, répétée `repeat` fois ; les options passent au matériau.
// `relief: false` : pas de carte de relief (le tapis : 2 Mo pour rien à cette distance, Kevin, 1/1, p01).
// Les images font 512 px : assez pour la distance de la caméra, 7 × plus légères que le 1K d'origine.
export function pbr(id, repeat = [1, 1], { relief = true, ...options } = {}) {
  const charge = new THREE.TextureLoader();
  const carte = (nom, srgb) => { const t = charge.load(`${new URL("../textures/", import.meta.url).href}${id}/${nom}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return new THREE.MeshStandardMaterial({ map: carte("Color", true), ...(relief ? { normalMap: carte("NormalGL") } : {}), roughnessMap: carte("Roughness"), roughness: 1, metalness: 0, ...options });
}
