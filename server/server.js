// Le serveur du tournoi : une page sans éditeur ni réglage. Un tournoi est créé par
// l'organisateur, les participants le rejoignent avec son code, chargent leur programme,
// et toutes les rencontres se jouent ici, avec le même moteur que l'arène (js/vm.js).
//
//   TOURNOI_ADMIN_PASS=… DATA_DIR=./data node server/server.js      # http://localhost:8080/tournoi/
//
// Variables : PORT (8080), BASE (/tournoi), DATA_DIR (./server/data), TOURNOI_ADMIN_PASS.
// Un tournoi = un fichier JSON dans DATA_DIR/tournois/. Les graines sont tirées ici
// (crypto), enregistrées avec chaque match, jamais envoyées aux joueurs.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { assemble, AssembleError, tailleCode, tailleMax } from "../js/vm.js";
import { jouer, rencontre, classement, premierTour, empreinte } from "../js/match.js";
import { CARTES, optionsCarte } from "../js/cartes.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT || 8080);
const BASE = (process.env.BASE || "/tournoi").replace(/\/$/, "");
const DATA = process.env.DATA_DIR || path.join(ROOT, "server", "data");
const ADMIN_PASS = process.env.TOURNOI_ADMIN_PASS || "";
const TAILLES = { petite: 64, moyenne: 128, grande: 256 };
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml" };

fs.mkdirSync(path.join(DATA, "tournois"), { recursive: true });

// ─── Les tournois sur disque ───────────────────────────────────────────────
const fichier = (code) => path.join(DATA, "tournois", code + ".json");
function charger(code) {
  if (!/^[A-Z0-9-]{4,12}$/.test(code)) return null;
  try { return JSON.parse(fs.readFileSync(fichier(code), "utf8")); } catch { return null; }
}
function sauver(t) {
  const tmp = fichier(t.code) + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(t));
  fs.renameSync(tmp, fichier(t.code));
}
function listerTournois() {
  return fs.readdirSync(path.join(DATA, "tournois")).filter((f) => f.endsWith(".json"))
    .map((f) => charger(f.slice(0, -5))).filter(Boolean)
    .map((t) => ({ code: t.code, name: t.name, phase: t.phase, joueurs: t.joueurs.length, cree: t.cree }));
}
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";   // sans I ni O
function nouveauCode() {
  let code;
  do {
    const lettres = Array.from({ length: 4 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
    code = `${lettres}-${String(crypto.randomInt(10000)).padStart(4, "0")}`;
  } while (fs.existsSync(fichier(code)));
  return code;
}
const jeton = () => crypto.randomBytes(18).toString("base64url");
const graine = () => crypto.randomInt(2 ** 31);

// ─── Les matchs ────────────────────────────────────────────────────────────
function jouerMatch(t, x, y) {
  const jx = t.joueurs.find((j) => j.id === x), jy = t.joueurs.find((j) => j.id === y);
  const m = { id: crypto.randomBytes(6).toString("hex"), x, y, seed: graine(), size: t.size, cycles: t.cycles,
              sourceX: jx.source, sourceY: jy.source, nameX: jx.name, nameY: jy.name,
              avatarX: empreinte(jx.source), avatarY: empreinte(jy.source), joue: new Date().toISOString() };
  const oc = optionsCarte(t.carte || "plaine", t.size);
  m.murs = oc.murs; m.zone = oc.zone; m.carte = oc.carte; m.departs = t.departs || "fixe";
  m.result = jouer({ a: { name: jx.name, source: jx.source }, b: { name: jy.name, source: jy.source }, size: t.size, cycles: t.cycles, seed: m.seed, murs: oc.murs, zone: oc.zone, departs: m.departs });
  m.starts = m.result.starts;
  t.matchs[m.id] = m;
  return m;
}
function jouerRencontre(t, x, y) {
  const aller = jouerMatch(t, x, y), retour = jouerMatch(t, y, x);
  return { x, y, matchs: [aller.id, retour.id], bilan: rencontre([aller, retour], x, y) };
}
// Toutes les rencontres d'un joueur, rejouées (après un chargement) : les anciennes
// sont retirées, les matchs gardés pour le rejeu.
function rejouerPoule(t, id) {
  t.rencontres = t.rencontres.filter((r) => r.x !== id && r.y !== id);
  for (const j of t.joueurs) {
    if (j.id === id || !j.source) continue;
    t.rencontres.push(jouerRencontre(t, id, j.id));
  }
}
function construireFinale(t) {
  const classe = classement(t.joueurs, t.rencontres);
  const rang = Object.fromEntries(classe.map((p, i) => [p.id, i]));
  let paires = premierTour(classe);
  const tours = [];
  while (paires.length) {
    const tour = paires.map(([x, y]) => {
      const r = jouerRencontre(t, x, y);
      // égalité parfaite : la meilleure tête de série passe
      r.gagnant = r.bilan.gagnant || (rang[x] < rang[y] ? x : y);
      return r;
    });
    tours.push(tour);
    if (tour.length === 1) break;
    const gagnants = tour.map((r) => r.gagnant);
    paires = [];
    for (let i = 0; i < gagnants.length; i += 2) paires.push([gagnants[i], gagnants[i + 1]]);
  }
  t.tableau = { tours, revele: tours.length ? 1 : 0 };
  t.phase = tours.length ? "finale" : "fini";
}

// ─── Ce que les joueurs voient ─────────────────────────────────────────────
function etatPublic(t, organisateur = false) {
  const tours = (t.tableau ? t.tableau.tours : []).slice(0, t.tableau ? t.tableau.revele : 0);
  // pour l'organisateur : les matchs des tours encore cachés, à jouer devant la salle
  const caches = organisateur && t.tableau ? t.tableau.tours.slice(t.tableau.revele).map((tour) => tour.flatMap((r) => r.matchs)) : undefined;
  return {
    code: t.code, name: t.name, size: t.size, cycles: t.cycles, carte: t.carte || "plaine", departs: t.departs || "fixe", phase: t.phase, cree: t.cree,
    joueurs: t.joueurs.map((j) => ({ id: j.id, name: j.name, programme: !!j.source, charge: j.charge || null, avatar: j.source ? empreinte(j.source) : null })),
    classement: classement(t.joueurs, t.rencontres),
    rencontres: t.rencontres,
    tableau: { tours, total: t.tableau ? t.tableau.tours.length : 0, revele: t.tableau ? t.tableau.revele : 0, caches },
  };
}
function peutRejouer(t, m, token) {
  if (t.phase === "fini") return true;
  if (token && token === t.adminToken) return true;
  const j = t.joueurs.find((p) => p.token === token);
  if (!j) return false;
  // pendant la poule : ses propres matchs ; pendant la finale : les tours révélés
  if (j.id !== m.x && j.id !== m.y) return false;
  if (t.phase === "finale") {
    const dansRevele = t.tableau.tours.slice(0, t.tableau.revele).some((tour) => tour.some((r) => r.matchs.includes(m.id)));
    const dansPoule = !t.tableau.tours.some((tour) => tour.some((r) => r.matchs.includes(m.id)));
    return dansRevele || dansPoule;
  }
  return true;
}

// ─── HTTP ──────────────────────────────────────────────────────────────────
function json(res, code, body) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}
function lireCorps(req) {
  return new Promise((resolve, reject) => {
    let s = "";
    req.on("data", (c) => { s += c; if (s.length > 200000) { reject(new Error("trop gros")); req.destroy(); } });
    req.on("end", () => { try { resolve(s ? JSON.parse(s) : {}); } catch (e) { reject(e); } });
  });
}
function statique(res, rel) {
  const p = path.normalize(path.join(ROOT, rel));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end("404"); return; }
  res.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "application/octet-stream", "Cache-Control": "no-cache" });
  fs.createReadStream(p).pipe(res);
}

async function api(req, res, url) {
  const parts = url.pathname.slice(BASE.length + 5).split("/").filter(Boolean);   // après "/api/"
  const token = req.headers["x-token"] || "";
  const corps = req.method === "GET" ? {} : await lireCorps(req);

  if (parts[0] === "tournois" && parts.length === 1) {
    if (req.method === "POST") {
      if (!ADMIN_PASS || corps.adminPass !== ADMIN_PASS) return json(res, 403, { message: "Mot de passe organisateur refusé." });
      const size = TAILLES[corps.taille] || Number(corps.size) || 128;
      if (![64, 128, 256].includes(size)) return json(res, 400, { message: "Taille : 64, 128 ou 256 cases." });
      const cycles = Math.min(100000, Math.max(100, Number(corps.cycles) || 2000));
      const name = String(corps.name || "").trim().slice(0, 60) || "Tournoi";
      const carte = CARTES[corps.carte] ? corps.carte : "plaine";
      const departs = corps.departs === "fixe" ? "fixe" : "hasard";
      const t = { code: nouveauCode(), name, size, cycles, carte, departs, phase: "poule", cree: new Date().toISOString(), adminToken: jeton(), joueurs: [], rencontres: [], matchs: {}, tableau: null };
      sauver(t);
      return json(res, 201, { code: t.code, adminToken: t.adminToken, name, size, cycles, carte, departs });
    }
    if (req.method === "GET") {
      if (!ADMIN_PASS || url.searchParams.get("adminPass") !== ADMIN_PASS) return json(res, 403, { message: "Mot de passe organisateur refusé." });
      return json(res, 200, listerTournois());
    }
  }

  if (parts[0] === "tournois" && parts[1]) {
    const t = charger(parts[1].toUpperCase());
    if (!t) return json(res, 404, { message: "Ce code ne correspond à aucun tournoi." });
    const estAdmin = token === t.adminToken || (corps.adminToken && corps.adminToken === t.adminToken);

    if (parts.length === 2 && req.method === "GET") return json(res, 200, etatPublic(t, estAdmin));

    // Supprimer le tournoi (l'organisateur).
    if (parts.length === 2 && req.method === "DELETE") {
      if (!estAdmin) return json(res, 403, { message: "Réservé à l'organisateur." });
      fs.unlinkSync(fichier(t.code));
      return json(res, 200, { ok: true });
    }
    // Retirer un joueur (l'organisateur) : ses rencontres partent avec lui, ses matchs restent rejouables.
    if (parts[2] === "joueurs" && parts[3] && parts.length === 4 && req.method === "DELETE") {
      if (!estAdmin) return json(res, 403, { message: "Réservé à l'organisateur." });
      if (t.phase !== "poule") return json(res, 409, { message: "La finale a commencé : on ne retire plus personne." });
      const avant = t.joueurs.length;
      t.joueurs = t.joueurs.filter((j) => j.id !== parts[3]);
      t.rencontres = t.rencontres.filter((r) => r.x !== parts[3] && r.y !== parts[3]);
      sauver(t);
      return json(res, 200, { ok: true, retire: avant !== t.joueurs.length });
    }

    if (parts[2] === "joueurs" && parts.length === 3 && req.method === "POST") {
      if (t.phase !== "poule") return json(res, 409, { message: "Les inscriptions sont closes : la finale a commencé." });
      const name = String(corps.name || "").trim().slice(0, 30);
      if (name.length < 2) return json(res, 400, { message: "Un nom d'au moins deux caractères." });
      if (t.joueurs.some((j) => j.name.toLowerCase() === name.toLowerCase())) return json(res, 409, { message: "Ce nom est déjà pris dans ce tournoi." });
      if (t.joueurs.length >= 64) return json(res, 409, { message: "Le tournoi est complet (64 joueurs)." });
      const j = { id: crypto.randomBytes(4).toString("hex"), name, token: jeton(), source: null, charge: null };
      t.joueurs.push(j); sauver(t);
      return json(res, 201, { playerId: j.id, token: j.token, name });
    }

    if (parts[2] === "joueurs" && parts[4] === "programme" && req.method === "PUT") {
      const j = t.joueurs.find((p) => p.id === parts[3]);
      if (!j || j.token !== (corps.token || token)) return json(res, 403, { message: "Ce n'est pas ton programme." });
      if (t.phase !== "poule") return json(res, 409, { message: "Les programmes sont figés : la finale a commencé." });
      const source = String(corps.source || "");
      let programme;
      try { programme = assemble(source); } catch (e) {
        if (e instanceof AssembleError) return json(res, 400, { message: `Ligne ${e.line} : ${e.message}` });
        throw e;
      }
      if (programme.length === 0) return json(res, 400, { message: "Le programme est vide." });
      if (tailleCode(programme) > tailleMax(t.size)) return json(res, 400, { message: `Le programme occupe ${tailleCode(programme)} cases ; ${tailleMax(t.size)} au plus (un quart d'une mémoire de ${t.size} cases).` });
      j.source = source; j.charge = new Date().toISOString();
      rejouerPoule(t, j.id); sauver(t);
      return json(res, 200, { ok: true, instructions: programme.length, cases: tailleCode(programme), classement: classement(t.joueurs, t.rencontres) });
    }

    // Les cases finales de chaque match d'un joueur (pour sa carte de chaleur) : à lui seul.
    if (parts[2] === "joueurs" && parts[4] === "cases" && req.method === "GET") {
      const j = t.joueurs.find((p) => p.id === parts[3]);
      if (!j || j.token !== token) return json(res, 403, { message: "Réservé au joueur." });
      const liste = [];
      for (const r of t.rencontres) {
        if (r.x !== j.id && r.y !== j.id) continue;
        for (const mid of r.matchs) {
          const m = t.matchs[mid];
          if (m && m.result && m.result.owners) liste.push({ id: mid, rencontre: r.matchs[0], moi: m.x === j.id ? 1 : 2, size: m.size, owners: m.result.owners, starts: m.starts || [0, m.size / 2] });
        }
      }
      return json(res, 200, liste);
    }

    if (parts[2] === "finale" && req.method === "POST") {
      if (!estAdmin) return json(res, 403, { message: "Réservé à l'organisateur." });
      if (t.phase !== "poule") return json(res, 409, { message: "La finale a déjà commencé." });
      construireFinale(t); sauver(t);
      return json(res, 200, etatPublic(t, true));
    }

    if (parts[2] === "reveler" && req.method === "POST") {
      if (!estAdmin) return json(res, 403, { message: "Réservé à l'organisateur." });
      if (t.phase !== "finale") return json(res, 409, { message: "Pas de tour à révéler." });
      t.tableau.revele = Math.min(t.tableau.tours.length, t.tableau.revele + 1);
      if (t.tableau.revele >= t.tableau.tours.length) t.phase = "fini";
      sauver(t);
      return json(res, 200, etatPublic(t, true));
    }
  }

  if (parts[0] === "matchs" && parts[1] && parts[2] && req.method === "GET") {
    const t = charger(parts[1].toUpperCase());
    const m = t && t.matchs[parts[2]];
    if (!m) return json(res, 404, { message: "Match inconnu." });
    if (!peutRejouer(t, m, token)) return json(res, 403, { message: "Ce match se rejoue à la fin du tournoi." });
    const { owners, ...result } = m.result;
    return json(res, 200, { id: m.id, size: m.size, cycles: m.cycles, seed: m.seed, joue: m.joue, murs: m.murs || [], zone: m.zone || null, carte: m.carte || "plaine", departs: m.departs || "fixe", starts: m.starts || [0, m.size / 2],
                            a: { name: m.nameX, source: m.sourceX, avatar: m.avatarX || empreinte(m.sourceX) },
                            b: { name: m.nameY, source: m.sourceY, avatar: m.avatarY || empreinte(m.sourceY) }, result });
  }
  return json(res, 404, { message: "Pas de route." });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (!url.pathname.startsWith(BASE + "/") && url.pathname !== BASE) { res.writeHead(404); res.end("404"); return; }
  try {
    if (url.pathname.startsWith(BASE + "/api/")) return await api(req, res, url);
    const rel = url.pathname.slice(BASE.length + 1);
    if (rel === "" ) return statique(res, "tournoi/index.html");
    if (rel === "admin") return statique(res, "tournoi/admin.html");
    if (rel === "rejeu") return statique(res, "tournoi/replay.html");
    return statique(res, rel);
  } catch (e) {
    console.error(e);
    json(res, 500, { message: "Erreur du serveur." });
  }
});
server.listen(PORT, () => console.log(`tournoi: http://localhost:${PORT}${BASE}/  (données : ${DATA})`));
