import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const TRAILER_DIR = path.join(ROOT, 'trailer');
const ASSETS_DIR = path.join(TRAILER_DIR, 'assets');

const WORK = process.env.TRAILER_WORK_DIR
  ? path.resolve(process.env.TRAILER_WORK_DIR)
  : path.resolve('C:/Users/VR26/.gemini/antigravity/brain/ee8757e4-7ab9-461c-ae3d-c9ff05695c17/scratch/trailer_v3_edit');
const CLIPS_DIR = path.join(WORK, 'clips');
const QA_DIR = path.join(WORK, 'qa');
fs.mkdirSync(QA_DIR, { recursive: true });

const OUT_WEB = path.join(TRAILER_DIR, 'lumi-stella-trailer-web.mp4');
const ORIG_BACKUP = path.join(WORK, 'orig_lumi_stella_trailer_v3_web.mp4');

if (!fs.existsSync(ORIG_BACKUP)) {
  console.log('Backing up original trailer to:', ORIG_BACKUP);
  fs.copyFileSync(OUT_WEB, ORIG_BACKUP);
}

const CLIP_COLD = path.join(CLIPS_DIR, 's00a_coldopen.mp4');
const CLIP_LAB_RAW = path.join(CLIPS_DIR, 'v3_01_pick_starter.mp4');
const CLIP_EVO1 = path.join(CLIPS_DIR, 'evo1_saerok_to_saerok2.mp4');
const CLIP_CROWN_RAW = path.join(CLIPS_DIR, 'v3_07_new_crown_city.mp4');
const CLIP_FROST_RAW = path.join(CLIPS_DIR, 'v3_11_new_frost_storm.mp4');
const CLIP_MID = path.join(CLIPS_DIR, 's14_thunder_sil.mp4');
const CLIP_MAZE_RAW = path.join(CLIPS_DIR, 'v3_13_star_maze.mp4');
const CLIP_DEEP_RAW = path.join(CLIPS_DIR, 'v3_14_coronet_deep.mp4');
const CLIP_EVO2 = path.join(CLIPS_DIR, 'evo2_saerok2_to_saerok3.mp4');
const CLIP_ALTAR_RAW = path.join(CLIPS_DIR, 'v3_15_altar_encounter.mp4');
const CLIP_HOUSE_RAW = path.join(CLIPS_DIR, 'v3_16_enter_house.mp4');

const MUSIC = path.join(WORK, 'botw_track03_erhu_brass.wav');
const SFX_COLDOPEN = path.join(ASSETS_DIR, 'sfx_coldopen_tension.wav');
const SFX_THUNDER_1 = path.join(ASSETS_DIR, 'sfx_thunder_1.wav');
const SFX_DARK_IMPACT = path.join(ASSETS_DIR, 'sfx_dark_impact.wav');
const NIGHT_ILLUST = path.join(ASSETS_DIR, 'cutscene_4_title_bg.jpg');
const TITLE_LOGO_EN = path.join(ASSETS_DIR, 'title_logo_en.png');

for (const req of [
  ORIG_BACKUP, CLIP_COLD, CLIP_LAB_RAW, CLIP_EVO1, CLIP_CROWN_RAW, CLIP_FROST_RAW,
  CLIP_MID, CLIP_MAZE_RAW, CLIP_DEEP_RAW, CLIP_EVO2, CLIP_ALTAR_RAW, CLIP_HOUSE_RAW,
  MUSIC, SFX_COLDOPEN, SFX_THUNDER_1, SFX_DARK_IMPACT, NIGHT_ILLUST, TITLE_LOGO_EN,
]) {
  if (!fs.existsSync(req)) throw new Error(`Missing required file: ${req}`);
}

function ff(args, label) {
  console.log(`\n[FFMPEG] ${label}`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'warning', ...args], { stdio: 'inherit' });
}

// 1) Rolling dark storm-cloud fog overlay PNG (3840x1080 RGBA) for dungeon & altar scenes
const CLOUD_PNG = path.join(WORK, 'dark_cloud_fog.png');
if (!fs.existsSync(CLOUD_PNG)) {
  ff([
    '-f', 'lavfi', '-i', 'nullsrc=s=3840x1080,format=rgba,geq=r=14:g=20:b=38:a=\'if(lt(Y,340), 175*(1-Y/340), if(gt(Y,740), 185*((Y-740)/340), 28))\'',
    '-f', 'lavfi', '-i', 'color=c=#182442:s=480x135,noise=alls=80:allf=t,gblur=sigma=12,scale=3840:1080:flags=bicubic,format=rgba',
    '-filter_complex',
    '[1:v]format=gray,curves=m=\'0/0 0.45/0.12 0.72/0.62 1/0.88\'[mask];'
    + '[0:v][mask]alphamerge,format=rgba,colorchannelmixer=aa=0.62[out]',
    '-map', '[out]', '-frames:v', '1', '-update', '1', CLOUD_PNG,
  ], 'Generate dark storm-cloud fog overlay PNG');
}

// 2) Extract untouched pure parts from original V3 backup
const PART_WAKE_SUN = path.join(WORK, 'part_wake_sun.mp4');
const PART_FARM_MAPLE = path.join(WORK, 'part_farm_maple.mp4');
const PART_HARBOR_SPIRE = path.join(WORK, 'part_harbor_spire.mp4');
const PART_CLIMAX_BLACK = path.join(WORK, 'part_climax_black.mp4');

if (!fs.existsSync(PART_WAKE_SUN)) {
  ff(['-i', ORIG_BACKUP, '-vf', 'trim=4.916:13.016,setpts=PTS-STARTPTS,fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-an', PART_WAKE_SUN], 'Extract wakeup + sunrise (8.10s)');
}
if (!fs.existsSync(PART_FARM_MAPLE)) {
  ff(['-i', ORIG_BACKUP, '-vf', 'trim=19.266:42.066,setpts=PTS-STARTPTS,fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-an', PART_FARM_MAPLE], 'Extract Stage 1 farm -> maple bike (22.80s)');
}
if (!fs.existsSync(PART_HARBOR_SPIRE)) {
  ff(['-i', ORIG_BACKUP, '-vf', 'trim=48.316:64.566,setpts=PTS-STARTPTS,fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-an', PART_HARBOR_SPIRE], 'Extract harbor -> ocean_shrine -> gym -> spire (16.25s)');
}
if (!fs.existsSync(PART_CLIMAX_BLACK)) {
  ff(['-i', ORIG_BACKUP, '-vf', 'trim=95.766:102.582,setpts=PTS-STARTPTS,fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-an', PART_CLIMAX_BLACK], 'Extract anime altar climax + blackout (6.82s)');
}

// 3) Prep newly captured 3D clips with consistent 1920x1080 crop & cinema grade
function prepCrop(src, dst, dur, extraVf, label, padEnd = 0) {
  const pad = padEnd > 0 ? `,tpad=stop_duration=${padEnd.toFixed(3)}:stop_mode=clone` : '';
  ff([
    '-i', src,
    '-vf', `trim=0:${dur.toFixed(3)},setpts=PTS-STARTPTS,scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080,${extraVf}${pad},format=yuv420p`,
    '-t', (dur + padEnd).toFixed(3),
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-r', '30', '-an',
    dst,
  ], label);
}

function prepCloud(src, dst, dur, speedPx, label) {
  ff([
    '-i', src,
    '-loop', '1', '-i', CLOUD_PNG,
    '-filter_complex',
    `[0:v]trim=0:${dur.toFixed(3)},setpts=PTS-STARTPTS,scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080,eq=contrast=1.08:brightness=-0.02:saturation=0.96[base];`
    + `[1:v]trim=0:${dur.toFixed(3)},setpts=PTS-STARTPTS,format=rgba[cld];`
    + `[base][cld]overlay=x='-mod(t*${speedPx},1920)':y='0':shortest=1,vignette=PI/5.2,format=yuv420p[out]`,
    '-map', '[out]',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-r', '30', '-an',
    dst,
  ], label);
}

const SEG_LAB = path.join(WORK, 's02_starter_fx.mp4');
if (!fs.existsSync(SEG_LAB)) {
  ff([
    '-i', CLIP_LAB_RAW,
    '-vf', 'trim=0:6.250,setpts=PTS-STARTPTS,scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080,eq=contrast=1.04:saturation=1.06,vignette=PI/8,tpad=start_duration=0.45:start_mode=clone:stop_duration=0.45:stop_mode=clone,format=yuv420p',
    '-t', '7.150', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-r', '30', '-an', SEG_LAB,
  ], 'Prep Lab Starter Selection (7.15s)');
}

const SEG_CROWN = path.join(WORK, 's08_crown_evo2.mp4');
prepCrop(CLIP_CROWN_RAW, SEG_CROWN, 4.150, 'eq=contrast=1.06:saturation=1.06,vignette=PI/7', 'Prep Stage 2 Crown City (4.40s)', 0.250);

const SEG_FROST = path.join(WORK, 's13_frost_evo2.mp4');
prepCrop(CLIP_FROST_RAW, SEG_FROST, 3.300, 'eq=contrast=1.10:saturation=0.95,vignette=PI/5.5', 'Prep Stage 2 Frost Storm (3.30s)');

const SEG_MAZE = path.join(WORK, 's15_maze_evo2.mp4');
prepCloud(CLIP_MAZE_RAW, SEG_MAZE, 5.650, 125, 'Prep Stage 2 Star Maze + dark fog (5.65s)');

const SEG_DEEP = path.join(WORK, 's16_deep_evo2.mp4');
prepCloud(CLIP_DEEP_RAW, SEG_DEEP, 5.250, 145, 'Prep Stage 2 Coronet Deep + dark fog (5.25s)');

const SEG_ALTAR = path.join(WORK, 's17_altar_evo3.mp4');
prepCloud(CLIP_ALTAR_RAW, SEG_ALTAR, 9.750, 150, 'Prep Stage 3 숲왕록 Star Altar vs Dot Byeolmuri (9.75s)');

const SEG_HOUSE = path.join(WORK, 's20_house_evo3.mp4');
prepCrop(CLIP_HOUSE_RAW, SEG_HOUSE, 6.000, 'eq=contrast=1.04:saturation=1.06,vignette=PI/6.5', 'Prep Stage 3 숲왕록 Natural-Light House Entrance (6.00s)');

const SEG_FINALE = path.join(WORK, 's21_night_logo.mp4');
if (!fs.existsSync(SEG_FINALE)) {
  const finaleFrames = Math.round(9.668 * 30);
  ff([
    '-loop', '1', '-i', NIGHT_ILLUST, '-loop', '1', '-i', TITLE_LOGO_EN,
    '-filter_complex',
    `[0:v]scale=3840:2160:force_original_aspect_ratio=increase,crop=3840:2160,`
    + `zoompan=z='1.08-0.06*on/${finaleFrames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)-18*on/${finaleFrames}':d=${finaleFrames}:s=1920x1080:fps=30,`
    + `eq=contrast=1.05:saturation=1.06,vignette=PI/6.2[nightbg];`
    + `color=c=#050814:s=1920x1080:r=30:d=9.668,format=rgba,geq=r=5:g=8:b=20:a='if(lt(T,1.1),0,if(lt(T,2.4),76*(T-1.1)/1.3,76))'[veil];`
    + `[nightbg][veil]overlay=shortest=1[dimbg];`
    + `[1:v]trim=0:9.668,setpts=PTS-STARTPTS,format=rgba,fade=t=in:st=1.25:d=1.25:alpha=1,fade=t=out:st=8.05:d=1.45:alpha=1[logo];`
    + `[dimbg][logo]overlay=(W-w)/2:(H-h)/2-24:shortest=1,fade=t=out:st=8.15:d=1.50:color=black,format=yuv420p[out]`,
    '-map', '[out]', '-t', '9.668', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-r', '30', '-an', SEG_FINALE,
  ], 'Prep Starry Night Village + Centered English LUMI STELLA Logo (9.67s)');
}

// 4) Stitch ALL 16 segments with 0.000s exact music beat sync (total = 121.200s):
const segs = [
  { file: CLIP_COLD, dur: 8.750, xd: 0.034 },       // 00: 0.000 -> 8.750 (hardcut @ 8.716)
  { file: PART_WAKE_SUN, dur: 8.100, xd: 0.450 },   // 01: 8.716 -> 16.816 (fade @ 16.366)
  { file: SEG_LAB, dur: 7.150, xd: 0.450 },         // 02: 16.366 -> 23.516 (Stage 1 새록!)
  { file: PART_FARM_MAPLE, dur: 22.800, xd: 0.250 },// 03: 23.066 -> 45.866 (Stage 1 farm -> maple)
  { file: CLIP_EVO1, dur: 2.600, xd: 0.250 },       // 04: 45.616 -> 48.216 (✨ EVO 1: 새록 -> 푸름록!)
  { file: SEG_CROWN, dur: 4.400, xd: 0.250 },       // 05: 47.966 -> 52.366 (Stage 2 푸름록 in Crown City!)
  { file: PART_HARBOR_SPIRE, dur: 16.250, xd: 0.250 },// 06: 52.116 -> 68.366 (Harbor -> Spire)
  { file: SEG_FROST, dur: 3.300, xd: 0.300 },       // 07: 68.116 -> 71.416 (Stage 2 푸름록 in Frost Storm!)
  { file: CLIP_MID, dur: 6.200, xd: 0.250 },        // 08: 71.116 -> 77.316 (SINGLE Thunder @ 73.266!)
  { file: SEG_MAZE, dur: 5.650, xd: 0.250 },        // 09: 77.066 -> 82.716 (Stage 2 푸름록 in Star Maze!)
  { file: SEG_DEEP, dur: 5.250, xd: 0.250 },        // 10: 82.466 -> 87.716 (Stage 2 푸름록 in Coronet Deep!)
  { file: CLIP_EVO2, dur: 2.850, xd: 0.250 },       // 11: 87.466 -> 90.316 (✨ EVO 2: 푸름록 -> 숲왕록!)
  { file: SEG_ALTAR, dur: 9.750, xd: 0.250 },       // 12: 90.066 -> 99.816 (Stage 3 숲왕록 vs Dot Byeolmuri!)
  { file: PART_CLIMAX_BLACK, dur: 6.816, xd: 0.250 },// 13: 99.566 -> 106.382 (Blackout @ 105.532!)
  { file: SEG_HOUSE, dur: 6.000, xd: 0.600 },       // 14: 106.132 -> 112.132 (Stage 3 숲왕록 going home!)
  { file: SEG_FINALE, dur: 9.668, xd: 0 },          // 15: 111.532 -> 121.200 (Starry Night Village + Logo!)
];

const inputs = [];
const chains = [];
for (let i = 0; i < segs.length; i++) {
  inputs.push('-i', segs[i].file);
  chains.push(`[${i}:v]trim=0:${segs[i].dur.toFixed(3)},setpts=PTS-STARTPTS,fps=30,settb=AVTB,format=yuv420p[v${i}]`);
}
let timeline = 0;
let cur = '[v0]';
for (let i = 0; i < segs.length; i++) {
  console.log(`  [${String(i + 1).padStart(2, '0')}] t=${timeline.toFixed(3)}s -> ${(timeline + segs[i].dur).toFixed(3)}s | ${path.basename(segs[i].file)}`);
  if (i === segs.length - 1) { timeline += segs[i].dur; break; }
  const outL = i === segs.length - 2 ? '[vfinal]' : `[x${i}]`;
  const off = timeline + segs[i].dur - segs[i].xd;
  chains.push(`${cur}[v${i + 1}]xfade=transition=fade:duration=${segs[i].xd.toFixed(3)}:offset=${off.toFixed(3)}${outL}`);
  timeline = off;
  cur = outL;
}
console.log(`TOTAL VIDEO DURATION = ${timeline.toFixed(3)}s`);

const VIDEO_ONLY = path.join(WORK, 'v3_evo_video_only.mp4');
ff([
  ...inputs,
  '-filter_complex', chains.join(';'),
  '-map', '[vfinal]',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-r', '30', '-pix_fmt', 'yuv420p',
  VIDEO_ONLY,
], `Stitch all ${segs.length} segments (121.20s @ 30fps CFR)`);

// 5) Remix Master Audio cleanly from lossless Track #3 WAV
const AUDIO_MASTER = path.join(WORK, 'v3_edited_audio_master.wav');
ff([
  '-i', SFX_COLDOPEN,
  '-i', MUSIC,
  '-i', SFX_THUNDER_1,
  '-i', SFX_DARK_IMPACT,
  '-filter_complex',
  `[0:a]atrim=0:12.2,asetpts=PTS-STARTPTS,volume=0.92,apad=whole_dur=${timeline.toFixed(3)}[cold];`
  + `[1:a]asplit=2[m_main][m_reprise];`
  + `[m_main]atrim=0:97.20,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.45,afade=t=out:st=94.80:d=2.40,adelay=11600|11600,volume=1.00[bgm];`
  + `[m_reprise]atrim=2.40:17.00,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.90,afade=t=out:st=12.80:d=1.80,adelay=106300|106300,volume=1.18[piano_outro];`
  + `[2:a]adelay=73266|73266,volume=0.78[th1];`
  + `[3:a]adelay=105520|105520,volume=0.76[imp];`
  + `[cold][bgm][piano_outro][th1][imp]amix=inputs=5:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=16[aout]`,
  '-map', '[aout]', '-ar', '48000', '-ac', '2',
  AUDIO_MASTER,
], 'Remix audio (8.0s coldopen + Track #3 @ 11.6s + SINGLE thunder @ 73.27s + dark impact @ 105.52s)');

// 6) Final Mux -> trailer/lumi-stella-trailer-web.mp4
ff([
  '-i', VIDEO_ONLY,
  '-i', AUDIO_MASTER,
  '-map', '0:v', '-map', '1:a',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-maxrate', '4800k', '-bufsize', '9600k', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '160k', '-ar', '48000',
  '-movflags', '+faststart', '-shortest',
  OUT_WEB,
], 'Encode final evolution-arc trailer/lumi-stella-trailer-web.mp4');

// 7) Update visual QA sheets & assets
ff([
  '-i', OUT_WEB,
  '-vf', `fps=20/${timeline.toFixed(1)},scale=480:270,tile=5x4`,
  '-frames:v', '1', '-update', '1', path.join(ASSETS_DIR, 'storyboard_v3_20.png'),
], 'Update storyboard_v3_20.png');

ff(['-ss', '116.50', '-i', OUT_WEB, '-frames:v', '1', '-update', '1', path.join(ASSETS_DIR, 'finale_logo_v3.png')], 'Update finale_logo_v3.png');

// 6-panel key highlights: Coldopen | Lab Stage 1 | Evo 1 -> Stage 2 | Evo 2 -> Stage 3 | Stage 3 vs Dot Byeolmuri | Night Logo Finale
const khTimes = ['8.07', '20.02', '47.70', '89.70', '96.50', '116.50'];
const khImgs = khTimes.map((ts, i) => {
  const p = path.join(QA_DIR, `kh4_${i}.jpg`);
  ff(['-ss', ts, '-i', OUT_WEB, '-frames:v', '1', '-update', '1', p], `Key highlight ${i + 1} @ ${ts}s`);
  return p;
});
ff([
  ...khImgs.flatMap((p) => ['-i', p]),
  '-filter_complex', '[0][1][2]hstack=inputs=3[r0];[3][4][5]hstack=inputs=3[r1];[r0][r1]vstack=inputs=2,scale=1920:-1',
  '-frames:v', '1', '-update', '1', path.join(ASSETS_DIR, 'key_highlights_v3.png'),
], 'Update key_highlights_v3.png');

// Dedicated 8-panel Evolution Arc QA sheet!
const evoTimes = ['20.05', '47.65', '49.80', '69.80', '89.65', '95.80', '108.80', '116.50'];
const evoImgs = evoTimes.map((ts, i) => {
  const p = path.join(QA_DIR, `evoqa_${i}.jpg`);
  ff(['-ss', ts, '-i', OUT_WEB, '-frames:v', '1', '-update', '1', p], `Evo QA @ ${ts}s`);
  return p;
});
ff([
  ...evoImgs.flatMap((p) => ['-i', p]),
  '-filter_complex', '[0][1][2][3]hstack=inputs=4[r0];[4][5][6][7]hstack=inputs=4[r1];[r0][r1]vstack=inputs=2,scale=1920:-1',
  '-frames:v', '1', '-update', '1', path.join(QA_DIR, 'qa_evo_arc_sheet.png'),
], 'Build Evolution Arc 8-panel QA verification sheet');

const szMB = (fs.statSync(OUT_WEB).size / 1024 / 1024).toFixed(2);
console.log(`\n=== EVOLUTION-ARC TRAILER COMPLETE: ${OUT_WEB} (${szMB} MB) ===`);
