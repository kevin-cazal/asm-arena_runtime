// Les modèles 3D libres de la piste « Monter le PC » (Kevin, 31/12, page « PC Immersion ») :
// chargés une fois (GLTFLoader), normalisés (centrés, posés sur y = 0, mis à l'échelle à la
// taille demandée), clonés à la demande. Les crédits : pc/modeles/CREDITS.md et le panneau de la page.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const CREDITS = [
  ["moniteur", "CRT Monitor", "Jarlan Perez", "CC-BY 3.0", "https://poly.pizza/m/cKfcEEZJ0E"],
  ["clavier", "Keyboard", "Poly by Google", "CC-BY 3.0", "https://poly.pizza/m/9-kbAZtFjE6"],
  ["boite-disquettes", "Box of 3.5\" Floppy Disks", "Bruno Oliveira", "CC-BY 3.0", "https://poly.pizza/m/8nMC2GZProF"],
  ["lecteur", "Drive", "Poly by Google", "CC-BY 3.0", "https://poly.pizza/m/1bjSnR2uT-q"],
  ["cpu", "CPU", "iPoly3D", "CC0", "https://poly.pizza"],
  ["ram", "RAM", "iPoly3D", "CC0", "https://poly.pizza"],
  ["bureau", "Desk", "CreativeTrio", "CC0", "https://poly.pizza"],
  ["chaise", "Office Chair", "Quaternius", "CC0", "https://poly.pizza"],
  ["lampe", "Desk Lamp", "involuntary tsetse", "CC-BY 3.0", "https://poly.pizza"],
  ["etagere", "Bookcase with Books", "Quaternius", "CC0", "https://poly.pizza"],
  ["fenetre", "Window Large", "Quaternius", "CC0", "https://poly.pizza"],
  ["tableau", "Wall Corkboard", "CreativeTrio", "CC0", "https://poly.pizza"],
  ["plante", "Houseplant", "Quaternius", "CC0", "https://poly.pizza"],
  ["tasse", "Cup Tea", "Kenney", "CC0", "https://poly.pizza"],
  ["carton", "Cardboard Box Open", "Kenney", "CC0", "https://poly.pizza"],
  ["tournevis", "Screwdriver", "CreativeTrio", "CC0", "https://poly.pizza"],
  ["prise-vga", "Prise et port VGA, prise et port PS/2, prise et connecteur ATX", "modélisés dans Blender pour l'atelier", "CC0", ""],
];

const loader = new GLTFLoader();
const cache = {};
const DOSSIER = new URL("../modeles/", import.meta.url).href;

// Charge (une fois) et rend une scène normalisée : centre en x et z, base en y = 0,
// `taille` = la plus grande dimension, `rotation` (quarts de tour autour de y) appliquée avant.
export async function modele(nom, { taille = 1, rotation = 0, ombre = true, centreY = false } = {}) {
  if (!cache[nom]) cache[nom] = loader.loadAsync(`${DOSSIER}${nom}.glb`).then((g) => g.scene);
  const original = await cache[nom];
  const s = original.clone(true);
  const porteur = new THREE.Group(); porteur.add(s);
  s.rotation.y = rotation * Math.PI / 2; s.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(s), dim = b.getSize(new THREE.Vector3()), centre = b.getCenter(new THREE.Vector3());
  const k = taille / Math.max(dim.x, dim.y, dim.z);
  s.scale.setScalar(k); s.position.set(-centre.x * k, (centreY ? -centre.y : -b.min.y) * k, -centre.z * k);
  s.traverse((o) => { if (o.isMesh) { o.castShadow = ombre; o.receiveShadow = ombre; if (o.material && o.material.map) o.material.map.colorSpace = THREE.SRGBColorSpace; } });
  porteur.userData.dimensions = dim.multiplyScalar(k);
  return porteur;
}
// Les mailles d'un modèle chargé, par nom de matériau (pour trouver la dalle du moniteur).
export function mailles(porteur, filtre) { const out = []; porteur.traverse((o) => { if (o.isMesh && filtre(o)) out.push(o); }); return out; }
