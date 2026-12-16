import assert from "node:assert/strict";
import { L } from "./commun.js";

// Le harnais tests/harness-plateforme.html joue l'hôte ; l'adaptateur vient du dépôt de la
// plateforme (ADAPTATEUR=<url>), sinon une copie minimale ici.
export const tests = {
  "l'étape de la plateforme règle le mode, la mémoire, la carte et le bot ; un bot battu propose son code": async ({ page, baseLocale, racine }) => {
    const adaptateur = process.env.ADAPTATEUR || "";
    if (!adaptateur) { console.log("    (pas d'ADAPTATEUR : scénario sauté)"); return; }
    await page.goto(baseLocale + "tests/harness-plateforme.html?adaptateur=" + encodeURIComponent(adaptateur)); await page.waitForTimeout(2500);
    const f = page.frames().find((x) => x.url().includes("index.html"));
    const etat = () => f.evaluate(() => ({ libre: document.body.classList.contains("mode-libre"), actif: window.AsmArenaDisposition.activePanel.id, bot: document.getElementById("bot").value, memoire: document.getElementById("memoire").value, carte: document.getElementById("carte").value }));
    assert.deepEqual(await etat(), { libre: false, actif: "arene", bot: "1", memoire: "moyenne", carte: "plaine" });
    await page.click("button[data-step='Murs']"); await page.waitForTimeout(500);
    assert.deepEqual(await etat(), { libre: false, actif: "arene", bot: "2", memoire: "grande", carte: "couloirs" });
    await page.click("button[data-step='Bonjour']"); await page.waitForTimeout(600);
    assert.equal((await etat()).actif, "ecran");
    await page.click("button[data-step='Premier match : le bot 1']"); await page.waitForTimeout(600);
    await f.fill("#source", L("SET @7 r0", "SET @8 r0", "STP")); await f.fill("#vitesse", "200"); await f.click("#assembler"); await f.click("#lancer");
    await f.waitForSelector(".voile .fin", { timeout: 60000 }); await page.waitForTimeout(800);
    const types = await page.evaluate(() => window.messages.map((m) => m.type));
    assert.ok(types.includes("ready") && types.includes("propose"), `messages : ${types.join(",")}`);
    const prop = await page.evaluate(() => window.messages.find((m) => m.type === "propose"));
    assert.match(prop.submission, /^arene\{[0-9a-f]{12}\}$/);
  },
};
