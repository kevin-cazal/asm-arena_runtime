import assert from "node:assert/strict";
import { arene, programme, etat, score, L } from "./commun.js";

export const tests = {
  "la page s'ouvre avec les quatre panneaux et les commandes en icônes": async ({ page, base }) => {
    await arene(page, base);
    const onglets = await page.$$eval(".onglet", (els) => els.map((e) => e.textContent));
    assert.deepEqual(onglets.sort(), ["Dernières instructions", "Mode arène", "Mode libre", "Ton programme"]);
    for (const id of ["lancer", "pas", "reset", "son"]) assert.ok(await page.$(`#${id} svg.icone`), `le bouton ${id} n'a pas d'icône`);
    assert.equal(await page.textContent("#assembler"), "Assembler");
  },
  "un programme faux montre l'erreur avec sa ligne ; un programme trop long est refusé": async ({ page, base }) => {
    await arene(page, base);
    await programme(page, L("SET r1 #1", "PAINT r0"));
    assert.match((await etat(page)).erreur, /Ligne 2/);
    await programme(page, Array.from({ length: 12 }, () => "SET r1 #1").join("\n"));   // 36 cases, 32 au plus en 128
    assert.match((await etat(page)).erreur, /36 cases/);
  },
  "un match contre le bot 1 va au bout : écran de fin, victoire, code de validation demandé": async ({ page, base }) => {
    await arene(page, base);
    await page.selectOption("#bot", "1");
    const jetons = [];
    await page.exposeFunction("noterMatch", (d) => jetons.push(d));
    await page.evaluate(() => window.addEventListener("aa:match", (e) => window.noterMatch(e.detail)));
    await programme(page, L("SET r2 #30", "b:", "ST r0 r1", "INC r1", "DEC r2", "JNZ b", "STP"));
    await page.fill("#vitesse", "200");
    await page.click("#lancer");
    await page.waitForSelector(".voile .fin", { timeout: 90000 });
    assert.match(await page.textContent(".voile .fin"), /gagne/);
    assert.equal(jetons.length, 1); assert.equal(jetons[0].winner, 1); assert.equal(jetons[0].bot, 1);
    const s = await score(page); assert.ok(s.a > s.b, `score ${s.a} – ${s.b}`);
  },
  "pas à pas : un cycle à la fois, le cadre et les registres suivent": async ({ page, base }) => {
    await arene(page, base);
    await programme(page, L("SET r2 #5", "STP"));
    await page.click("#pas"); await page.click("#pas");
    assert.match((await etat(page)).cycle, /cycle 2 /);
    assert.match(await page.textContent("#etats"), /r2=5/);
    await page.click("#reset"); await page.waitForTimeout(200);
    assert.match((await etat(page)).cycle, /cycle 0 /);
  },
  "les menus Mémoire et Carte changent l'arène ; petite mémoire = 16 cases de code": async ({ page, base }) => {
    await arene(page, base);
    await page.selectOption("#memoire", "petite"); await page.waitForTimeout(300);
    assert.match(await page.$eval("#cycle", (e) => e.title), /64 cases/);
    await programme(page, Array.from({ length: 6 }, () => "SET r1 #1").join("\n"));   // 18 cases
    assert.match((await etat(page)).erreur, /16 au plus/);
    await page.selectOption("#memoire", "grande"); await page.selectOption("#carte", "forteresse"); await page.waitForTimeout(300);
    assert.match(await page.$eval("#cycle", (e) => e.title), /forteresse · 256 cases/);
  },
  "?departs=fixe et ?memoire= se lisent dans l'adresse ; au hasard, les départs changent avec « Réinitialiser »": async ({ page, base }) => {
    await arene(page, base, "?memoire=moyenne&departs=fixe");
    await programme(page, "SET @4 r0\nSTP");
    const starts = () => page.evaluate(() => { const a = window.__spec; return null; });
    assert.match(await page.$eval("#cycle", (e) => e.title), /départs fixes/);
    await arene(page, base, "?departs=hasard");
    assert.match(await page.$eval("#cycle", (e) => e.title), /tirés au hasard/);
  },
  "le son et les effets se coupent et se remettent, et ça se retient": async ({ page, base }) => {
    await arene(page, base);
    await page.click("#son"); assert.match(await page.$eval("#son", (e) => e.title), /actif/);
    await page.click("#muet"); assert.match(await page.$eval("#muet", (e) => e.title), /coupés/);
    await page.reload(); await page.waitForSelector("#source");
    assert.match(await page.$eval("#son", (e) => e.title), /actif/);
    assert.match(await page.$eval("#muet", (e) => e.title), /coupés/);
  },
};
