// Les disquettes fournies : des programmes assemblés en images (imageProgramme). L'OS est une
// disquette symbolique (le moniteur est dans la machine) ; X produit, Y consomme.
import { assemble, imageProgramme } from "../../js/vm.js";
const L = (...l) => l.join("\n");
const SOURCES = {
  "X · texte": L("SET r1 #m", "b:", "LD r0 r1", "CMP r0 #0", "JZ f", "SYS putc", "INC r1", "JMP b", "f:", "STP", "m:", 'TXT "bonjour le monde, dit la disquette x"', "NUM 10", "NUM 0"),
  "X · nombres": L("SET r2 #1", "b:", "SET r0 r2", "SYS putn", "SET r0 #32", "SYS putc", "INC r2", "CMP r2 #11", "JNZ b", "SET r0 #10", "SYS putc", "STP"),
  "Y · majuscules": L("b:", "SYS getc", "CMP r3 #0", "JLT f", "SET r0 r3", "CMP r3 #97", "JLT e", "CMP r3 #123", "JGE e", "SUB r0 #32", "e:", "SYS putc", "JMP b", "f:", "STP"),
  "Y · compte": L("SET r2 #0", "b:", "SYS getc", "CMP r3 #0", "JLT f", "INC r2", "JMP b", "f:", "SET r0 r2", "SYS putn", "SET r0 #32", "SYS putc", "SET r0 #99", "SYS putc", "SET r0 #97", "SYS putc", "SET r0 #114", "SYS putc", "SET r0 #46", "SYS putc", "SET r0 #10", "SYS putc", "STP"),
};
export const DISQUETTES = [
  { nom: "OS", couleur: "#ffcd75", mots: [], systeme: true, description: "le système : le moniteur, chargé par le BIOS" },
  ...Object.entries(SOURCES).map(([nom, source]) => ({ nom, couleur: nom.startsWith("X") ? "#3d8bff" : "#a7f070", mots: imageProgramme(assemble(source)), source, description: nom.startsWith("X") ? "un programme qui écrit" : "un programme qui lit ce qu'on lui envoie" })),
];
