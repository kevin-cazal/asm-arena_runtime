import assert from "node:assert/strict";
import { arene, programme, etat, pixelsAllumes, L } from "./commun.js";

export const tests = {
  "l'onglet Mode libre change de mode, chaque mode garde son programme": async ({ page, base }) => {
    await arene(page, base);
    await page.fill("#source", "SET @4 r0\nSTP");
    await page.click(".onglet:has-text('Mode libre')"); await page.waitForTimeout(400);
    assert.equal((await etat(page)).libre, true); assert.equal(await page.inputValue("#source"), "");
    await page.fill("#source", "STP");
    await page.click(".onglet:has-text('Mode arène')"); await page.waitForTimeout(400);
    assert.equal((await etat(page)).libre, false); assert.equal(await page.inputValue("#source"), "SET @4 r0\nSTP");
    await page.reload(); await page.waitForSelector("#source"); await page.waitForTimeout(300);
    await page.click(".onglet:has-text('Mode libre')"); await page.waitForTimeout(300);
    assert.equal(await page.inputValue("#source"), "STP");
  },
  "?mode=libre ouvre l'écran ; putc écrit, getn lit un nombre tapé, le programme s'arrête": async ({ page, base }) => {
    await arene(page, base, "?mode=libre");
    assert.equal((await etat(page)).actif, "ecran");
    await programme(page, L("SET r1 #m", "b:", "LD r0 r1", "CMP r0 #0", "JZ f", "SYS putc", "INC r1", "JMP b", "f:", "SYS getn", "SET r0 r3", "ADD r0 r0", "SYS putn", "STP", "m:", 'TXT "Nombre ? "'));
    await page.click("#lancer"); await page.waitForTimeout(600);
    assert.ok(await pixelsAllumes(page, "ecran-texte") > 20, "rien d'écrit sur l'écran texte");
    await page.click("#ecran"); await page.keyboard.type("21"); await page.keyboard.press("Enter"); await page.waitForTimeout(800);
    const bas = await page.evaluate(() => { const c = document.getElementById("ecran-texte"); const d = c.getContext("2d").getImageData(0, 8, 64, 8).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200) n++; return n; });
    assert.ok(bas > 10, "le double n'est pas écrit sur la deuxième ligne");
    await page.waitForSelector(".toast:has-text('arrêté')", { timeout: 5000 });
  },
  "les flèches tenues arrivent dans TOUCHES et la page ne défile pas ; un sprite se dessine": async ({ page, base }) => {
    await arene(page, base, "?mode=libre");
    await programme(page, L("SET r3 #TUILES", "ADD r3 #100", "jeu:", "SET r0 #0", "SET r1 #f", "SET r2 #8", "SYS sprite", "SET r1 #TOUCHES", "LD r2 r1", "CMP r2 #8", "JNZ pas", "INC r3", "pas:", "SET r0 #7", "SET r1 #f", "SET r2 #8", "SYS sprite", "SYS vsync", "JMP jeu",
      "f:", "BIN 00011000", "BIN 00111100", "BIN 01111110", "BIN 11111111", "BIN 00011000", "BIN 00011000", "BIN 00011000", "BIN 00011000"));
    await page.fill("#vitesse", "5000"); await page.click("#lancer");
    const tuiles = () => page.evaluate(() => { const c = document.getElementById("ecran-tuiles"); const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; const xs = []; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 200) xs.push((i / 4) % c.width); return { n: xs.length, min: Math.min(...xs) }; });
    let t0 = { n: 0 }; for (let k = 0; k < 30 && t0.n <= 50; k++) { await page.waitForTimeout(100); t0 = await tuiles(); }
    assert.ok(t0.n > 50, "pas de sprite blanc");
    const avant = await page.evaluate(() => window.scrollY);
    await page.click("#ecran"); await page.keyboard.down("ArrowRight"); await page.waitForTimeout(500); await page.keyboard.up("ArrowRight");
    await page.waitForTimeout(200);
    const t1 = await tuiles(); assert.ok(t1.min > t0.min + 8, `le sprite n'a pas avancé (${t0.min} → ${t1.min})`);
    assert.equal(await page.evaluate(() => window.scrollY), avant, "la page a défilé");
  },
};
