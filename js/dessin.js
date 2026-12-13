// Le dessin de la mémoire sur un canvas : partagé par l'arène (ui.js) et le rejeu du tournoi.
import { texteMot } from "./vm.js";
export const COLORS = { 0: "#2a2f45", 1: "#3d8bff", 2: "#e14b4b" };
const MUR = "#0b0c12";
export const GRID_BG = "#0f1117";   // le fond entre les cases : plus sombre qu'une case à personne

// `fx` (facultatif, le rejeu) : { pops: Map(case -> instant de l'écriture, ms), maintenant }.
// Une case écrite « saute » pendant 260 ms ; un programme bloqué porte un anneau qui se vide.
export function dessinerMemoire(canvas, arena, cols = 16, fx = null) {
  const ctx = canvas.getContext("2d");
  const rows = arena.size / cols;
  const w = canvas.width / cols, h = canvas.height / rows;
  ctx.fillStyle = GRID_BG;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = "top";
  for (let i = 0; i < arena.size; i++) {
    const x = (i % cols) * w, y = Math.floor(i / cols) * h;
    ctx.fillStyle = arena.murs && arena.murs.has(i) ? MUR : COLORS[arena.owner[i]];
    let pop = 0;
    if (fx && fx.pops.has(i)) {
      const age = (fx.maintenant - fx.pops.get(i)) / 260;
      if (age >= 1) fx.pops.delete(i); else pop = 1 - age;
    }
    if (pop > 0) {
      const g = pop * 5;
      ctx.fillRect(x + 1.5 - g, y + 1.5 - g, w - 3 + 2 * g, h - 3 + 2 * g);
      ctx.fillStyle = `rgba(255,255,255,${0.55 * pop})`;
      ctx.fillRect(x + 1.5 - g, y + 1.5 - g, w - 3 + 2 * g, h - 3 + 2 * g);
    } else {
      ctx.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
    }
    const v = arena.cells[i];
    if (arena.murs && arena.murs.has(i)) {
      // un mur : des hachures
      ctx.save(); ctx.beginPath(); ctx.rect(x + 1.5, y + 1.5, w - 3, h - 3); ctx.clip();
      ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.lineWidth = 2;
      for (let d = -h; d < w + h; d += 9) { ctx.beginPath(); ctx.moveTo(x + d, y + h); ctx.lineTo(x + d + h, y); ctx.stroke(); }
      ctx.restore();
      continue;
    }
    ctx.font = `${Math.floor(h * 0.3)}px ui-monospace, monospace`;
    if (v && typeof v === "object") {
      // un opcode en clair, un opérande un peu plus discret
      ctx.fillStyle = v.op ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.65)";
      if (!v.op) ctx.font = `${Math.floor(h * 0.26)}px ui-monospace, monospace`;
      ctx.fillText(texteMot(v), x + 5, y + 4);
    } else {
      ctx.fillStyle = arena.owner[i] ? "rgba(255,255,255,.9)" : (v === 0 ? "rgba(255,255,255,.3)" : "rgba(255,255,255,.7)");
      ctx.fillText(String(v), x + 5, y + 4);
    }
    ctx.font = `${Math.floor(h * 0.22)}px ui-monospace, monospace`;
    ctx.fillStyle = "rgba(255,255,255,.35)";
    const a = String(i);
    ctx.fillText(a, x + w - 5 - a.length * Math.floor(h * 0.22) * 0.6, y + h - Math.floor(h * 0.22) - 4);
  }
  if (arena.zone) {
    // la zone à tenir : un cadre pointillé, le verrou marqué
    const z = arena.zone;
    ctx.strokeStyle = "#ffcd75"; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
    for (let i = z.debut; i <= z.fin; i++) {
      const x = (i % cols) * w, y = Math.floor(i / cols) * h;
      if (i === z.debut || (i % cols) === 0) { ctx.beginPath(); ctx.moveTo(x + 1, y + 1); ctx.lineTo(x + 1, y + h - 1); ctx.stroke(); }
      if (i === z.fin || (i % cols) === cols - 1) { ctx.beginPath(); ctx.moveTo(x + w - 1, y + 1); ctx.lineTo(x + w - 1, y + h - 1); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(x + 1, y + 1); ctx.lineTo(x + w - 1, y + 1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 1, y + h - 1); ctx.lineTo(x + w - 1, y + h - 1); ctx.stroke();
    }
    ctx.setLineDash([]);
    const x = (z.debut % cols) * w, y = Math.floor(z.debut / cols) * h;
    ctx.fillStyle = "#ffcd75"; ctx.font = `${Math.floor(h * 0.22)}px ui-monospace, monospace`; ctx.fillText("verrou", x + 5, y + h * 0.45);
  }
  for (const p of arena.procs) {
    // la traînée : les dernières cases exécutées, de plus en plus pâles
    if (fx && fx.trainee && p.trace.length) {
      const n = Math.min(6, p.trace.length);
      for (let k = 0; k < n; k++) {
        const t = p.trace[p.trace.length - 1 - k];
        const x = (t.addr % cols) * w, y = Math.floor(t.addr / cols) * h;
        ctx.strokeStyle = COLORS[p.color]; ctx.globalAlpha = 0.65 * (1 - k / n); ctx.lineWidth = 2;
        ctx.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
      }
      ctx.globalAlpha = 1;
    }
    const sx = (p.start % cols) * w, sy = Math.floor(p.start / cols) * h;
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(sx + w - 7, sy + 7, 3, 0, Math.PI * 2); ctx.fill();
    if (p.state === "running" || p.state === "blocked") {
      const x = (p.pc % cols) * w, y = Math.floor(p.pc / cols) * h;
      ctx.strokeStyle = p.state === "blocked" ? "rgba(255,255,255,.45)" : "#fff"; ctx.lineWidth = 3;
      ctx.setLineDash(p.clone ? [6, 4] : []);
      ctx.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
      ctx.setLineDash([]);
      if (p.state === "blocked" && p.block) {
        const total = p.block.until - p.block.started, reste = Math.max(0, p.block.until - arena.cycle);
        ctx.beginPath(); ctx.strokeStyle = "#ffcd75"; ctx.lineWidth = 3;
        ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.34, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * (reste / total));
        ctx.stroke();
      }
    }
  }
}

// Le centre d'une case sur la page, pour y poser un tampon.
export function centreCase(canvas, arena, i, cols = 16) {
  const r = canvas.getBoundingClientRect();
  const rows = arena.size / cols;
  return { x: r.left + ((i % cols) + 0.5) * (r.width / cols), y: r.top + (Math.floor(i / cols) + 0.5) * (r.height / rows) };
}

// Le texte d'état d'un programme, le même dans l'arène et dans le rejeu.
export function statut(p, arena) {
  let s = { running: "en cours", stopped: "arrêté (STP)", crashed: `planté, redémarre dans ${Math.max(0, p.respawnAt - arena.cycle)} cycles`,
            blocked: p.block ? `bloqué : ${p.block.label}, ${Math.max(0, p.block.until - arena.cycle)} cycles` : "bloqué",
            dead: "planté : un clone ne redémarre pas", faulty: "fautif : pas de STP, ses cases ne comptent pas" }[p.state];
  if (arena.finished) {
    const verdict = arena.winner() === p.color ? "a gagné" : arena.winner() === 0 ? "égalité" : "a perdu";
    s = p.state === "faulty" ? `${s} · ${verdict}` : verdict;
  }
  return s + (p.crashes ? ` · ${p.crashes} plantage${p.crashes > 1 ? "s" : ""}` : "");
}
