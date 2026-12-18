// 부화장 그림만 다시 만들기 (전체 gen:art 없이): node tools/art/gen-hatchery.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildHatchery, buildHatcheryLot } from './objects.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../client/public/assets');
const mp = join(ROOT, 'manifest.json');
const manifest = JSON.parse(readFileSync(mp, 'utf8'));
function footY(img) { for (let y = img.h - 1; y >= 0; y--) for (let x = 0; x < img.w; x++) if (img.alpha(x, y) > 0) return y + 1; return img.h; }
for (const [key, img] of [['hatchery_house', buildHatchery()], ['hatchery_lot', buildHatcheryLot()]]) {
  const path = `objects/${key}.png`;
  img.save(join(ROOT, path));
  manifest.images[key] = { path: `assets/${path}`, w: img.w, h: img.h, originY: footY(img) / img.h };
}
writeFileSync(mp, JSON.stringify(manifest, null, 2) + '\n');
console.log('ok', JSON.stringify(manifest.images.hatchery_house), JSON.stringify(manifest.images.hatchery_lot));
