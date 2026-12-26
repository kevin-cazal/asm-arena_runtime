import assert from "node:assert/strict";

// La piste « Monter le PC » : les détrompeurs, le branchement, le boîtier, l'état sauvé, la caméra
// sur l'écran et le terminal, le BIOS, le moniteur, les disquettes, le tuyau.
const MONTAGE = [["cpu", 2], ["ram", 3], ["lecteur", 2], ["ecran", 2], ["clavier", 3], ["alim", 2]];
const ouvrir = async (page, base) => { await page.goto(base + "pc/index.html"); await page.waitForFunction(() => window.AsmPc && window.AsmPc.machine, null, { timeout: 20000 }); await page.waitForTimeout(600); };
const monter = async (page, pieces = MONTAGE) => { for (const [piece, tours] of pieces) { await page.evaluate((n) => window.AsmPc.machine.prendre(n), piece); for (let k = 0; k < tours; k++) await page.evaluate(() => window.AsmPc.machine.tourner()); await page.waitForTimeout(300); await page.evaluate((n) => window.AsmPc.machine.poser(n), piece); await page.waitForTimeout(250); } };
// Le texte du terminal (ce que l'élève voit) et celui de la mémoire écran (ce que la machine a écrit).
const terminal = (page) => page.evaluate(() => { const b = window.AsmPc.terminal.buffer.active; let s = ""; for (let i = 0; i < 25; i++) s += b.getLine(i).translateToString(true).replace(/\s+$/, "") + "\n"; return s; });
const ecranTexte = (page, lignes = 25) => page.evaluate((n) => { const a = window.AsmPc.arena; let s = ""; for (let l = 0; l < n; l++) { let t = ""; for (let i = 0; i < 40; i++) { const v = a.cells[l * 40 + i]; t += typeof v === "number" && v >= 32 ? String.fromCharCode(v) : " "; } s += t.trimEnd() + "\n"; } return s; }, lignes);
const faites = (page) => page.$$eval("#etapes li.fait", (e) => e.map((x) => x.dataset.etape));
// Attendre que le terminal montre un texte (le rendu peut être lent : une image à la fois).
const attendre = async (page, motif, timeout = 20000) => { await page.waitForFunction((src) => { const b = window.AsmPc.terminal.buffer.active; let s = ""; for (let i = 0; i < 25; i++) s += b.getLine(i).translateToString(true).replace(/\s+$/, "") + "\n"; return new RegExp(src).test(s); }, motif.source, { timeout }); };

export const tests = {
  "monter le PC : une pièce mal tournée refuse ; la rotation va toujours dans le même sens ; une pièce choisie brille ; sans tout, rien ne s'allume": async ({ page, base }) => {
    await ouvrir(page, base);
    const M = (f, arg) => page.evaluate(f, arg);
    await M(() => window.AsmPc.machine.poser("cpu")); assert.match(await page.textContent("#message"), /prends d'abord/);
    await M(() => { window.AsmPc.machine.prendre("cpu"); window.AsmPc.machine.poser("cpu"); }); await page.waitForTimeout(300);
    assert.match(await page.textContent("#message"), /point doré/); assert.equal(await M(() => window.AsmPc.machine.etat.cpu), false);
    // la pièce choisie est surlignée (émissif > 0) ; quatre quarts de tour font un tour complet, l'angle ne revient jamais en arrière
    assert.ok(await M(() => { let e = 0; window.AsmPc.machine.pieces.cpu.groupe.traverse((o) => { if (o.isMesh) e = Math.max(e, o.material.emissiveIntensity); }); return e; }) > 0, "la pièce choisie ne brille pas");
    const angles = []; for (let k = 0; k < 4; k++) { await M(() => window.AsmPc.machine.tourner()); angles.push(await M(() => window.AsmPc.machine.pieces.cpu.angle)); }
    for (let k = 1; k < 4; k++) assert.ok(angles[k] > angles[k - 1], "la rotation est repartie en arrière");
    assert.equal(await M(() => window.AsmPc.machine.pieces.cpu.rotation), 2);
    await page.click("#allumer"); assert.match(await page.textContent("#message"), /Rien ne s'allume/);
    await monter(page, MONTAGE.slice(0, 3));
    assert.deepEqual(await faites(page), ["cpu", "ram", "lecteur"]);
    await page.click("#allumer"); assert.match(await page.textContent("#message"), /il manque prise de l'écran, prise du clavier, bloc d'alimentation/);
    assert.equal(await M(() => window.AsmPc.machine.etat.boitier), false);
  },
  "brancher : le boîtier descend quand tout est posé ; il se retire et se remet ; l'état revient au rechargement ; la partie 2 arrive montée": async ({ page, base, context }) => {
    await ouvrir(page, base); await monter(page); await page.waitForTimeout(1500);
    assert.deepEqual(await faites(page), ["cpu", "ram", "lecteur", "brancher"]);
    assert.equal(await page.evaluate(() => window.AsmPc.machine.etat.boitier), true, "le boîtier n'est pas posé");
    assert.equal(await page.evaluate(() => window.AsmPc.machine.boitier.visible), true);
    await page.click("#boitier"); await page.waitForTimeout(900); assert.equal(await page.evaluate(() => window.AsmPc.machine.etat.boitier), false);
    await page.click("#boitier"); await page.waitForTimeout(1100); assert.equal(await page.evaluate(() => window.AsmPc.machine.etat.boitier), true);
    await page.evaluate(() => window.AsmPc.machine.insererDisquette("OS")); await page.waitForTimeout(300);
    // le pointeur sur le boîtier : l'infobulle le nomme
    const r = await page.$eval("#scene3d", (c) => c.getBoundingClientRect()); await page.mouse.move(r.left + r.width * 0.45, r.top + r.height * 0.55);
    await page.waitForFunction(() => !document.getElementById("infobulle").hidden, null, { timeout: 10000 });   // (une image peut être longue à rendre)
    assert.match(await page.textContent("#infobulle"), /Le boîtier|L'écran|Le clavier/);
    await page.reload(); await page.waitForFunction(() => window.AsmPc && window.AsmPc.machine, null, { timeout: 20000 }); await page.waitForTimeout(600);
    assert.deepEqual(await page.evaluate(() => window.AsmPc.machine.exporter()), { poses: ["cpu", "ram", "lecteur", "ecran", "clavier", "alim"], boitierRetire: false, disquette: "OS" });
    assert.deepEqual(await faites(page), ["cpu", "ram", "lecteur", "brancher"]);
    // une page neuve, l'étape pc-os de la plateforme : la machine arrive montée
    const neuve = await (await context.browser().newContext({ viewport: { width: 1400, height: 900 } })).newPage();
    await ouvrir(neuve, base); assert.equal(await neuve.evaluate(() => window.AsmPc.machine.montee()), false);
    await neuve.evaluate(() => window.AsmPc.suivreEtape({ name: "pc-os", id: 5 }, { steps: { "*": {}, "pc-os": { monte: true } } }));
    assert.equal(await neuve.evaluate(() => window.AsmPc.machine.montee()), true); assert.equal(await neuve.evaluate(() => window.AsmPc.machine.etat.boitier), true);
    await neuve.context().close();
  },
  "allumer : la caméra plonge sur l'écran, le terminal prend la place ; le BIOS sans système ; redémarrer sur la disquette OS, le moniteur ; déposer, lancer, charger X et Y, le tuyau ; l'établi et éteindre": async ({ page, base }) => {
    await ouvrir(page, base); await monter(page); await page.waitForTimeout(1200);
    const M = (f) => page.evaluate(f);
    const cam0 = await M(() => window.AsmPc.machine.camera.position.toArray());
    await page.click("#allumer"); await page.waitForTimeout(600);
    assert.equal(await M(() => window.AsmPc.machine.zoome), true);
    await page.waitForFunction(() => document.getElementById("terminal").classList.contains("visible"), null, { timeout: 8000 });
    const cam1 = await M(() => window.AsmPc.machine.camera.position.toArray()); assert.ok(Math.hypot(cam0[0] - cam1[0], cam0[1] - cam1[1], cam0[2] - cam1[2]) > 5, "la caméra n'a pas bougé");
    await attendre(page, /BIOS[\s\S]*pas de systeme/);
    assert.match(await ecranTexte(page, 8), /BIOS[\s\S]*pas de systeme/);
    // voir l'établi : la caméra revient, la machine tourne toujours ; cliquer l'écran 3D revient au terminal
    await page.click("#t-etabli"); await page.waitForTimeout(1500); assert.equal(await M(() => window.AsmPc.machine.zoome), false); assert.equal(await M(() => window.AsmPc.allume), true);
    await M(() => window.AsmPc.machine.insererDisquette("OS")); await page.waitForTimeout(400);
    await M(() => window.AsmPc.machine.sur({ type: "ecran" })); await page.waitForFunction(() => document.getElementById("terminal").classList.contains("visible"), null, { timeout: 8000 });
    await page.click("#t-reset"); await attendre(page, /MONITEUR 1.0[\s\S]*\n\\/);
    const tape = async (l, apres) => { await page.keyboard.type(l); await page.keyboard.press("Enter"); await attendre(page, apres); };
    await tape("3000: SET r0 #65 ; SYS putc ; SET r0 #10 ; SYS putc ; STP", /mots deposes/);
    await tape("3000R", /\nA\n[\s\S]*fini en/);
    await tape("3000.3002", /3000: SET r0 #65/);
    await M(() => window.AsmPc.machine.ejecter()); await M(() => window.AsmPc.machine.insererDisquette("X · texte")); await page.waitForTimeout(300);
    await tape("L 3000", /57 mots recopies en 3000/);
    await M(() => window.AsmPc.machine.ejecter()); await M(() => window.AsmPc.machine.insererDisquette("Y · majuscules")); await page.waitForTimeout(300);
    await tape("L 4000", /recopies en 4000/);
    await tape("P 3000 4000", /BONJOUR LE MONDE, DIT LA DISQUETTE X/);
    assert.match(await terminal(page), /BONJOUR LE MONDE, DIT LA DISQUETTE X/);
    assert.deepEqual(await faites(page), ["cpu", "ram", "lecteur", "brancher", "allume", "os", "programme", "tuyau"]);
    // éteindre : la caméra revient, le terminal s'efface, la machine n'existe plus
    await page.click("#t-eteindre"); await page.waitForTimeout(1500);
    assert.equal(await M(() => window.AsmPc.allume), false); assert.equal(await M(() => window.AsmPc.arena), null); assert.equal(await M(() => window.AsmPc.machine.zoome), false);
    assert.equal(await page.isHidden("#terminal"), true);
  },
};
