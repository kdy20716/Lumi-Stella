// 시간대 · 날씨 · 장소에 따른 빛 설정: 색감(어두운 곳 · 밝은 곳 물들임) · 햇살 줄기 · 가장자리 어둠 · 해 방향 그림자
import * as THREE from 'three';

interface Key { h: number; shadow: [number, number, number]; high: [number, number, number]; sat: number; contrast: number; vignette: number; rays: number; ray: [number, number, number] }
// 하루 색감 키프레임 (시각 순서, 24시 = 0시로 이어짐)
const KEYS: Key[] = [
  { h: 0, shadow: [0.80, 0.86, 1.12], high: [0.94, 0.97, 1.06], sat: 0.9, contrast: 1.06, vignette: 0.40, rays: 0, ray: [0.7, 0.8, 1] },
  { h: 5, shadow: [0.82, 0.86, 1.10], high: [0.96, 0.96, 1.04], sat: 0.92, contrast: 1.05, vignette: 0.34, rays: 0, ray: [0.8, 0.8, 1] },
  { h: 6.5, shadow: [0.92, 0.88, 1.02], high: [1.10, 1.00, 0.88], sat: 1.06, contrast: 1.04, vignette: 0.16, rays: 0.12, ray: [1, 0.84, 0.62] },
  { h: 9, shadow: [0.95, 0.97, 1.04], high: [1.05, 1.02, 0.96], sat: 1.08, contrast: 1.05, vignette: 0.06, rays: 0.06, ray: [1, 0.95, 0.8] },
  { h: 14, shadow: [0.95, 0.98, 1.04], high: [1.04, 1.02, 0.97], sat: 1.08, contrast: 1.05, vignette: 0.05, rays: 0.05, ray: [1, 0.96, 0.84] },
  { h: 17, shadow: [0.90, 0.86, 1.00], high: [1.13, 1.00, 0.84], sat: 1.12, contrast: 1.06, vignette: 0.16, rays: 0.14, ray: [1, 0.76, 0.48] },
  { h: 18.6, shadow: [0.84, 0.80, 1.04], high: [1.08, 0.92, 0.90], sat: 1.02, contrast: 1.06, vignette: 0.26, rays: 0.04, ray: [1, 0.66, 0.5] },
  { h: 20, shadow: [0.80, 0.86, 1.12], high: [0.94, 0.97, 1.06], sat: 0.9, contrast: 1.06, vignette: 0.40, rays: 0, ray: [0.7, 0.8, 1] },
  { h: 24, shadow: [0.80, 0.86, 1.12], high: [0.94, 0.97, 1.06], sat: 0.9, contrast: 1.06, vignette: 0.40, rays: 0, ray: [0.7, 0.8, 1] },
];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: number[], b: number[], t: number, out: THREE.Color) => out.setRGB(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface Grade { shadow: THREE.Color; high: THREE.Color; sat: number; contrast: number; vignette: number; rays: number; rayColor: THREE.Color; rayDir: number }
export interface Sun { dir: { x: number; z: number }; len: number; opacity: number }

export function applyLighting(minutes: number, weather: string, place: 'out' | 'interior' | 'cave', g: Grade, sun: Sun) {
  const h = ((minutes / 60) % 24 + 24) % 24;
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = smooth(0, 1, (h - a.h) / Math.max(0.001, b.h - a.h));
  lerp3(a.shadow, b.shadow, t, g.shadow); lerp3(a.high, b.high, t, g.high); lerp3(a.ray, b.ray, t, g.rayColor);
  g.sat = lerp(a.sat, b.sat, t); g.contrast = lerp(a.contrast, b.contrast, t);
  g.vignette = lerp(a.vignette, b.vignette, t); g.rays = lerp(a.rays, b.rays, t);
  // 해는 아침에 동쪽(오른쪽) → 저녁에 서쪽(왼쪽): 햇살 줄기 기울기 · 그림자 방향
  const east = Math.max(-1, Math.min(1, (12 - h) / 6));     // 아침 +1 · 정오 0 · 저녁 -1
  g.rayDir = 0.25 + east * 0.65;
  const sunUp = smooth(5.6, 7.2, h) * (1 - smooth(17.6, 19.2, h));
  sun.dir.x = -east;          // 그림자는 해 반대쪽 (화면 기준: x = 오른쪽, z = 화면 아래)
  sun.dir.z = 0.55;           // 살짝 화면 아래로 (물체 뒤에 숨지 않고 보이게)
  sun.len = 0.42 + 0.95 * Math.abs(east) ** 1.6;
  sun.opacity = 0.42 * sunUp;

  const wet = weather === 'rain' || weather === 'storm' || weather === 'snow';
  if (wet) {
    g.rays = 0; g.sat *= weather === 'snow' ? 0.95 : 0.86;
    g.high.lerp(new THREE.Color(0.97, 1, 1.04), 0.6);
    sun.opacity *= weather === 'snow' ? 0.5 : 0.25;
  }
  if (place === 'interior') {
    g.shadow.setRGB(0.95, 0.92, 0.96); g.high.setRGB(1.06, 1.01, 0.93);
    g.sat = 1.05; g.contrast = 1.04; g.vignette = 0.18; g.rays = 0; sun.opacity = 0;
  } else if (place === 'cave') {
    g.shadow.setRGB(0.80, 0.84, 1.10); g.high.setRGB(1.02, 0.96, 0.92);
    g.sat = 0.95; g.contrast = 1.08; g.vignette = 0.5; g.rays = 0; sun.opacity = 0;
  }
}
