#!/usr/bin/env node
// 실내 맵 하나만 다시 만들기 (충돌 · 기믹 JSON + 방 배경 그림)
//   실행: node tools/map/build-room.mjs in_gym [--check]
//   --check: 파일은 그대로 두고, 지금 코드로 만든 결과가 저장된 파일과 같은지만 확인
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildInterior } from './interiors.mjs';
import { buildRoom, ROOMS } from '../art/interior.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ASSETS = join(HERE, '../../client/public/assets');
const id = process.argv[2];
if (!id || !ROOMS[id]) { console.error(`방 id 를 주세요: ${Object.keys(ROOMS).join(', ')}`); process.exit(1); }
const check = process.argv.includes('--check');
const mapPath = join(ASSETS, 'maps', `${id}.json`);
if (check) {
  const tmp = join(HERE, `.tmp_${id}.json`);
  buildInterior(id).write(tmp);
  const same = readFileSync(tmp, 'utf8') === readFileSync(mapPath, 'utf8');
  console.log(same ? `✓ ${id}.json 이 지금 코드와 같아요` : `✗ ${id}.json 이 지금 코드와 달라요`);
  (await import('node:fs')).unlinkSync(tmp);
  process.exit(same ? 0 : 1);
}
buildInterior(id).write(mapPath);
buildRoom(ROOMS[id]).save(join(ASSETS, 'interiors', `${id}.png`));
console.log(`✓ ${id} 맵 · 배경 다시 만듦`);
