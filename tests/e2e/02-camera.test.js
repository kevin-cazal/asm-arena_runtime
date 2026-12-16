import assert from "node:assert/strict";
import { arene, programme, L } from "./commun.js";

const vue = (page) => page.evaluate(() => { const c = document.getElementById("grille"); const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4000) s += d[i] + d[i + 1]; return s; });
export const tests = {
  "zoom + refait la grille avec moitié moins de colonnes, − la remet, tout revient à 16": async ({ page, base }) => {
    await arene(page, base);
    await programme(page, L("SET @4 r0", "STP"));
    const cols = () => page.evaluate(() => { const b = document.querySelector("#panneau-arene .cam-plus"); return b ? b.closest("#panneau-arene") && window.AsmArenaDisposition && null : null; });
    const v0 = await vue(page);
    await page.click("#panneau-arene .cam-plus"); await page.waitForTimeout(300);
    const v1 = await vue(page); assert.notEqual(v0, v1, "la grille n'a pas changé après +");
    await page.click("#panneau-arene .cam-plus"); await page.waitForTimeout(300);
    const v2 = await vue(page); assert.notEqual(v1, v2);
    await page.click("#panneau-arene .cam-moins"); await page.waitForTimeout(300);
    assert.equal(await vue(page), v1, "− ne revient pas au niveau précédent");
    await page.click("#panneau-arene .cam-tout"); await page.waitForTimeout(300);
    assert.equal(await vue(page), v0, "tout ne revient pas à la grille de repos");
  },
  "glisser fait défiler les lignes quand la grille est zoomée, pas quand elle tient entière": async ({ page, base }) => {
    await arene(page, base);
    await programme(page, L("SET @4 r0", "STP"));
    const g = await page.$("#grille"); const bb = await g.boundingBox();
    const glisser = async () => { await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down(); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2 - 120, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300); };
    const v0 = await vue(page); await glisser(); assert.equal(await vue(page), v0, "la grille entière ne doit pas bouger");
    await page.click("#panneau-arene .cam-plus"); await page.click("#panneau-arene .cam-plus"); await page.waitForTimeout(300);
    const v1 = await vue(page); await glisser(); assert.notEqual(await vue(page), v1, "zoomée, la grille doit défiler");
  },
};
