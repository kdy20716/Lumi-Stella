// 필드 2.5D 화면 후처리: 틸트시프트(미니어처 피사계 심도) + 블룸(빛 번짐)
//   장면 → 원본 텍스처 ─┬─ 1/2 해상도 블러(가로 · 세로) ─────────→ 위 · 아래 흐림(틸트시프트)
//                      └─ 밝은 부분만 1/4 해상도 블러 2회 ─────→ 빛 번짐(블룸)
//   마지막에 한 번 합성해 화면에 그림. 설정은 휴대폰 설정 앱에서 켜고 끔 (localStorage)
import * as THREE from 'three';

export interface GfxSettings { tilt: boolean; bloom: boolean; light: boolean }
const KEY = 'lumi.gfx2';   // 틸트시프트 기본값을 끔으로 바꾸며 저장 키 갱신
const load = (): GfxSettings => {
  try { return { tilt: false, bloom: true, light: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { tilt: false, bloom: true, light: true }; }
};
export const gfx: GfxSettings = load();
export function setGfx(k: keyof GfxSettings, v: boolean) {
  gfx[k] = v;
  try { localStorage.setItem(KEY, JSON.stringify(gfx)); } catch { /* 저장 못 해도 이번 판에는 적용 */ }
}

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// 9탭 가우시안 (선형 보간을 이용해 5번 읽기)
const BLUR = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270;
  vec2 o1 = uDir * 1.3846154, o2 = uDir * 3.2307692;
  c += (texture2D(tSrc, vUv + o1).rgb + texture2D(tSrc, vUv - o1).rgb) * 0.3162162;
  c += (texture2D(tSrc, vUv + o2).rgb + texture2D(tSrc, vUv - o2).rgb) * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}`;

// 밝은 부분만 남김 (부드러운 문턱) + 1/4 로 줄이며 4점 평균
const BRIGHT = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold; varying vec2 vUv;
vec3 pick(vec2 uv) {
  vec3 c = texture2D(tSrc, uv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float k = smoothstep(uThreshold, uThreshold + 0.25, l);
  return c * k;
}
void main() {
  vec3 c = pick(vUv + uTexel * vec2(-1.0, -1.0)) + pick(vUv + uTexel * vec2(1.0, -1.0))
         + pick(vUv + uTexel * vec2(-1.0, 1.0)) + pick(vUv + uTexel * vec2(1.0, 1.0));
  gl_FragColor = vec4(c * 0.25, 1.0);
}`;

const COMPOSITE = /* glsl */ `
uniform sampler2D tScene; uniform sampler2D tSoft; uniform sampler2D tBloom;
uniform float uTilt; uniform float uBloom; uniform float uFocus; uniform float uBand;
uniform float uLight; uniform vec3 uShadow; uniform vec3 uHigh; uniform float uSat; uniform float uContrast;
uniform float uVignette; uniform float uRays; uniform vec3 uRayColor; uniform float uRayDir; uniform float uTime;
uniform float uBlind; uniform vec2 uPlayerUv; uniform float uAspect;
varying vec2 vUv;
void main() {
  vec3 sharp = texture2D(tScene, vUv).rgb;
  vec3 col = sharp;
  if (uTilt > 0.0) {
    // 초점 띠(플레이어 근처)는 또렷, 위(먼 곳)는 더 강하게 · 아래(가까운 곳)는 살짝 흐림
    float d = vUv.y - uFocus;
    float amt = d > 0.0 ? smoothstep(uBand, uBand + 0.30, d) : smoothstep(uBand + 0.06, uBand + 0.42, -d) * 0.8;
    col = mix(sharp, texture2D(tSoft, vUv).rgb, amt * uTilt);
    // 미니어처 느낌: 채도 · 대비를 아주 조금
    float g = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(g), col, 1.0 + 0.10 * uTilt);
    col = (col - 0.5) * (1.0 + 0.04 * uTilt) + 0.5;
  }
  if (uBloom > 0.0) col += texture2D(tBloom, vUv).rgb * uBloom;
  if (uLight > 0.0) {
    // 시간대 색감: 어두운 곳은 uShadow 쪽, 밝은 곳은 uHigh 쪽으로 물들임 (스플릿 톤)
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 graded = col * mix(uShadow, uHigh, smoothstep(0.05, 0.75, l));
    float g = dot(graded, vec3(0.2126, 0.7152, 0.0722));
    graded = mix(vec3(g), graded, uSat);
    graded = (graded - 0.18) * uContrast + 0.18;
    // 햇살 줄기: 비스듬한 부드러운 띠가 천천히 흔들림 (화면 위쪽일수록 진하게)
    float axis = dot(vUv, normalize(vec2(uRayDir, 1.0)));
    float band = 0.5 + 0.5 * sin(axis * 26.0 + uTime * 0.35) * sin(axis * 9.0 - uTime * 0.21 + 1.7);
    float rays = pow(band, 6.0) * smoothstep(0.15, 1.0, vUv.y) * uRays;
    graded += uRayColor * rays * (1.0 - l * 0.6);
    // 밤 · 동굴: 가장자리를 어둡게 해 불빛이 돋보이게
    vec2 q = vUv - 0.5;
    graded *= 1.0 - uVignette * smoothstep(0.25, 0.75, dot(q, q) * 2.2);
    col = mix(col, graded, uLight);
  }
  if (uBlind > 0.5 && uBlind < 1.5) {
    // 어둠의 동굴 탈출 미로: 코앞(~2.5칸)만 은은히 보이고 나머지는 칠흑
    vec2 d = (vUv - uPlayerUv) * vec2(uAspect, 1.0);
    float dist = length(d);
    float mask = smoothstep(0.09, 0.22, dist);
    col = mix(col, vec3(0.008, 0.006, 0.015), mask * 0.985);
  } else if (uBlind >= 1.5) {
    // 안개 숲의 미로: 캐릭터 주변 외곽을 짙은 숲 안개가 소용돌이치며 감쌈
    vec2 d = (vUv - uPlayerUv) * vec2(uAspect, 1.0);
    float dist = length(d);
    float swirl = 0.04 * sin(vUv.x * 16.0 + uTime * 0.7) * cos(vUv.y * 14.0 - uTime * 0.5);
    float fogAmt = smoothstep(0.14, 0.40, dist + swirl);
    vec3 mistCol = vec3(0.76, 0.87, 0.81);
    col = mix(col, mistCol, fogAmt * 0.88);
  }
  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <colorspace_fragment>
}`;

export class PostFx {
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private rtScene: THREE.WebGLRenderTarget;
  private rtHalfA: THREE.WebGLRenderTarget; private rtHalfB: THREE.WebGLRenderTarget;
  private rtQA: THREE.WebGLRenderTarget; private rtQB: THREE.WebGLRenderTarget;
  private blur: THREE.ShaderMaterial; private bright: THREE.ShaderMaterial; private comp: THREE.ShaderMaterial;
  private w = 0; private h = 0;
  /** 밤 · 동굴처럼 어두울수록 블룸을 조금 더 (0~1) */
  dark = 0;
  /** 초점 띠의 화면 높이 (0 = 아래, 1 = 위) */
  focus = 0.47;
  /** 시간대 색감 · 햇살 줄기 · 가장자리 어둡게 (Stage3D 가 시간 · 날씨로 채움) */
  grade = { shadow: new THREE.Color(1, 1, 1), high: new THREE.Color(1, 1, 1), sat: 1, contrast: 1, vignette: 0, rays: 0, rayColor: new THREE.Color(1, 0.9, 0.7), rayDir: 0.6 };
  time = 0;
  /** 0 = 일반, 1 = 칠흑 어둠 미로(코앞만 보임), 2 = 짙은 숲 안개 미로 */
  blind = 0;
  playerUv = new THREE.Vector2(0.5, 0.5);

  constructor() {
    const opt = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rtScene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.rtHalfA = new THREE.WebGLRenderTarget(1, 1, opt); this.rtHalfB = new THREE.WebGLRenderTarget(1, 1, opt);
    this.rtQA = new THREE.WebGLRenderTarget(1, 1, opt); this.rtQB = new THREE.WebGLRenderTarget(1, 1, opt);
    const mk = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.blur = mk(BLUR, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.bright = mk(BRIGHT, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0.72 } });
    this.comp = mk(COMPOSITE, {
      tScene: { value: this.rtScene.texture }, tSoft: { value: this.rtHalfA.texture }, tBloom: { value: this.rtQA.texture },
      uTilt: { value: 1 }, uBloom: { value: 0.6 }, uFocus: { value: 0.47 }, uBand: { value: 0.13 },
      uLight: { value: 0 }, uShadow: { value: new THREE.Color(1, 1, 1) }, uHigh: { value: new THREE.Color(1, 1, 1) }, uSat: { value: 1 }, uContrast: { value: 1 },
      uVignette: { value: 0 }, uRays: { value: 0 }, uRayColor: { value: new THREE.Color(1, 0.9, 0.7) }, uRayDir: { value: 0.6 }, uTime: { value: 0 },
      uBlind: { value: 0 }, uPlayerUv: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1.77 },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.comp);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  get active() { return gfx.tilt || gfx.bloom || gfx.light || this.blind > 0; }

  private size(r: THREE.WebGLRenderer) {
    const v = r.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(1, v.x), h = Math.max(1, v.y);
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.rtScene.setSize(w, h);
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    this.rtHalfA.setSize(hw, hh); this.rtHalfB.setSize(hw, hh);
    this.rtQA.setSize(qw, qh); this.rtQB.setSize(qw, qh);
  }
  private pass(r: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, out: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    r.setRenderTarget(out);
    r.render(this.scene, this.cam);
  }
  private blurInto(r: THREE.WebGLRenderer, src: THREE.WebGLRenderTarget, tmp: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, spread: number) {
    const w = dst.width, h = dst.height;
    this.blur.uniforms.tSrc.value = src.texture; this.blur.uniforms.uDir.value.set(spread / w, 0); this.pass(r, this.blur, tmp);
    this.blur.uniforms.tSrc.value = tmp.texture; this.blur.uniforms.uDir.value.set(0, spread / h); this.pass(r, this.blur, dst);
  }

  /** 장면을 후처리해서 화면에 그림 (둘 다 꺼져 있으면 그냥 그림) */
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    if (!this.active) { r.setRenderTarget(null); r.render(scene, camera); return; }
    this.size(r);
    const prevAuto = r.autoClear;
    r.setRenderTarget(this.rtScene);
    r.render(scene, camera);
    r.autoClear = true;
    if (gfx.tilt) {
      // 1/2 해상도로 두 번 흐림 → 넓고 부드러운 초점 흐림
      this.blurInto(r, this.rtScene, this.rtHalfB, this.rtHalfA, 1.6);
      this.blurInto(r, this.rtHalfA, this.rtHalfB, this.rtHalfA, 2.4);
    }
    if (gfx.bloom) {
      this.bright.uniforms.tSrc.value = this.rtScene.texture;
      this.bright.uniforms.uTexel.value.set(1 / this.w, 1 / this.h);
      this.bright.uniforms.uThreshold.value = 0.86 - this.dark * 0.36;   // 낮엔 아주 밝은 곳만 · 밤엔 불빛이 잘 번지게
      this.pass(r, this.bright, this.rtQA);
      this.blurInto(r, this.rtQA, this.rtQB, this.rtQA, 1.5);
      this.blurInto(r, this.rtQA, this.rtQB, this.rtQA, 3.0);
    }
    const u = this.comp.uniforms;
    u.uTilt.value = gfx.tilt ? 1 : 0;
    u.uBloom.value = gfx.bloom ? 0.32 + this.dark * 0.6 : 0;
    u.uFocus.value = this.focus;
    const gr = this.grade;
    u.uLight.value = gfx.light ? 1 : 0;
    u.uShadow.value.copy(gr.shadow); u.uHigh.value.copy(gr.high); u.uRayColor.value.copy(gr.rayColor);
    u.uSat.value = gr.sat; u.uContrast.value = gr.contrast; u.uVignette.value = gr.vignette; u.uRays.value = gr.rays; u.uRayDir.value = gr.rayDir; u.uTime.value = this.time;
    u.uBlind.value = this.blind;
    u.uPlayerUv.value.copy(this.playerUv);
    u.uAspect.value = this.h > 0 ? this.w / this.h : 1.77;
    this.pass(r, this.comp, null);
    r.autoClear = prevAuto;
  }

  dispose() {
    for (const t of [this.rtScene, this.rtHalfA, this.rtHalfB, this.rtQA, this.rtQB]) t.dispose();
    for (const m of [this.blur, this.bright, this.comp]) m.dispose();
    this.quad.geometry.dispose();
  }
}
