import assert from "node:assert/strict";

// La géométrie de la scène « Monter le PC » (Kevin, 31/12 : « check for clipping or other 3d
// bug ») : rien ne se traverse, tout repose sur une surface, tout tient dans la pièce, chaque
// pièce du plateau tourne sans toucher ses voisines, la machine montée tient dans son boîtier,
// chaque cible cliquable est atteinte par le rayon depuis les vues de la caméra, et les vues
// cadrent ce qu'elles doivent. Les boîtes viennent de machine.solides() (boîtes englobantes monde).
const DESSUS = -0.3, PLATEAU = -0.26, TOL = 0.06;
const ouvrir = async (page, base) => {
  await page.goto(base + "pc/index.html?qualite=basse"); await page.waitForFunction(() => window.AsmPc && window.AsmPc.machine, null, { timeout: 20000 });
  await page.waitForFunction(() => window.AsmPc.machine.decor.length >= 14 && Object.keys(window.AsmPc.machine.modeles).length >= 4, null, { timeout: 90000 });
  await page.waitForFunction(() => !window.AsmPc.machine.occupee(), null, { timeout: 30000 }); await page.waitForTimeout(300);
};
const solides = (page) => page.evaluate(() => window.AsmPc.machine.solides());
const taille = (b) => [0, 1, 2].map((i) => b.max[i] - b.min[i]);
// La profondeur de recouvrement de deux boîtes sur chaque axe (négatif = séparées).
const recouvrement = (a, b) => [0, 1, 2].map((i) => Math.min(a.max[i], b.max[i]) - Math.max(a.min[i], b.min[i]));
const seTraversent = (a, b, tol = TOL) => recouvrement(a, b).every((r) => r > tol);
const contient = (a, b, tol = 0.02) => [0, 1, 2].every((i) => a.min[i] - tol <= b.min[i] && b.max[i] <= a.max[i] + tol);
// Les paires qui ont le droit de se toucher : une pièce dans son support, le refroidissement sur le processeur,
// la dalle dans le moniteur, les post-it sur le tableau, les cartons empilés, le bureau sous tout.
const toleree = (a, b) => {
  const n = [a.nom, b.nom].sort().join(" | ");
  if (a.nom.startsWith("decor:bureau") || b.nom.startsWith("decor:bureau") || a.nom === "decor:dessus" || b.nom === "decor:dessus") return true;
  if (a.type === "note" || b.type === "note") return true;
  if (/carton/.test(a.nom) && /carton/.test(b.nom)) return true;
  if (a.posee && b.posee && /^(cpu|refroidissement):/.test(a.nom) && /^(cpu|refroidissement):/.test(b.nom)) return true;
  if ((a.type === "boitier" || b.type === "boitier")) return true;   // le boîtier : testé à part (il contient la machine)
  return false;
};
function collisions(liste, tol = TOL) {
  const out = [];
  for (let i = 0; i < liste.length; i++) for (let j = i + 1; j < liste.length; j++) {
    const a = liste[i], b = liste[j]; if (toleree(a, b)) continue;
    if (seTraversent(a.b, b.b, tol)) out.push(`${a.nom} ⟂ ${b.nom} (recouvrement ${recouvrement(a.b, b.b).map((v) => v.toFixed(2)).join(" × ")})`);
  }
  return out;
}

export const tests = {
  "3D · au départ : rien ne se traverse, tout repose sur une surface, tout est dans la pièce, les modèles ont une taille plausible": async ({ page, base }) => {
    await ouvrir(page, base);
    const liste = await solides(page);
    assert.ok(liste.length > 25, `trop peu de solides : ${liste.length}`);
    assert.deepEqual(collisions(liste), [], "des objets se traversent");
    // sur quoi chaque chose repose
    const SOL = await page.evaluate(() => window.AsmPc.machine.decor.find((d) => d.userData.nom === "bureau").position.y);
    const surLeSol = ["decor:chaise", "decor:etagere", "decor:carton", "decor:bureau"], auMur = ["decor:fenetre", "decor:tableau", "decor:carton2", "note"];
    for (const s of liste) {
      if (auMur.includes(s.nom) || s.type === "note") continue;
      const bas = s.b.min[1], attendu = surLeSol.includes(s.nom) ? SOL : s.type === "piece" ? PLATEAU : DESSUS;
      const ecart = Math.abs(bas - attendu);
      assert.ok(ecart < 0.12 || (s.type === "piece" && Math.abs(bas - DESSUS) < 0.12), `${s.nom} flotte ou s'enfonce : bas à ${bas.toFixed(2)}, attendu ${attendu.toFixed(2)}`);
    }
    // tout est dans la pièce
    for (const s of liste) { assert.ok(s.b.min[0] > -16.2 && s.b.max[0] < 16.2 && s.b.min[2] > -12.2 && s.b.max[2] < 20.2 && s.b.min[1] > SOL - 0.2 && s.b.max[1] < 12.2, `${s.nom} sort de la pièce : ${JSON.stringify(s.b)}`); }
    // des tailles plausibles (un modèle mal mis à l'échelle est minuscule ou géant)
    for (const s of liste.filter((x) => x.type === "decor")) { const t = taille(s.b); assert.ok(Math.max(...t) > 0.4 && Math.max(...t) < 30, `${s.nom} a une taille étrange : ${t.map((v) => v.toFixed(2))}`); }
    assert.deepEqual((await page.evaluate(() => Object.keys(window.AsmPc.machine.modeles))).sort(), ["carton", "cpu", "lecteur", "ram"]);
  },
  "3D · le plateau : chaque pièce, dans ses quatre rotations, ne touche ni ses voisines ni le bord du plateau": async ({ page, base }) => {
    await ouvrir(page, base);
    const pieces = await page.evaluate(() => Object.values(window.AsmPc.machine.pieces).filter((p) => !p.posee && !["ecran", "clavier"].includes(p.type)).map((p) => p.id));
    for (const id of pieces) for (let r = 0; r < 4; r++) {
      await page.evaluate(([id, r]) => { const p = window.AsmPc.machine.pieces[id]; p.groupe.rotation.y = r * Math.PI / 2; p.groupe.updateMatrixWorld(true); }, [id, r]);
      const liste = (await solides(page)).filter((s) => s.type === "piece");
      const moi = liste.find((s) => s.nom === id);
      assert.ok(moi.b.min[0] > -7.3 && moi.b.max[0] < -3.5 && moi.b.min[2] > -5.65 && moi.b.max[2] < 7.05, `${id} tourné ${r} dépasse du plateau : x ${moi.b.min[0].toFixed(2)}..${moi.b.max[0].toFixed(2)}, z ${moi.b.min[2].toFixed(2)}..${moi.b.max[2].toFixed(2)}`);
      const chocs = collisions(liste).filter((c) => c.includes(id));
      assert.deepEqual(chocs, [], `${id} tourné ${r} touche une voisine`);
    }
  },
  "3D · montée : chaque pièce est sur la carte sans la traverser, les pièces ne se touchent pas, le boîtier contient la machine et ne touche ni clavier, ni écran, ni disquettes, ni plateau": async ({ page, base }) => {
    await ouvrir(page, base);
    await page.evaluate(() => { window.AsmPc.machine.monterTout(); }); await page.waitForTimeout(400);
    const liste = await solides(page), montees = liste.filter((s) => s.type === "piece" && s.posee);
    assert.equal(montees.length, 7);
    for (const m of montees) assert.ok(m.b.min[1] > 0.0, `${m.nom} traverse la carte mère : bas à ${m.b.min[1].toFixed(2)}`);
    assert.deepEqual(collisions(montees), [], "des pièces montées se traversent");
    const boitier = liste.find((s) => s.type === "boitier"); assert.ok(boitier, "pas de boîtier");
    for (const m of montees) assert.ok(contient(boitier.b, m.b, 0.05), `${m.nom} sort du boîtier`);
    const fmt = (b) => `x ${b.min[0].toFixed(2)}..${b.max[0].toFixed(2)} y ${b.min[1].toFixed(2)}..${b.max[1].toFixed(2)} z ${b.min[2].toFixed(2)}..${b.max[2].toFixed(2)}`;
    for (const nom of ["decor:clavier", "decor:moniteur", "decor:tasse", "decor:plante", "decor:lampe"]) { const d = liste.find((s) => s.nom === nom); assert.ok(d, nom); assert.ok(!seTraversent(boitier.b, d.b, 0.02), `le boîtier traverse ${nom} : boîtier ${fmt(boitier.b)} · ${nom} ${fmt(d.b)}`); }
    for (const d of liste.filter((s) => s.type === "disquette")) assert.ok(!seTraversent(boitier.b, d.b, 0.02), `le boîtier traverse ${d.nom}`);
    // la disquette insérée entre dans la fente, pas ailleurs
    await page.evaluate(() => window.AsmPc.machine.insererDisquette("OS")); await page.waitForFunction(() => !window.AsmPc.machine.anims.length, null, { timeout: 15000 }); await page.waitForTimeout(200);
    const apres = await solides(page), os = apres.find((s) => s.nom === "disquette:OS"), b2 = apres.find((s) => s.type === "boitier");
    assert.ok(recouvrement(b2.b, os.b)[2] > 0.3 && os.b.max[2] > b2.b.max[2], "la disquette OS devrait dépasser de la fente du boîtier");
  },
  "3D · visibilité : depuis la vue de départ, chaque cible cliquable est sous le rayon ; montée, le bouton, le redémarrage, l'écran et les disquettes aussi ; vue carte mère, tous les supports": async ({ page, base }) => {
    await ouvrir(page, base);
    const sous = (nom) => page.evaluate((n) => { const m = window.AsmPc.machine, c = m.cible(n); if (!c) return "pas de cible"; const t = m.toucher({ clientX: c.x, clientY: c.y }); return t ? `${t.u.role}:${t.u.piece || t.u.id || t.u.disquette || ""}` : "rien"; }, nom);
    const attendus = { "cpu:0": "piece:cpu", "refroidissement:0": "piece:refroidissement", "ram:0": "piece:ram", "lecteur:0": "piece:lecteur", "alim:0": "piece:alim", "ecran:0": "piece:ecran", "clavier:0": "piece:clavier", "support:cpu": "support:cpu", "support:ram": "support:ram", "support:lecteur": "support:lecteur", "support:alim": "support:alim", "support:ecran": "support:ecran", "support:clavier": "support:clavier", bouton: "bouton:", reset: "reset:", ecran: "ecran:", "disquette:OS": "disquette:OS", "disquette:Y · compte": "disquette:Y · compte" };
    const rates = []; for (const [nom, att] of Object.entries(attendus)) { const r = await sous(nom); if (!r.startsWith(att)) rates.push(`${nom} → ${r}`); }
    assert.deepEqual(rates, [], "des cibles sont cachées depuis la vue de départ");
    await page.evaluate(() => { window.AsmPc.machine.monterTout(); }); await page.waitForTimeout(500);
    const rates2 = []; for (const [nom, att] of Object.entries({ bouton: "bouton:", reset: "reset:", ecran: "ecran:", "disquette:OS": "disquette:OS", "disquette:X · texte": "disquette:X · texte" })) { const r = await sous(nom); if (!r.startsWith(att)) rates2.push(`${nom} → ${r}`); }
    assert.deepEqual(rates2, [], "des cibles sont cachées une fois la machine montée");
    await page.evaluate(() => window.AsmPc.machine.retirerBoitier()); await page.waitForTimeout(900);
    await page.evaluate(() => window.AsmPc.machine.vue("carte")); await page.waitForFunction(() => !window.AsmPc.machine.occupee(), null, { timeout: 15000 });
    const rates3 = []; for (const nom of ["cpu:0", "ram:0", "lecteur:0", "alim:0", "ecran:0", "clavier:0", "refroidissement:0"]) { const r = await sous(nom); if (!r.startsWith("piece:")) rates3.push(`${nom} → ${r}`); }
    assert.deepEqual(rates3, [], "en vue carte mère, des pièces montées sont cachées");
  },
  "3D · cadrage : la vue de départ montre l'écran, le clavier, la carte, le plateau et les disquettes ; la vue carte mère montre toute la carte ; la vue écran remplit le champ": async ({ page, base }) => {
    await ouvrir(page, base);
    const dansLeChamp = (noms) => page.evaluate((noms) => { const m = window.AsmPc.machine, THREE = m.camera.position.constructor; const out = {}; for (const n of noms) { const o = n === "carte" ? m.carte : n === "plateau" ? m.plateau : n === "dalle" ? m.dalle : m.decor.find((d) => d.userData.nom === n) || (m.disquettes[n] && m.disquettes[n].groupe); if (!o) { out[n] = "absent"; continue; } const b = new (m.raycaster.ray.origin.constructor)(); const box = { min: new THREE(Infinity, Infinity, Infinity), max: new THREE(-Infinity, -Infinity, -Infinity) }; o.updateWorldMatrix(true, true); o.traverse((c) => { if (!c.isMesh) return; c.geometry.computeBoundingBox(); const bb = c.geometry.boundingBox; for (const corner of [[bb.min.x, bb.min.y, bb.min.z], [bb.max.x, bb.max.y, bb.max.z]]) { const v = new THREE(...corner).applyMatrix4(c.matrixWorld); box.min.min(v); box.max.max(v); } }); const centre = box.min.clone().add(box.max).multiplyScalar(0.5).project(m.camera); out[n] = [+centre.x.toFixed(2), +centre.y.toFixed(2), centre.z < 1]; } return out; }, noms);
    const depart = await dansLeChamp(["moniteur", "clavier", "carte", "plateau", "OS", "Y · compte", "lampe"]);
    for (const [n, v] of Object.entries(depart)) assert.ok(Array.isArray(v) && Math.abs(v[0]) < 1 && Math.abs(v[1]) < 1 && v[2], `${n} hors champ depuis l'établi : ${JSON.stringify(v)}`);
    await page.evaluate(() => window.AsmPc.machine.vue("carte")); await page.waitForFunction(() => !window.AsmPc.machine.occupee(), null, { timeout: 15000 });
    const carte = await dansLeChamp(["carte"]); assert.ok(Math.abs(carte.carte[0]) < 0.4 && Math.abs(carte.carte[1]) < 0.4, `la carte n'est pas au centre : ${JSON.stringify(carte)}`);
    await page.evaluate(() => { window.AsmPc.machine.vue("etabli"); }); await page.waitForFunction(() => !window.AsmPc.machine.occupee(), null, { timeout: 15000 });
    await page.evaluate(() => window.AsmPc.machine.zoomerEcran(300)); await page.waitForFunction(() => !window.AsmPc.machine.occupee(), null, { timeout: 15000 });
    const dalle = await dansLeChamp(["dalle"]); assert.ok(Math.abs(dalle.dalle[0]) < 0.1 && Math.abs(dalle.dalle[1]) < 0.1, `la dalle n'est pas centrée : ${JSON.stringify(dalle)}`);
  },
};
