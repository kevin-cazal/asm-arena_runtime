// Lancer : CHROME=<chemin de chromium> URL=<page de l arène> node tests/e2e-disposition.js (playwright-core requis).
// Bout en bout : la disposition survit à un rechargement avec le debug, à une disposition
// enregistrée cassée, et à une disposition d'une autre version.
const { chromium } = require('playwright-core');
const URL = process.env.URL || 'http://127.0.0.1:8773/index.html';
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  const etat = async () => p.evaluate(() => ({ panneaux: window.AsmArenaDisposition ? window.AsmArenaDisposition.panels.map((x) => x.id).sort().join(',') : 'sans dock', onglets: [...document.querySelectorAll('.onglet')].length, source: !!document.getElementById('source') }));
  await p.goto(URL); await p.waitForTimeout(1500); console.log('1 frais          :', await etat());
  await p.goto(URL + '?debug=1'); await p.waitForTimeout(1500); console.log('2 avec debug     :', await etat());
  await p.goto(URL); await p.waitForTimeout(1500); console.log('3 rechargé       :', await etat(), '| debug monté :', await p.evaluate(() => !!document.querySelector('#panneau-debug .debug-ligne')));
  const cassee = JSON.stringify({ version: 2, disposition: { grid: { root: { type: 'branch', data: [{ type: 'leaf', data: { views: ['fantome'], activeView: 'fantome', id: '1' }, size: 100 }], size: 100 }, width: 1000, height: 600, orientation: 'HORIZONTAL' }, panels: { fantome: { id: 'fantome', contentComponent: 'fantome', title: 'x' } }, activeGroup: '1' } });
  await p.evaluate((v) => localStorage.setItem('aa.disposition', v), cassee);
  await p.goto(URL); await p.waitForTimeout(1500); console.log('4 disposition cassée :', await etat());
  await p.evaluate(() => localStorage.setItem('aa.disposition', '{"version":1,"disposition":"nimportequoi"}'));
  await p.goto(URL); await p.waitForTimeout(1500); console.log('5 autre version  :', await etat());
  await p.evaluate(() => localStorage.setItem('aa.disposition', 'pas du json'));
  await p.goto(URL); await p.waitForTimeout(1500); console.log('6 json invalide  :', await etat());
  await p.fill('#source', 'SET @4 r0\nSTP'); await p.click('#assembler'); await p.click('#lancer'); await p.waitForTimeout(800);
  console.log('7 un match tourne :', await p.textContent('#cycle'));
  console.log('erreurs :', errs.length ? errs : 'aucune');
  await b.close();
  if (errs.length) process.exit(1);
})();
