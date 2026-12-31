// Les sons de la piste « Monter le PC », synthétisés (WebAudio, rien à charger) : un clic à la prise
// en main, un claquement quand la pièce s'enclenche, un « toc » sourd au refus, le bip du BIOS, le
// ronron du ventilateur qui monte avec la température, le cliquetis du lecteur de disquette, un
// tintement de pièces aux primes, un souffle quand le boîtier se pose. Kevin, 31/12 (page
// « PC Immersion », carte sons : A). Muet : localStorage pc.muet ; volume : R.sons.gain.
import { R } from "../../js/reglages.js";

export class Sons {
  constructor() {
    this.ctx = null; this.muet = localStorage.getItem("pc.muet") === "1"; this.ventilo = null; this.actif = false;
    const reveiller = () => { this.actif = true; this.contexte(); };
    document.addEventListener("pointerdown", reveiller, { once: true }); document.addEventListener("keydown", reveiller, { once: true });
  }
  contexte() {
    if (!this.actif) return null;   // pas avant un geste de l'élève : le navigateur refuserait
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.maitre = this.ctx.createGain(); this.maitre.connect(this.ctx.destination); } catch { return null; } }
    if (this.ctx.state === "suspended") this.ctx.resume();
    this.maitre.gain.value = this.muet || !R.pc.sons ? 0 : 0.5 * R.sons.gain;
    return this.ctx;
  }
  basculerMuet() { this.muet = !this.muet; localStorage.setItem("pc.muet", this.muet ? "1" : "0"); if (this.ctx) this.maitre.gain.value = this.muet || !R.pc.sons ? 0 : 0.5 * R.sons.gain; return this.muet; }
  // Un ton court : fréquence, durée, forme, enveloppe.
  ton(f, duree, type = "sine", gain = 0.3, glisse = null, t0 = 0) {
    const c = this.contexte(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f, t); if (glisse) o.frequency.exponentialRampToValueAtTime(glisse, t + duree);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    o.connect(g); g.connect(this.maitre); o.start(t); o.stop(t + duree + 0.02);
  }
  // Un bruit filtré : durée, fréquence du filtre, gain.
  bruit(duree, freq = 1200, gain = 0.3, q = 1, t0 = 0, type = "bandpass") {
    const c = this.contexte(); if (!c) return;
    const n = Math.ceil(c.sampleRate * duree), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + t0;
    src.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    src.connect(f); f.connect(g); g.connect(this.maitre); src.start(t);
  }
  clic() { this.bruit(0.03, 3000, 0.25, 2); this.ton(900, 0.04, "square", 0.05); }
  enclenche() { this.bruit(0.05, 1800, 0.5, 1.5); this.ton(180, 0.09, "triangle", 0.35, 120); this.ton(1400, 0.03, "square", 0.08, null, 0.01); }
  refus() { this.ton(110, 0.18, "triangle", 0.4, 70); this.bruit(0.08, 400, 0.3, 1); }
  bip() { this.ton(1000, 0.18, "square", 0.12); }
  bipDouble() { this.ton(880, 0.1, "square", 0.12); this.ton(660, 0.14, "square", 0.12, null, 0.14); }
  lecteur() { for (let i = 0; i < 6; i++) this.bruit(0.025, 2400 + (i % 2) * 600, 0.18, 4, i * 0.07); this.ton(60, 0.4, "sawtooth", 0.04); }
  pieces(n = 5) { for (let i = 0; i < n; i++) this.ton(1800 + Math.random() * 1400, 0.12, "sine", 0.12, null, i * 0.06); }
  souffle() { this.bruit(0.5, 500, 0.45, 0.7, 0, "lowpass"); this.ton(70, 0.3, "sine", 0.3, 40); }
  bouton() { this.bruit(0.02, 2500, 0.2, 2); this.ton(300, 0.05, "square", 0.08, 200); }
  // Le ventilateur : un bruit continu dont le volume et la hauteur suivent la température (0 à 1).
  ventilateur(niveau) {
    const c = this.contexte(); if (!c) return;
    if (!this.ventilo) {
      const n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0); let b = 0;
      for (let i = 0; i < n; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = b * 6; }
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); src.buffer = buf; src.loop = true; f.type = "lowpass"; f.frequency.value = 300; g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.maitre); src.start(); this.ventilo = { g, f };
    }
    const t = c.currentTime; this.ventilo.g.gain.setTargetAtTime(niveau <= 0 ? 0 : 0.05 + niveau * 0.25, t, 0.4); this.ventilo.f.frequency.setTargetAtTime(200 + niveau * 900, t, 0.4);
  }
}
