// La dalle du moniteur façon tube cathodique (Kevin, 31/12, carte « écran CRT » : A) : la texture
// de l'écran texte, légèrement bombée, des lignes de balayage, un vignettage, un halo ; à
// l'allumage une ligne blanche qui s'ouvre en image, à l'extinction l'inverse (uniform `allumage`).
import * as THREE from "three";
import { R } from "../../js/reglages.js";

export function materiauCRT(texture) {
  const m = new THREE.ShaderMaterial({
    uniforms: { carte: { value: texture }, allumage: { value: 0 }, temps: { value: 0 }, courbure: { value: 0.12 }, lignes: { value: 0.18 }, teinte: { value: new THREE.Color("#dfe8ff") } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D carte; uniform float allumage, temps, courbure, lignes; uniform vec3 teinte; varying vec2 vUv;
      void main() {
        // le bombé : les coins s'écartent, l'image se courbe
        vec2 c = vUv * 2.0 - 1.0; vec2 d = c * (1.0 + courbure * dot(c, c)); vec2 uv = d * 0.5 + 0.5;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        // l'allumage : une ligne au centre qui s'ouvre vers le haut et le bas
        float ouverture = smoothstep(0.0, 1.0, allumage);
        float bande = step(abs(uv.y - 0.5), ouverture * 0.5 + 0.004);
        float ligne = (1.0 - smoothstep(0.0, 0.012, abs(uv.y - 0.5) - ouverture * 0.5)) * (1.0 - step(0.999, ouverture)) * step(0.001, ouverture) * 1.5;
        vec3 img = texture2D(carte, uv).rgb * teinte;
        // le halo : la lumière des pixels bave un peu autour
        vec3 halo = (texture2D(carte, uv + vec2(0.0025, 0.0)).rgb + texture2D(carte, uv - vec2(0.0025, 0.0)).rgb) * 0.18;
        vec3 col = (img + halo) * bande;
        // les lignes de balayage et le léger scintillement
        float scan = 1.0 - lignes * (0.5 + 0.5 * sin(uv.y * 200.0 * 3.14159));
        col *= scan * (0.97 + 0.03 * sin(temps * 60.0 + uv.y * 20.0));
        // le vignettage et la lueur de fond de la dalle allumée
        float vig = 1.0 - 0.45 * pow(length(c), 2.5);
        col = col * vig + vec3(0.02, 0.025, 0.03) * ouverture * vig + vec3(ligne) + vec3(0.06, 0.065, 0.08) * (1.0 - ouverture) * vig;   // éteinte : un verre gris sombre
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  m.majReglages = () => { m.uniforms.courbure.value = R.pc.crtCourbure; m.uniforms.lignes.value = R.pc.crtLignes; };
  return m;
}
