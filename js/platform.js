// Ce que la plateforme d'atelier (ctfd-workshop-platform, docs/RUNTIME_PROTOCOL.md)
// attend de cette page. Ouverte seule, la page n'en fait rien.
//
// Quand l'élève gagne un match contre le bot n, et que la plateforme a confié son
// secret, l'arène affiche un code : arene{<12 hex>} = les 12 premiers hexadécimaux de
// HMAC-SHA256(secret, "asm-arena:<n>"). La plateforme calcule la même valeur
// (tools/sync_subject.py, TOKEN_SCHEMES) et en fait le flag de l'étape.
//
// Événement écouté : `aa:match`, détail { bot, winner, cycles, score: {1, 2} }.
// `window.AsmArena.setMatch({cycles, bot})` : ce que l'étape en cours règle.
// Événement émis : `aa:jeton`, détail { bot, jeton }, que l'adaptateur recopie
// dans la case de l'étape. Le code de l'élève tourne dans la VM (vm.js), pas dans
// le JavaScript de la page : il ne peut ni lire le secret ni émettre ces événements.

const SCHEMA = "asm-arena:";
let secret = null;
const jetons = {};

function hex(buffer) {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function token(bot) {
  if (jetons[bot]) return jetons[bot];
  if (!(globalThis.crypto && crypto.subtle)) throw new Error("crypto.subtle a besoin de HTTPS (ou de localhost)");
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(SCHEMA + bot));
  jetons[bot] = "arene{" + hex(sig).slice(0, 12) + "}";
  return jetons[bot];
}

export function install(setMatch, showToken) {
  window.addEventListener("aa:match", (ev) => {
    const d = ev.detail || {};
    if (d.winner !== 1 || !secret) return;
    token(d.bot).then((jeton) => {
      showToken(d.bot, jeton);
      window.dispatchEvent(new CustomEvent("aa:jeton", { detail: { bot: d.bot, jeton } }));
    }).catch((err) => showToken(d.bot, null, err.message));
  });
  window.AsmArena = {
    /** Appelé par l'adaptateur de la plateforme avec le secret de l'instance. */
    setSecret(s) { secret = s ? String(s) : null; for (const k in jetons) delete jetons[k]; },
    /** Appelé par l'adaptateur à chaque étape : la durée du match et le bot de l'étape. */
    setMatch,
    /** Pour les tests : le code qu'une victoire afficherait. */
    token,
  };
}
