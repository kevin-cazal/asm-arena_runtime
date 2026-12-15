// Les trois bots de la partie 1. L'élève a la couleur 1, le bot la couleur 2. Les départs
// sont fixes (case 0 et le milieu) jusqu'au bot 2, tirés au hasard à partir du bot 3.
// Au départ r1 contient la taille du programme en cases, donc la première case libre.
// Le code d'un bot n'est jamais montré à l'élève par le sujet : il le voit dans la grille.

export const BOTS = [
  {
    id: 1,
    name: "Bot 1 — une case",
    description: "Peint une case et s'arrête.",
    source: ["SET @4 r0", "STP"].join("\n"),   // le code occupe les cases 0 à 3
  },
  {
    id: 2,
    name: "Bot 2 — la ligne",
    description: "Peint une ligne de 40 cases, une case tous les quatre cycles, puis s'arrête.",
    source: [
      "SET r2 #40",    // combien de cases ; r1 contient déjà la première case libre
      "boucle:",
      "ST r0 r1",
      "INC r1",
      "DEC r2",
      "JNZ boucle",
      "STP",
    ].join("\n"),
  },
  {
    id: 3,
    name: "Bot 3 — le saboteur",
    // Kevin, 13/12 : un saboteur qui s'arrête. 14/12, départs au hasard : il ne sait plus où
    // est l'élève. Il lit la mémoire en reculant depuis la case qui précède son propre code
    // jusqu'à une case qui ne vaut pas 0 (une case peinte par l'élève ou un mot de son code,
    // qui se lit par un nombre négatif), recule par bonds de 8 tant que ça ne vaut pas 0 (il dépasse le début
    // du code adverse), puis peint de là jusqu'à son propre départ (r1 revient à 0) et STP.
    // Le code de l'élève est écrasé : il plante à l'instruction suivante. 29 cases.
    // Sans adversaire, il cherche jusqu'à la fin du match : fautif.
    description: "Remonte la mémoire jusqu'à tes cases, écrase ton code et repeint toute ta ligne, puis s'arrête.",
    source: [
      "SET r1 #0",     // en reculant depuis son départ : la case juste avant son code
      "cherche:",
      "DEC r1",
      "LD r2 r1",
      "CMP r2 #0",
      "JZ cherche",
      "recule:",       // par bonds de 8, jusqu'à une case libre avant le code adverse
      "SUB r1 #8",
      "LD r2 r1",
      "CMP r2 #0",
      "JNZ recule",
      "peint:",        // de là jusqu'à son départ : r1 remonte vers 0
      "ST r0 r1",
      "INC r1",
      "JNZ peint",
      "STP",
    ].join("\n"),
  },
];

export function bot(id) {
  return BOTS.find((b) => b.id === Number(id)) || BOTS[0];
}
