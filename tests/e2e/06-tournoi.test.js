import assert from "node:assert/strict";
import { L } from "./commun.js";

const api = async (base, m, p, body, token) => {
  const r = await fetch(`${base}/api/${p}`, { method: m, headers: { "Content-Type": "application/json", ...(token ? { "X-Token": token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json(); if (!r.ok) throw new Error(`${p} → ${r.status} ${j.message}`); return j;
};
const PROGS = [
  ["Ligne 40", L("SET r2 #40", "b:", "ST r0 r1", "INC r1", "DEC r2", "JNZ b", "STP")],
  ["Attente", L("SET r3 #90", "w:", "DEC r3", "JNZ w", "SET r2 #80", "b:", "ST r0 r1", "INC r1", "DEC r2", "JNZ b", "STP")],
  ["Cloneur", L("SET r2 #30", "SYS fork", "CMP r3 #0", "JZ clone", "b:", "ST r0 r1", "INC r1", "DEC r2", "JNZ b", "STP", "clone:", "SET r1 #70", "JMP b")],
  ["Hasard", L("SET r2 #40", "b:", "SYS random", "ST r0 r3", "DEC r2", "JNZ b", "STP")],
];
export const tests = {
  "un tournoi complet par l'API : création, inscriptions, chargements, finale, révélation ; un programme trop long est refusé": async ({ tournoi }) => {
    const t = await api(tournoi, "POST", "tournois", { adminPass: "test", name: "E2E", taille: "moyenne", cycles: 2000, departs: "hasard" });
    assert.equal(t.departs, "hasard");
    const joueurs = [];
    for (const [n, src] of PROGS) { const j = await api(tournoi, "POST", `tournois/${t.code}/joueurs`, { name: n }); await api(tournoi, "PUT", `tournois/${t.code}/joueurs/${j.playerId}/programme`, { token: j.token, source: src }); joueurs.push(j); }
    await assert.rejects(api(tournoi, "PUT", `tournois/${t.code}/joueurs/${joueurs[0].playerId}/programme`, { token: joueurs[0].token, source: Array.from({ length: 12 }, () => "SET r1 #1").join("\n") }), /36 cases/);
    let e = await api(tournoi, "GET", `tournois/${t.code}`);
    assert.equal(e.rencontres.length, 6);
    e = await api(tournoi, "POST", `tournois/${t.code}/finale`, { adminToken: t.adminToken });
    assert.equal(e.phase, "finale");
    while (e.phase === "finale") e = await api(tournoi, "POST", `tournois/${t.code}/reveler`, { adminToken: t.adminToken });
    assert.equal(e.phase, "fini"); assert.ok(e.tableau.tours.length >= 2);
    const m = e.tableau.tours.at(-1)[0].matchs[0];
    const rec = await api(tournoi, "GET", `matchs/${t.code}/${m}`);
    assert.ok(Array.isArray(rec.starts) && rec.starts.length === 2); assert.equal(rec.departs, "hasard");
    assert.ok(rec.a && rec.a.source, "le rejeu n'a pas les programmes");
  },
  "le rejeu d'un match se joue dans le navigateur avec la caméra automatique et finit sur l'écran de fin": async ({ page, tournoi }) => {
    const t = await api(tournoi, "POST", "tournois", { adminPass: "test", name: "Rejeu", taille: "moyenne", cycles: 1500 });
    const js = [];
    for (const [n, src] of PROGS.slice(0, 2)) { const j = await api(tournoi, "POST", `tournois/${t.code}/joueurs`, { name: n }); await api(tournoi, "PUT", `tournois/${t.code}/joueurs/${j.playerId}/programme`, { token: j.token, source: src }); js.push(j); }
    let e = await api(tournoi, "POST", `tournois/${t.code}/finale`, { adminToken: t.adminToken });
    while (e.phase === "finale") e = await api(tournoi, "POST", `tournois/${t.code}/reveler`, { adminToken: t.adminToken });
    const m = e.tableau.tours.at(-1)[0].matchs[0];
    await page.goto(`${tournoi}/rejeu?t=${t.code}&m=${m}`); await page.waitForTimeout(1500);
    const go = await page.$("#go"); if (go) await go.click();
    await page.fill("#vitesse", "400"); await page.waitForTimeout(1500);
    assert.ok(await page.$(".cam-auto"), "pas de bouton de caméra automatique");
    await page.waitForSelector(".voile .fin", { timeout: 90000 });
    assert.match(await page.textContent(".voile .fin"), /cases/);
  },
  "la page des participants : rejoindre, charger, essayer contre le bot 2": async ({ page, tournoi }) => {
    const t = await api(tournoi, "POST", "tournois", { adminPass: "test", name: "Participants", taille: "moyenne", cycles: 1000 });
    await page.goto(`${tournoi}/`); await page.waitForTimeout(800);
    await page.fill("#code", t.code); await page.fill("#nom", "Zoé"); await page.click("#form-entree button[type=submit]"); await page.waitForTimeout(1500);
    await page.fill("#source", PROGS[0][1]);
    await page.click("#essayer"); await page.waitForTimeout(4500);
    assert.match(await page.textContent("#essai-texte"), /gagne|égalité|cases/);
    await page.click("#charger"); await page.waitForTimeout(1500);
    const e = await api(tournoi, "GET", `tournois/${t.code}`);
    assert.equal(e.joueurs.length, 1); assert.equal(e.joueurs[0].programme, true);
  },
};
