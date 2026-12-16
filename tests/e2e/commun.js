// Ce que les scénarios partagent : ouvrir l'arène, écrire un programme, lancer, attendre.
export const L = (...l) => l.join("\n");
export async function arene(page, base, query = "") {
  await page.goto(base + "index.html" + query);
  await page.waitForSelector("#source", { timeout: 15000, state: "attached" });   // (caché derrière un autre onglet, parfois)
  await page.waitForTimeout(400);
}
export async function programme(page, source) {
  await page.fill("#source", source);
  await page.click("#assembler");
  await page.waitForTimeout(200);
}
export const etat = (page) => page.evaluate(() => ({
  libre: document.body.classList.contains("mode-libre"),
  actif: window.AsmArenaDisposition && window.AsmArenaDisposition.activePanel && window.AsmArenaDisposition.activePanel.id,
  cycle: document.getElementById("cycle").textContent,
  erreur: document.getElementById("erreur").hidden ? "" : document.getElementById("erreur").textContent,
}));
// Le nombre de cases de chaque couleur dans l'arène courante (lu dans le HUD).
export const score = (page) => page.evaluate(() => ({ a: Number(document.getElementById("n-a")?.textContent), b: Number(document.getElementById("n-b")?.textContent) }));
export const pixelsAllumes = (page, id, hauteur = 8) => page.evaluate(([id, hauteur]) => { const c = document.getElementById(id); const d = c.getContext("2d").getImageData(0, 0, c.width, hauteur).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200) n++; return n; }, [id, hauteur]);
