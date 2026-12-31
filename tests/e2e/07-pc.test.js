import assert from "node:assert/strict";

// La piste « Monter le PC » : les détrompeurs, le branchement, le boîtier, l'état sauvé, la caméra
// sur l'écran et le terminal, le BIOS, le moniteur, les disquettes, le tuyau ; la boutique, les
// paliers, l'énergie, la chaleur.
const MONTAGE = [["cpu", 2], ["refroidissement", 0], ["ram", 3], ["lecteur", 2], ["ecran", 2], ["clavier", 3], ["alim", 2]];
// Ouvrir la page et attendre la fin de l'intro de la caméra (elle vole pendant 2,4 s).
const ouvrir = async (page, base) => { await page.goto(base + "pc/index.html?qualite=basse"); await page.waitForFunction(() => window.AsmPc && window.AsmPc.machine, null, { timeout: 20000 }); await page.waitForFunction(() => !window.AsmPc.machine.introVol && !window.AsmPc.machine.vol, null, { timeout: 20000 }); await page.waitForTimeout(300); };
const camStable = (page) => page.waitForFunction(() => !window.AsmPc.machine.occupee(), null, { timeout: 15000 });
// Monter : prendre la pièce (type:palier) sur le plateau, la tourner, la poser sur le support de son type.
const monter = async (page, pieces = MONTAGE, palier = 0) => { for (const [piece, tours] of pieces) { await page.waitForFunction(([n, k]) => { const p = window.AsmPc.machine.pieces[`${n}:${k}`]; return p && p.groupe.visible && Math.abs(p.groupe.position.y - p.repos.y) < 0.01; }, [piece, palier], { timeout: 15000 }).catch(() => { throw new Error(`${piece}:${palier} n'est pas sur le plateau, prête à être prise`); });   // (livrée par le carton, posée sur le plateau)
  await page.evaluate(([n, k]) => window.AsmPc.machine.prendre(`${n}:${k}`), [piece, palier]); for (let k = 0; k < tours; k++) await page.evaluate(() => window.AsmPc.machine.tourner()); await page.waitForTimeout(300); await page.evaluate((n) => window.AsmPc.machine.poser(n), piece); await page.waitForTimeout(250); } };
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
    await M(() => { window.AsmPc.machine.prendre("cpu:0"); window.AsmPc.machine.poser("cpu"); }); await page.waitForTimeout(300);
    assert.match(await page.textContent("#message"), /point doré/); assert.equal(await M(() => window.AsmPc.machine.etat.cpu), null);
    // la pièce choisie est surlignée (émissif > 0) ; quatre quarts de tour font un tour complet, l'angle ne revient jamais en arrière
    assert.ok(await M(() => { let e = 0; window.AsmPc.machine.pieces["cpu:0"].groupe.traverse((o) => { if (o.isMesh) e = Math.max(e, o.material.emissiveIntensity); }); return e; }) > 0, "la pièce choisie ne brille pas");
    const angles = []; for (let k = 0; k < 4; k++) { await M(() => window.AsmPc.machine.tourner()); angles.push(await M(() => window.AsmPc.machine.pieces["cpu:0"].angle)); }
    for (let k = 1; k < 4; k++) assert.ok(angles[k] > angles[k - 1], "la rotation est repartie en arrière");
    assert.equal(await M(() => window.AsmPc.machine.pieces["cpu:0"].rotation), 2);
    await page.click("#allumer"); assert.match(await page.textContent("#message"), /Rien ne s'allume/);
    // le radiateur avant le processeur : refus ; une pièce sur le mauvais support : refus
    await M(() => { window.AsmPc.machine.prendre("refroidissement:0"); window.AsmPc.machine.poser("refroidissement"); }); assert.match(await page.textContent("#message"), /pose d'abord le processeur/);
    await M(() => window.AsmPc.machine.poser("ram")); assert.match(await page.textContent("#message"), /ne va pas là/);
    await monter(page, MONTAGE.slice(0, 4));
    assert.deepEqual(await faites(page), ["cpu", "radiateur", "ram", "lecteur"]);
    await page.click("#allumer"); assert.match(await page.textContent("#message"), /il manque prise de l'écran, prise du clavier, bloc d'alimentation/);
    assert.equal(await M(() => window.AsmPc.machine.etat.boitier), false);
  },
  "brancher : le boîtier descend quand tout est posé ; il se retire et se remet ; l'état revient au rechargement ; la partie 2 arrive montée": async ({ page, base, context }) => {
    await ouvrir(page, base); await monter(page); await page.waitForTimeout(1500);
    assert.deepEqual(await faites(page), ["cpu", "radiateur", "ram", "lecteur", "brancher"]);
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
    assert.deepEqual(await page.evaluate(() => window.AsmPc.machine.exporter()), { montees: { ecran: 0, clavier: 0, cpu: 0, refroidissement: 0, ram: 0, lecteur: 0, alim: 0 }, plateau: {}, boitierRetire: false, palierBoitier: 0, disquette: "OS" });
    assert.deepEqual(await faites(page), ["cpu", "radiateur", "ram", "lecteur", "brancher"]);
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
    await attendre(page, /BIOS[\s\S]*pas de systeme[\s\S]*puis redemarre\./);
    assert.match(await ecranTexte(page, 8), /300 cycles\/s[\s\S]*4096 mots[\s\S]*64 mots[\s\S]*35 W \/ 120 W ok[\s\S]*pas de systeme/);
    assert.deepEqual(await M(() => window.AsmPc.jeu.primes), ["allume"]); assert.equal(await M(() => window.AsmPc.jeu.credits), 50);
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
    assert.deepEqual(await faites(page), ["cpu", "radiateur", "ram", "lecteur", "brancher", "allume", "os", "programme", "tuyau"]);
    assert.deepEqual(await M(() => window.AsmPc.jeu.primes), ["allume", "moniteur", "depot", "lancement", "charge", "tuyau"]); assert.equal(await M(() => window.AsmPc.jeu.credits), 650);
    // la revente d'une pièce montée est refusée ; un achat machine allumée aussi
    assert.equal(await M(() => window.AsmPc.revendre("cpu", 0)), false); assert.equal(await M(() => window.AsmPc.acheter("ram", 1)), false);
    // éteindre : la caméra revient, le terminal s'efface, la machine n'existe plus
    await page.click("#t-eteindre"); await page.waitForTimeout(1500);
    assert.equal(await M(() => window.AsmPc.allume), false); assert.equal(await M(() => window.AsmPc.arena), null); assert.equal(await M(() => window.AsmPc.machine.zoome), false);
    assert.equal(await page.isHidden("#terminal"), true);
  },

  "la boutique : acheter, monter à la place de l'ancienne (qui revient au plateau), revendre ; le budget d'énergie arrête le BIOS ; la chaleur ralentit ; le boîtier transparent ; tout revient au rechargement": async ({ page, base }) => {
    await ouvrir(page, base); const M = (f, a) => page.evaluate(f, a);
    await M(() => window.AsmPc.machine.monterTout()); await page.waitForTimeout(400);
    assert.equal(await M(() => window.AsmPc.acheter("cpu", 2)), false, "sans crédits, pas d'achat");
    await M(() => { window.AsmPc.jeu.credits = 5000; });
    assert.equal(await M(() => window.AsmPc.acheter("cpu", 2)), true);
    await page.waitForFunction(() => window.AsmPc.machine.surLePlateau("cpu"), null, { timeout: 15000 }).catch(() => { throw new Error("le processeur acheté n'est pas arrivé sur le plateau"); });   // la livraison part après la carte qui s'envole
    assert.equal(await M(() => window.AsmPc.machine.surLePlateau("cpu").id), "cpu:2");
    await page.waitForFunction(() => { const p = window.AsmPc.machine.pieces["cpu:2"]; return p.groupe.visible && Math.abs(p.groupe.position.y - p.repos.y) < 0.01; }, null, { timeout: 15000 }).catch(() => { throw new Error("le processeur livré n'est pas posé sur le plateau (carton)"); });   // sortie du carton, posée sur le plateau
    assert.equal(await M(() => window.AsmPc.acheter("cpu", 1)), false, "une pièce du type attend déjà sur le plateau");
    assert.equal(await M(() => window.AsmPc.jeu.credits), 4100);
    await page.click("#boitier"); await page.waitForTimeout(800);
    await monter(page, [["cpu", 2]], 2); await page.waitForTimeout(800);
    assert.equal(await M(() => window.AsmPc.machine.etat.cpu), "cpu:2"); assert.equal(await M(() => window.AsmPc.machine.etat.refroidissement), null, "le refroidissement suit le processeur retiré");
    assert.equal(await M(() => window.AsmPc.machine.pieces["cpu:0"].posee), false, "l'ancien processeur n'est pas revenu au plateau");
    assert.equal(await M(() => window.AsmPc.revendre("cpu", 0)), true); assert.equal(await M(() => window.AsmPc.jeu.credits), 4125); assert.equal(await M(() => !!window.AsmPc.machine.pieces["cpu:0"]), false);
    await monter(page, [["refroidissement", 0]]);
    for (const [t, tours] of [["ram", 3], ["refroidissement", 0], ["lecteur", 2]]) { assert.equal(await M((t) => window.AsmPc.acheter(t, 2), t), true); await monter(page, [[t, tours]], 2); }
    assert.deepEqual(await M(() => [window.AsmPc.wattsDemandes(), window.AsmPc.wattsDisponibles()]), [135, 120]);
    assert.deepEqual(await faites(page), ["cpu", "radiateur", "ram", "lecteur", "brancher", "boutique"]);
    await page.click("#allumer"); await attendre(page, /alimentation insuffisante[\s\S]*135 W demandes, 120 W disponibles[\s\S]*eteins, change le bloc/);
    assert.equal(await M(() => window.AsmPc.bloque), true); assert.deepEqual(await M(() => window.AsmPc.jeu.primes), []);
    await page.click("#t-eteindre"); await page.waitForTimeout(1300);
    assert.equal(await M(() => window.AsmPc.acheter("alim", 2)), true); await monter(page, [["alim", 2]], 2);
    assert.equal(await M(() => window.AsmPc.acheter("boitier", 2)), true); assert.equal(await M(() => window.AsmPc.machine.etat.palierBoitier), 2);
    assert.equal(await M(() => window.AsmPc.revendre("boitier", 2)), false, "le boîtier de la machine ne se revend pas"); assert.equal(await M(() => window.AsmPc.revendre("boitier", 0)), true);
    await M(() => window.AsmPc.machine.insererDisquette("OS")); await page.click("#allumer"); await attendre(page, /16384 mots[\s\S]*1024 mots[\s\S]*135 W \/ 500 W ok[\s\S]*MONITEUR 1.0/);
    assert.equal(await M(() => window.AsmPc.arena.size), 16384); assert.equal(await M(() => window.AsmPc.cyclesParSeconde()), 6000);
    await M(() => { window.AsmPc.jeu.temperature = 95; }); await page.waitForTimeout(400);
    assert.equal(await M(() => window.AsmPc.cyclesParSeconde()), 1500); assert.equal(await page.getAttribute("#hud-temp", "class"), "brulant");
    await page.reload(); await page.waitForFunction(() => window.AsmPc && window.AsmPc.machine, null, { timeout: 20000 }); await page.waitForTimeout(600);
    assert.deepEqual(await M(() => window.AsmPc.machine.exporter().montees), { ecran: 0, clavier: 0, cpu: 2, refroidissement: 2, ram: 2, lecteur: 2, alim: 2 });
    assert.deepEqual(await M(() => [window.AsmPc.machine.etat.palierBoitier, window.AsmPc.jeu.boitiers, window.AsmPc.jeu.credits]), [2, [2], 4125 - 700 - 400 - 500 - 450 - 300 + 25 + 50 + 50]);   // les achats, la revente du boîtier beige, les primes « allumée » et « moniteur »
  },

  "à la souris : monter toute la machine en cliquant la scène et en tapant R, le refus d'une pièce mal tournée, le bouton rouge du boîtier, la disquette, l'écran ; la boutique par ses cartes": async ({ page, base }) => {
    await ouvrir(page, base); const M = (f, a) => page.evaluate(f, a);
    // cliquer un objet de la scène : la machine dit où il est à l'écran
    // chaque clic note ce que le rayon voit à cet endroit : la raison d'un échec se lit dans le message
    const trace = [];
    const cliquer = async (nom) => { await camStable(page); const c = await M((n) => { const m = window.AsmPc.machine, c = m.cible(n); if (!c) return null; const t = m.toucher({ clientX: c.x, clientY: c.y }); return { ...c, sous: t ? `${t.u.role}:${t.u.piece || t.u.id || t.u.disquette || ""}` : "rien", cam: m.camera.position.toArray().map((v) => +v.toFixed(1)) }; }, nom); assert.ok(c, `pas de cible ${nom}`); trace.push(`${nom} → ${c.sous} (caméra ${c.cam})`); await page.mouse.click(c.x, c.y); };
    const attendreEtat = (f, arg, msg) => page.waitForFunction(f, arg, { timeout: 15000 }).catch(() => { throw new Error(`${msg} · derniers clics : ${trace.slice(-3).join(" ; ")} `); });
    // le processeur : pris à la souris, posé mal tourné (refus), tourné avec R, posé
    await cliquer("cpu:0"); await attendreEtat(() => window.AsmPc.machine.selection === "cpu:0", null, "le clic sur le processeur ne l'a pas pris");
    assert.equal(await M(() => window.AsmPc.machine.guide.mat.color.getHexString()), "e14b4b", "le fantôme devrait être rouge : mal tourné");
    await cliquer("support:cpu"); await attendreEtat(() => /point doré/.test(document.getElementById("message").textContent), null, "pas de refus pour le processeur mal tourné");
    assert.equal(await M(() => window.AsmPc.machine.etat.cpu), null);
    await page.waitForTimeout(1000);   // la pièce revient de son choc
    for (let k = 0; k < 2; k++) { await page.keyboard.press("r"); await page.waitForTimeout(350); }
    assert.equal(await M(() => window.AsmPc.machine.pieces["cpu:0"].rotation), 0);
    assert.equal(await M(() => window.AsmPc.machine.guide.mat.color.getHexString()), "a7f070", "le fantôme devrait être vert : le détrompeur coïncide");
    await cliquer("support:cpu"); await attendreEtat(() => window.AsmPc.machine.etat.cpu === "cpu:0", null, "le processeur ne s'est pas posé au clic");
    assert.equal(await M(() => window.AsmPc.machine.guide.fantome), null, "le guide devrait disparaître une fois la pièce posée");
    await page.waitForTimeout(1000);
    // le radiateur : pris, posé sur le processeur (en cliquant le processeur posé)
    await cliquer("refroidissement:0"); await attendreEtat(() => window.AsmPc.machine.selection === "refroidissement:0", null, "le radiateur n'a pas été pris");
    await cliquer("cpu:0"); await attendreEtat(() => window.AsmPc.machine.etat.refroidissement === "refroidissement:0", null, "le radiateur ne s'est pas posé sur le processeur");
    await page.waitForTimeout(1000);
    // les autres pièces : prendre, tourner avec R, poser sur le support
    for (const [type, tours] of [["ram", 3], ["lecteur", 2], ["ecran", 2], ["clavier", 3], ["alim", 2]]) {
      await cliquer(`${type}:0`); await attendreEtat((t) => window.AsmPc.machine.selection === `${t}:0`, type, `${type} n'a pas été pris au clic`);
      await page.waitForTimeout(500);
      for (let k = 0; k < tours; k++) { await page.keyboard.press("r"); await page.waitForTimeout(350); }
      await cliquer(`support:${type}`); await attendreEtat((t) => window.AsmPc.machine.etat[t] === `${t}:0`, type, `${type} ne s'est pas posé au clic`);
      await page.waitForTimeout(1100);
    }
    await attendreEtat(() => window.AsmPc.machine.etat.boitier, null, "le boîtier n'est pas descendu");
    assert.deepEqual(await faites(page), ["cpu", "radiateur", "ram", "lecteur", "brancher"]);
    await page.waitForTimeout(1200);
    // le bouton rouge de la façade allume ; la caméra va sur l'écran ; le terminal arrive
    await cliquer("bouton"); await attendreEtat(() => window.AsmPc.allume, null, "le bouton rouge n'a pas allumé");
    await page.waitForFunction(() => document.getElementById("terminal").classList.contains("visible"), null, { timeout: 15000 });
    await attendre(page, /pas de systeme[\s\S]*puis redemarre\./);
    // l'établi : la disquette OS au clic, l'écran au clic, Redémarrer : le moniteur
    await page.click("#t-etabli"); await attendreEtat(() => !window.AsmPc.machine.zoome && !window.AsmPc.machine.vol, null, "la caméra n'est pas revenue"); await page.waitForTimeout(400);
    await cliquer("disquette:OS"); await attendreEtat(() => window.AsmPc.machine.etat.disquette === "OS", null, "la disquette OS n'est pas entrée au clic");
    await page.waitForTimeout(800);
    await cliquer("ecran"); await page.waitForFunction(() => document.getElementById("terminal").classList.contains("visible"), null, { timeout: 15000 });
    await page.click("#t-reset"); await attendre(page, /MONITEUR 1.0[\s\S]*\n\\/);
    assert.deepEqual(await M(() => window.AsmPc.jeu.primes), ["allume", "moniteur"]);
    // la boutique par ses cartes : l'onglet, une carte avec sa vignette, Acheter (grisé sans crédits), puis avec des crédits
    await page.click("#t-eteindre"); await page.waitForTimeout(1500);
    await page.click(".onglet:has-text('La boutique')"); await page.waitForTimeout(300);
    assert.ok(await page.isVisible("[data-carte='lecteur:1'] img"), "pas de carte pour le lecteur 256");
    await page.waitForFunction(() => document.querySelector("[data-carte='lecteur:1'] img").getAttribute("src").startsWith("data:image/png"), null, { timeout: 20000 });
    assert.equal(await page.isDisabled("[data-acheter='lecteur:1']"), true, "sans crédits, Acheter devrait être grisé");
    await M(() => { window.AsmPc.jeu.credits = 650; window.AsmPc.redessinerBoutique(); });
    await page.click("[data-acheter='lecteur:1']"); await attendreEtat(() => window.AsmPc.machine.surLePlateau("lecteur") && window.AsmPc.machine.surLePlateau("lecteur").id === "lecteur:1", null, "le lecteur 256 n'est pas arrivé sur le plateau");
    assert.equal(await M(() => window.AsmPc.jeu.credits), 450);
    assert.match(await page.textContent("[data-carte='lecteur:1'] .ruban"), /Sur le plateau/);
    await page.waitForFunction(() => { const p = window.AsmPc.machine.pieces["lecteur:1"]; return p && p.groupe.visible && Math.abs(p.groupe.position.y - p.repos.y) < 0.01; }, null, { timeout: 15000 });   // livré par le carton
    await page.click("#boitier"); await page.waitForTimeout(900);
    await cliquer("lecteur:1"); await attendreEtat(() => window.AsmPc.machine.selection === "lecteur:1", null, "le lecteur 256 n'a pas été pris");
    await page.waitForTimeout(500); for (let k = 0; k < 2; k++) { await page.keyboard.press("r"); await page.waitForTimeout(350); }
    await cliquer("support:lecteur"); await attendreEtat(() => window.AsmPc.machine.etat.lecteur === "lecteur:1", null, "le lecteur 256 ne s'est pas posé");
    await page.waitForTimeout(1200);
    assert.match(await page.textContent("[data-carte='lecteur:1'] .ruban"), /Montée/); assert.match(await page.textContent("[data-carte='lecteur:0'] .ruban"), /Sur le plateau/);
    await page.click("[data-revendre='lecteur:0']"); assert.equal(await M(() => window.AsmPc.jeu.credits), 475);
    assert.deepEqual(await faites(page), ["cpu", "radiateur", "ram", "lecteur", "brancher", "allume", "os", "boutique"]);
  },
};
