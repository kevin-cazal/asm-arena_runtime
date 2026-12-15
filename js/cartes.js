// Les cartes de l'arène : une taille, des murs, parfois une zone à tenir. Une étape ou un
// tournoi en choisit une ; la plaine est la carte de la partie 1.
import { TAILLES } from "./vm.js";

const ligne = (debut, n) => Array.from({ length: n }, (_, i) => debut + i);

export const CARTES = {
  plaine: { id: "plaine", nom: "La plaine", description: "Pas de mur. La carte de la partie 1.", murs: () => [], zone: () => null },
  couloirs: {
    id: "couloirs", nom: "Les couloirs",
    description: "Deux murs en travers de la mémoire : un programme qui déroule une ligne s'y plante.",
    // deux lignes de 6 murs, à un quart et à trois quarts de la mémoire, décalées
    murs: (taille) => [...ligne(Math.floor(taille / 4) + 2, 6), ...ligne(Math.floor((3 * taille) / 4) + 8, 6)],
    zone: () => null,
  },
  forteresse: {
    id: "forteresse", nom: "La forteresse",
    description: "Une zone à tenir au milieu : sa première case est le verrou ; celui qui l'écrit est seul à écrire dedans.",
    // deux murs de chaque côté de la zone (15/12 : avant, un mur tombait sur le verrou)
    murs: (taille) => [taille / 2 - 26, taille / 2 - 25, taille / 2 - 8, taille / 2 - 7],
    zone: (taille) => ({ debut: taille / 2 - 24, fin: taille / 2 - 9 }),
  },
};

export function carte(id) { return CARTES[id] || CARTES.plaine; }

// Les options d'une Arena pour une carte et une taille (nommée ou en cases).
export function optionsCarte(idCarte, taille = "moyenne") {
  const size = TAILLES[taille] || Number(taille) || 128;
  const c = carte(idCarte);
  return { memorySize: size, murs: c.murs(size), zone: c.zone(size), carte: c.id };
}
