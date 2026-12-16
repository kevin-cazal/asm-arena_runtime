import assert from "node:assert/strict";
import { arene } from "./commun.js";

export const tests = {
  "?debug=1 ouvre le panneau : tous les réglages, le JSON suit, ça se retient, « Valeurs livrées » remet tout": async ({ page, base }) => {
    await arene(page, base, "?debug=1");
    assert.ok((await page.$$eval(".debug-ligne", (e) => e.length)) >= 50);
    await page.$eval(".debug-ligne input[type=number]", (i) => { i.value = "1.25"; i.dispatchEvent(new Event("change")); });
    assert.equal(JSON.parse(await page.textContent("#debug-json")).juice.facteur, 1.25);
    await page.reload(); await page.waitForSelector("#debug-json", { state: "attached" });
    assert.equal(await page.evaluate(() => window.AsmArenaDisposition.activePanel.id), "debug", "le panneau de debug n'est pas devant après le rechargement");
    assert.equal(JSON.parse(await page.textContent("#debug-json")).juice.facteur, 1.25);
    await page.click("#debug-defauts");
    assert.equal(JSON.parse(await page.textContent("#debug-json")).juice.facteur, 0.7);
  },
};
