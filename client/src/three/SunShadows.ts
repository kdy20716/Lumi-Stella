// 해 방향 그림자: 나무 · 사람 · 표지판 같은 세로 도트 판(빌보드)마다 같은 그림을 검게 눕혀 땅에 드리움
//   아침엔 서쪽으로 길게 → 한낮엔 짧게 → 저녁엔 동쪽으로 길게, 밤 · 비 · 실내 · 동굴엔 흐려지거나 사라짐
//   그림자는 원래 판의 텍스처를 그대로 써서 걷기 · 흔들림 애니메이션도 따라감
import * as THREE from 'three';

interface Pair { src: THREE.Mesh; sh: THREE.Mesh; mat: THREE.MeshBasicMaterial }

/** 그림자를 드리울 만큼 큰 판인지 (풀 · 꽃 같은 작은 장식은 빼고) */
const MIN_HEIGHT = 1.15;   // 타일 단위 (약 18px)

export class SunShadows {
  private pairs = new Map<THREE.Mesh, Pair>();
  private lastCount = -1;
  private frame = 0;
  constructor(private scene: THREE.Scene) {}

  private scan() {
    const seen = new Set<THREE.Mesh>();
    for (const o of this.scene.children) {
      const m = o as THREE.Mesh;
      const bb = m.userData?.billboard as { h: number } | undefined;
      if (!m.isMesh || !bb || bb.h < MIN_HEIGHT || m.userData.noSunShadow) continue;
      seen.add(m);
      if (this.pairs.has(m)) continue;
      const srcMat = m.material as THREE.MeshBasicMaterial;
      const mat = new THREE.MeshBasicMaterial({
        map: srcMat.map, color: 0x000000, transparent: true, opacity: 0, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide,
      });
      mat.userData = { noTint: true };
      const sh = new THREE.Mesh(m.geometry, mat);
      sh.rotation.order = 'YXZ';
      sh.renderOrder = -1;
      sh.userData.noSunShadow = true;
      this.scene.add(sh);
      this.pairs.set(m, { src: m, sh, mat });
    }
    for (const [m, p] of this.pairs) if (!seen.has(m)) this.drop(p);
  }
  private drop(p: Pair) {
    p.sh.removeFromParent();
    p.mat.dispose();
    this.pairs.delete(p.src);
  }

  /**
   * @param dir 그림자가 뻗는 땅 위 방향 (x = 동쪽 +, z = 화면 아래쪽 +)
   * @param len 물체 키에 대한 그림자 길이 비율
   * @param opacity 0 이면 그림자 없음
   */
  update(dir: { x: number; z: number }, len: number, opacity: number) {
    // 판이 생기거나 사라졌을 때, 그리고 가끔 다시 훑음
    if (this.scene.children.length !== this.lastCount || ++this.frame % 90 === 0) {
      this.lastCount = this.scene.children.length;
      this.scan();
      this.lastCount = this.scene.children.length;
    }
    const yaw = Math.atan2(-dir.x, -dir.z);
    for (const p of this.pairs.values()) {
      const { src, sh, mat } = p;
      if (!src.parent) { this.drop(p); continue; }
      const srcMat = src.material as THREE.MeshBasicMaterial;
      if (mat.map !== srcMat.map) { mat.map = srcMat.map; mat.needsUpdate = true; }
      const on = opacity > 0.01 && src.visible && (srcMat.opacity ?? 1) > 0.3;
      sh.visible = on;
      if (!on) continue;
      mat.opacity = opacity;
      sh.position.set(src.position.x, src.position.y + 0.07, src.position.z);   // 땅 높낮이에 묻히지 않게 살짝 띄움
      sh.rotation.set(-Math.PI / 2, yaw, 0);
      sh.scale.set(src.scale.x, len * src.scale.y, 1);
    }
  }

  dispose() { for (const p of [...this.pairs.values()]) this.drop(p); }
}
