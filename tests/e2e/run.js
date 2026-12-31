// Les tests de bout en bout du runtime, dans un vrai navigateur (Kevin, 16/12 : « make e2e tests
// for everything relevant on the runtime »). Lance un serveur statique pour l'arène et le serveur
// du tournoi, puis chaque scénario de tests/e2e/*.test.js.
//   CHROME=<chromium> node tests/e2e/run.js [mot dans le nom du scénario]
//   URL=https://…/runtime/asm-arena/latest/  → les scénarios de page visent cette adresse (ealab)
// playwright-core doit être installable (PW_MODULE=<dossier qui contient node_modules>).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.resolve(ICI, "..", "..");
const require = createRequire(process.env.PW_MODULE ? path.join(process.env.PW_MODULE, "package.json") : import.meta.url);
const { chromium } = require("playwright-core");
const CHROME = process.env.CHROME || path.join(process.env.HOME || "", ".cache/ms-playwright/chromium-1243/chrome-linux64/chrome");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webm": "video/webm", ".png": "image/png", ".md": "text/plain" };

function serveurStatique(port) {
  const s = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const f = path.join(RACINE, p);
    if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("404"); return; }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((ok) => s.listen(port, "127.0.0.1", () => ok(s)));
}
function serveurTournoi(port, data) {
  fs.rmSync(data, { recursive: true, force: true });
  const p = spawn(process.execPath, [path.join(RACINE, "server", "server.js")], { env: { ...process.env, PORT: String(port), DATA_DIR: data, TOURNOI_ADMIN_PASS: "test" }, stdio: ["ignore", "pipe", "pipe"] });
  return new Promise((ok, ko) => { p.stdout.on("data", (d) => { if (String(d).includes("tournoi:")) ok(p); }); p.stderr.on("data", (d) => process.stderr.write(d)); p.on("exit", (c) => ko(new Error("serveur du tournoi arrêté : " + c))); });
}

const filtre = process.argv[2] || "";
const statique = await serveurStatique(8791);
const tournoi = await serveurTournoi(8792, path.join(RACINE, "server", "data-e2e"));
const base = process.env.URL ? process.env.URL.replace(/\/?$/, "/") : "http://127.0.0.1:8791/";
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = { browser, base, baseLocale: "http://127.0.0.1:8791/", tournoi: "http://127.0.0.1:8792/tournoi", racine: RACINE };
let echecs = 0, total = 0;
for (const f of fs.readdirSync(ICI).filter((x) => x.endsWith(".test.js")).sort()) {
  const mod = await import(pathToFileURL(path.join(ICI, f)).href);
  for (const [nom, fn] of Object.entries(mod.tests || {})) {
    if (filtre && !`${f} ${nom}`.includes(filtre)) continue;
    total++;
    const t0 = Date.now();
    const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, locale: "fr-FR" });
    const page = await context.newPage();
    const erreursPage = [];
    page.on("pageerror", (e) => erreursPage.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) erreursPage.push(m.text()); });
    try {
      await fn({ ...ctx, page, context });
      if (erreursPage.length) throw new Error("erreurs dans la page : " + erreursPage.join(" | "));
      console.log(`✓ ${f.replace(".test.js", "")} · ${nom} (${Date.now() - t0} ms)`);
    } catch (e) {
      echecs++;
      console.log(`✗ ${f.replace(".test.js", "")} · ${nom}\n    ${String(e.message || e).split("\n").slice(0, 14).join("\n    ")}${erreursPage.length ? "\n    erreurs dans la page : " + erreursPage.slice(0, 4).join(" | ").slice(0, 600) : ""}`);
      try { await page.screenshot({ path: path.join(RACINE, "server", "data-e2e", `echec-${nom.replace(/\W+/g, "_")}.png`) }); } catch { /* rien */ }
    }
    await context.close();
  }
}
await browser.close(); statique.close(); tournoi.kill();
console.log(`\n${total - echecs} réussi(s), ${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
