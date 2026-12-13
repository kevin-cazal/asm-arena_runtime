// Les trois bots de la partie 1. L'élève a la couleur 1 et part de la case 0 ;
// le bot a la couleur 2 et part au milieu de la mémoire. Au départ r1 contient la
// taille du programme en cases, donc la première case libre.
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
    // Kevin, 13/12 : un saboteur qui s'arrête. Il écrase d'abord le code de l'élève
    // (16 cases depuis sa case 60 : la mémoire est circulaire, c'est le départ adverse),
    // puis peint 70 cases depuis sa première case libre, puis STP.
    description: "Écrase le code adverse, puis peint 70 cases, puis s'arrête.",
    source: [
      "SET r3 r1",     // garder la première case libre
      "SET r1 #60",
      "SET r2 #16",
      "sabote:",
      "ST r0 r1",
      "INC r1",
      "DEC r2",
      "JNZ sabote",
      "SET r1 r3",
      "SET r2 #70",
      "peint:",
      "ST r0 r1",
      "INC r1",
      "DEC r2",
      "JNZ peint",
      "STP",
    ].join("\n"),
  },
];

export function bot(id) {
  return BOTS.find((b) => b.id === Number(id)) || BOTS[0];
}
