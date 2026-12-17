import assert from "node:assert/strict";

// La piste « Monter le PC » : les détrompeurs, le BIOS, le moniteur, les disquettes, le tuyau.
const ecranTexte = (page, lignes = 25) => page.evaluate((n) => { const a = window.AsmPc.arena; let s = ""; for (let l = 0; l < n; l++) { let t = ""; for (let i = 0; i < 40; i++) { const v = a.cells[l * 40 + i]; t += typeof v === "number" && v >= 32 ? String.fromCharCode(v) : " "; } s += t.trimEnd() + "\n"; } return s; }, lignes);
export const tests = {
  "monter le PC : une pièce mal tournée refuse, bien tournée se pose ; sans tout, rien ne s'allume": async ({ page, base }) => {
    await page.goto(base + "pc/index.html"); await page.waitForFunction(() => window.AsmPc && window.AsmPc.machine, null, { timeout: 15000 }); await page.waitForTimeout(500);
    const M = (f, arg) => page.evaluate(f, arg);
    await M(() => window.AsmPc.machine.poser("cpu")); assert.match(await page.textContent("#message"), /prends d'abord/);
    await M(() => { window.AsmPc.machine.prendre("cpu"); window.AsmPc.machine.poser("cpu"); }); await page.waitForTimeout(300);
    assert.match(await page.textContent("#message"), /point doré/); assert.equal(await M(() => window.AsmPc.machine.etat.cpu), false);
    await page.click("#allumer"); assert.match(await page.textContent("#message"), /Rien ne s'allume/);
    for (const [piece, tours] of [["cpu", 2], ["ram", 3], ["lecteur", 2]]) {
      await page.evaluate((n) => window.AsmPc.machine.prendre(n), piece);
      for (let k = 0; k < tours; k++) await M(() => window.AsmPc.machine.tourner());
      await page.waitForTimeout(300); await page.evaluate((n) => window.AsmPc.machine.poser(n), piece); await page.waitForTimeout(200);
      assert.equal(await page.evaluate((n) => window.AsmPc.machine.etat[n], piece), true, `${piece} n'est pas posé`);
    }
    assert.deepEqual(await page.$$eval("#etapes li.fait", (e) => e.map((x) => x.dataset.etape)), ["cpu", "ram", "lecteur"]);
  },
  "allumer : le BIOS sans système ; avec la disquette OS, le moniteur ; déposer, lancer, charger X et Y, le tuyau": async ({ page, base }) => {
    await page.goto(base + "pc/index.html"); await page.waitForFunction(() => window.AsmPc && window.AsmPc.machine, null, { timeout: 15000 }); await page.waitForTimeout(500);
    const M = (f) => page.evaluate(f);
    for (const [piece, tours] of [["cpu", 2], ["ram", 3], ["lecteur", 2]]) { await page.evaluate((n) => window.AsmPc.machine.prendre(n), piece); for (let k = 0; k < tours; k++) await M(() => window.AsmPc.machine.tourner()); await page.evaluate((n) => window.AsmPc.machine.poser(n), piece); }
    await page.click("#allumer"); await page.waitForTimeout(2800);
    assert.match(await ecranTexte(page, 8), /BIOS[\s\S]*pas de systeme/);
    await M(() => window.AsmPc.machine.insererDisquette("OS")); await page.click("#allumer"); await page.waitForTimeout(3200);
    assert.match(await ecranTexte(page, 10), /MONITEUR 1.0/);
    const tape = async (l) => { await page.keyboard.type(l); await page.keyboard.press("Enter"); await page.waitForTimeout(600); };
    await page.click("#ecran");
    await tape("3000: SET r0 #65 ; SYS putc ; SET r0 #10 ; SYS putc ; STP");
    assert.match(await ecranTexte(page), /mots deposes/);
    await tape("3000R"); await page.waitForTimeout(800);
    assert.match(await ecranTexte(page), /\nA\n[\s\S]*fini en/);
    await tape("3000.3002"); assert.match(await ecranTexte(page), /3000: SET r0 #65/);
    await M(() => window.AsmPc.machine.ejecter()); await M(() => window.AsmPc.machine.insererDisquette("X · texte")); await page.waitForTimeout(300);
    await tape("L 3000"); assert.match(await ecranTexte(page), /57 mots recopies en 3000/);
    await M(() => window.AsmPc.machine.ejecter()); await M(() => window.AsmPc.machine.insererDisquette("Y · majuscules")); await page.waitForTimeout(300);
    await tape("L 4000");
    await tape("P 3000 4000"); await page.waitForTimeout(2500);
    assert.match(await ecranTexte(page), /BONJOUR LE MONDE, DIT LA DISQUETTE X/);
    assert.deepEqual(await page.$$eval("#etapes li.fait", (e) => e.map((x) => x.dataset.etape)), ["cpu", "ram", "lecteur", "allume", "os", "programme", "tuyau"]);
  },
};
