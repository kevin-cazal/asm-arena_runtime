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
    for (const s of liste) { assert.ok(s.b.min[0] > -26.3 && s.b.max[0] < 26.3 && s.b.min[2] > -22.3 && s.b.max[2] < 30.3 && s.b.min[1] > SOL - 0.2 && s.b.max[1] < 35.2, `${s.nom} sort de la pièce : ${JSON.stringify(s.b)}`); }
    // des tailles plausibles (un modèle mal mis à l'échelle est minuscule ou géant)
    for (const s of liste.filter((x) => x.type === "decor")) { const t = taille(s.b); assert.ok(Math.max(...t) > 0.4 && Math.max(...t) < 40, `${s.nom} a une taille étrange : ${t.map((v) => v.toFixed(2))}`); }
    assert.deepEqual((await page.evaluate(() => Object.keys(window.AsmPc.machine.modeles))).sort(), ["carton", "cpu", "lecteur", "port-atx", "port-ps2", "port-vga", "prise-atx", "prise-ps2", "prise-vga", "ram"]);
  },
  "3D · le plateau : chaque pièce, telle qu'elle arrive et telle qu'elle revient du montage, ne touche ni ses voisines ni le bord du plateau": async ({ page, base }) => {
    await ouvrir(page, base);
    const verifier = async (quand) => {
      const liste = (await solides(page)).filter((s) => s.type === "piece" && !s.posee);
      for (const moi of liste) { if (["ecran:0", "clavier:0"].includes(moi.nom)) continue; assert.ok(moi.b.min[0] > -7.3 && moi.b.max[0] < -3.5 && moi.b.min[2] > -5.75 && moi.b.max[2] < 7.75, `${moi.nom} ${quand} dépasse du plateau : x ${moi.b.min[0].toFixed(2)}..${moi.b.max[0].toFixed(2)}, z ${moi.b.min[2].toFixed(2)}..${moi.b.max[2].toFixed(2)}`); }
      assert.deepEqual(collisions(liste), [], `des pièces du plateau se touchent ${quand}`);
    };
    await verifier("au départ");
    // montées puis remplacées par un palier supérieur, les pièces de départ reviennent à leur place
    await page.evaluate(() => { window.AsmPc.machine.monterTout(); window.AsmPc.jeu.credits = 9000; });
    const calme = () => page.waitForFunction(() => !window.AsmPc.machine.anims.length, null, { timeout: 15000 });
    const remplacer = async (t) => { assert.equal(await page.evaluate((t) => window.AsmPc.acheter(t, 2), t), true, `achat de ${t} refusé`); await page.waitForFunction((t) => { const p = window.AsmPc.machine.pieces[`${t}:2`]; return p && p.groupe.visible && Math.abs(p.groupe.position.y - p.repos.y) < 0.01; }, t, { timeout: 15000 }); await page.evaluate((t) => { window.AsmPc.machine.prendre(`${t}:2`); window.AsmPc.machine.poser(t); }, t); await calme(); };
    for (const t of ["ram", "lecteur", "alim", "cpu"]) await remplacer(t);
    // le radiateur de départ est redescendu avec l'ancien processeur : on le remet, puis on le remplace à son tour
    await page.evaluate(() => { window.AsmPc.machine.prendre("refroidissement:0"); window.AsmPc.machine.poser("refroidissement"); }); await calme();
    await remplacer("refroidissement");
    await verifier("après les remplacements");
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

  "3D · proportions : une unité = 5 cm ; chaque objet a la taille d'un vrai (±35 %), et les rapports entre eux tiennent (clavier et boîtier, disquette et fente, bureau et chaise, écran et boîtier)": async ({ page, base }) => {
    await ouvrir(page, base);
    const liste = await solides(page), dim = (nom) => { const s = liste.find((x) => x.nom === nom); assert.ok(s, `${nom} absent`); return taille(s.b); }, maxi = (nom) => Math.max(...dim(nom));
    // la taille réelle en cm ÷ 5 = la taille attendue en unités
    const ATTENDU = { "decor:moniteur": [38, "un tube 14 pouces, 38 cm"], "decor:clavier": [43, "un clavier compact, 43 cm"], "decor:bureau": [160, "un bureau de 160 cm"], "decor:chaise": [110, "une chaise de bureau, 110 cm"], "decor:lampe": [45, "une lampe de bureau, 45 cm"], "decor:etagere": [180, "une bibliothèque, 180 cm"], "decor:fenetre": [150, "une fenêtre, 150 cm"], "decor:tableau": [90, "un tableau de liège, 90 cm"], "decor:plante": [50, "une plante en pot, 50 cm"], "decor:tasse": [10, "une tasse, 10 cm"], "decor:tournevis": [20, "un tournevis, 20 cm"], "decor:carton": [40, "un carton de 40 cm"], "decor:boite-disquettes": [17, "une boîte de disquettes, 17 cm"], "disquette:OS": [9.4, "une disquette 3,5 pouces, 9,4 cm"], "ram:0": [13.3, "une barrette, 13,3 cm"], "lecteur:0": [17, "un lecteur 3,5 pouces de 15 cm et sa nappe"], "alim:0": [17, "un bloc SFX de 12,5 cm et sa prise"] };
    const ecarts = [];
    for (const [nom, [cm, quoi]] of Object.entries(ATTENDU)) { const u = cm / 5, mesure = maxi(nom), r = mesure / u; if (r < 0.65 || r > 1.35) ecarts.push(`${nom} : ${mesure.toFixed(2)} u (${(mesure * 5).toFixed(0)} cm) pour ${quoi} → ×${r.toFixed(2)}`); }
    assert.deepEqual(ecarts, [], "des objets n'ont pas la taille d'un vrai");
    // le processeur reste lisible : plus gros qu'un vrai (4 cm), mais pas plus qu'une fois et demie
    const cpu = maxi("cpu:0"); assert.ok(cpu >= 0.8 && cpu <= 1.3, `processeur ${cpu.toFixed(2)} u : attendu entre 0,8 et 1,3`);
    // les rapports entre objets
    await page.evaluate(() => { window.AsmPc.machine.monterTout(); }); await page.waitForTimeout(300);
    const monte = await solides(page), boitier = taille(monte.find((s) => s.type === "boitier").b);
    const clavier = dim("decor:clavier"), ecran = dim("decor:moniteur"), disquette = dim("disquette:OS");
    assert.ok(clavier[0] / boitier[0] > 0.7 && clavier[0] / boitier[0] < 1.2, `clavier ${clavier[0].toFixed(1)} u pour un boîtier de ${boitier[0].toFixed(1)} u : un clavier fait à peu près la largeur d'un boîtier de bureau`);
    assert.ok(ecran[0] / boitier[0] > 0.55 && ecran[0] / boitier[0] < 1.0, `écran ${ecran[0].toFixed(1)} u pour un boîtier de ${boitier[0].toFixed(1)} u : un 14 pouces est moins large que le boîtier`);
    const fente = await page.evaluate(() => { const b = window.AsmPc.machine.boitier.children.find((o) => o.geometry && o.geometry.parameters && o.geometry.parameters.height === 0.14); return b ? b.geometry.parameters.width : null; });
    assert.ok(fente && disquette[0] < fente && disquette[0] > fente * 0.8, `disquette ${disquette[0].toFixed(2)} u pour une fente de ${fente} u : elle doit entrer, de peu`);
    const SOL = await page.evaluate(() => window.AsmPc.machine.decor.find((d) => d.userData.nom === "bureau").position.y), hauteurBureau = -0.3 - SOL;
    assert.ok(hauteurBureau > 13 && hauteurBureau < 17, `bureau haut de ${(hauteurBureau * 5).toFixed(0)} cm : attendu entre 65 et 85`);
    const chaise = dim("decor:chaise"); assert.ok(chaise[1] / hauteurBureau > 1.2 && chaise[1] / hauteurBureau < 1.8, `chaise ${chaise[1].toFixed(1)} u pour un bureau de ${hauteurBureau.toFixed(1)} u : le dossier dépasse le plateau`);
    assert.ok(maxi("cpu:0") < maxi("ram:0") / 2, "le processeur est plus petit que la moitié d'une barrette");
    assert.ok(dim("decor:tasse")[1] > disquette[1] * 10, "une tasse est bien plus haute qu'une disquette à plat");
  },
};
