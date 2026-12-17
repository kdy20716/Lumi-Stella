// Trailer V4 Master Assembler — Outputs BOTH:
//   1) trailer/lumi-stella-trailer-4k.mp4  (True Native 4K 3840x2160, 30.000fps CFR, high-bitrate CRF 18)
//   2) trailer/lumi-stella-trailer-web.mp4 (Crisp 1080p 1920x1080 downscaled from 4K master, <75 MB for GitHub/Web)
//   + QA storyboard & highlights sheets in trailer/assets/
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
  : path.resolve('C:/Users/kdy02/.gemini/antigravity/brain/8bac0a78-ccc2-48e0-98b6-337fa0da288c/scratch/trailer_v4');
const CLIPS_4K = path.join(WORK, 'clips_4k');
const CLIPS_SPEC = path.join(WORK, 'clips'); // storm & evo 4K clips
const SEG_DIR = path.join(WORK, 'seg_v4_4k');
const QA_DIR = path.join(WORK, 'qa_v4');
fs.mkdirSync(SEG_DIR, { recursive: true });
fs.mkdirSync(QA_DIR, { recursive: true });

const MUSIC = path.resolve('C:/Users/kdy02/.gemini/antigravity/brain/8bb878eb-0e78-4aab-85b3-17f019843716/scratch/trailer/botw_track03_erhu_brass.wav');
const SFX_COLDOPEN = path.join(ASSETS_DIR, 'sfx_coldopen_tension.wav');
const SFX_THUNDER_1 = path.join(ASSETS_DIR, 'sfx_thunder_1.wav');
const SFX_DARK_IMPACT = path.join(ASSETS_DIR, 'sfx_dark_impact.wav');

const CUT_SUNRISE = path.join(ASSETS_DIR, 'cutscene_1_sunrise_farm.jpg');
const CUT_HARBOR = path.join(ASSETS_DIR, 'cutscene_2_harbor_world.jpg');
const CUT_ALTAR = path.join(ASSETS_DIR, 'cutscene_3_star_altar.jpg');
const CUT_NIGHT = path.join(ASSETS_DIR, 'cutscene_4_title_bg.jpg');
const TITLE_LOGO_EN = path.join(ASSETS_DIR, 'title_logo_en.png');

const OUT_4K = path.join(TRAILER_DIR, 'lumi-stella-trailer-4k.mp4');
const OUT_WEB = path.join(TRAILER_DIR, 'lumi-stella-trailer-web.mp4');

function ff(args, label) {
  console.log(`\n[FFMPEG 4K] ${label}`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'warning', ...args], { stdio: 'inherit' });
}

// 1) Native 4K rolling dark storm-cloud fog overlay (7680x2160 RGBA) for maze/cave/altar
const CLOUD_4K_PNG = path.join(SEG_DIR, 'dark_cloud_fog_4k.png');
if (!fs.existsSync(CLOUD_4K_PNG)) {
  ff([
    '-f', 'lavfi', '-i', 'nullsrc=s=7680x2160,format=rgba,geq=r=14:g=20:b=38:a=\'if(lt(Y,640), 165*(1-Y/640), if(gt(Y,1520), 175*((Y-1520)/640), 22))\'',
    '-f', 'lavfi', '-i', 'color=c=#182442:s=480x135,noise=alls=80:allf=t,gblur=sigma=12,scale=7680:2160:flags=bicubic,format=rgba',
    '-filter_complex',
    '[1:v]format=gray,curves=m=\'0/0 0.45/0.12 0.72/0.62 1/0.88\'[mask];'
    + '[0:v][mask]alphamerge,format=rgba,colorchannelmixer=aa=0.58[out]',
    '-map', '[out]', '-frames:v', '1', '-update', '1', CLOUD_4K_PNG,
  ], 'Generate native 4K dark storm-cloud fog overlay');
}

function prep3D4K(srcPath, outName, durSec, extraVf = '') {
  const dst = path.join(SEG_DIR, `${outName}.mp4`);
  if (fs.existsSync(dst) && fs.statSync(dst).size > 20000) return dst;
  if (!fs.existsSync(srcPath)) throw new Error(`Missing 4K clip: ${srcPath}`);
  const vf = [
    `trim=0:${durSec.toFixed(3)},setpts=PTS-STARTPTS`,
    `scale=3840:2160:force_original_aspect_ratio=increase:flags=lanczos,crop=3840:2160`,
    extraVf,
    `format=yuv420p`,
  ].filter(Boolean).join(',');
  ff([
    '-i', srcPath,
    '-vf', vf,
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-r', '30', '-an',
    dst,
  ], `${outName} (4K 30fps, ${durSec.toFixed(2)}s)`);
  return dst;
}

function prepCloud4K(srcPath, outName, durSec, speedPx = 220) {
  const dst = path.join(SEG_DIR, `${outName}.mp4`);
  if (fs.existsSync(dst) && fs.statSync(dst).size > 20000) return dst;
  if (!fs.existsSync(srcPath)) throw new Error(`Missing 4K clip: ${srcPath}`);
  ff([
    '-i', srcPath,
    '-loop', '1', '-i', CLOUD_4K_PNG,
    '-filter_complex',
    `[0:v]trim=0:${durSec.toFixed(3)},setpts=PTS-STARTPTS,scale=3840:2160:flags=lanczos,eq=contrast=1.08:brightness=-0.02:saturation=0.96[base];`
    + `[1:v]trim=0:${durSec.toFixed(3)},setpts=PTS-STARTPTS,format=rgba[cld];`
    + `[base][cld]overlay=x='-mod(t*${speedPx},3840)':y='0':shortest=1,vignette=PI/5.2,format=yuv420p[out]`,
    '-map', '[out]',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-r', '30', '-an',
    dst,
  ], `${outName} (4K dungeon + rolling cloud fog, ${durSec.toFixed(2)}s)`);
  return dst;
}

function prepAnimeKB4K(imgPath, outName, durSec, zExpr, xExpr, yExpr, extraPost = '') {
  const dst = path.join(SEG_DIR, `${outName}.mp4`);
  if (fs.existsSync(dst) && fs.statSync(dst).size > 20000) return dst;
  const frames = Math.round(durSec * 30);
  const post = extraPost ? `,${extraPost}` : '';
  ff([
    '-loop', '1', '-i', imgPath,
    '-vf',
    `scale=5760:3240:force_original_aspect_ratio=increase:flags=lanczos,crop=5760:3240,`
    + `zoompan=z='${zExpr.replaceAll('{F}', String(frames))}':x='${xExpr.replaceAll('{F}', String(frames))}':y='${yExpr.replaceAll('{F}', String(frames))}':d=${frames}:s=3840x2160:fps=30,`
    + `eq=contrast=1.05:saturation=1.07,vignette=PI/7${post},format=yuv420p`,
    '-t', durSec.toFixed(3), '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-r', '30', '-an',
    dst,
  ], `${outName} (4K Ken Burns anime cutscene, ${durSec.toFixed(2)}s)`);
  return dst;
}

// Blackout breath (4K)
const segBlack = path.join(SEG_DIR, 's25_black_4k.mp4');
if (!fs.existsSync(segBlack)) {
  ff([
    '-f', 'lavfi', '-i', 'color=c=black:s=3840x2160:r=30:d=0.85',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-pix_fmt', 'yuv420p',
    segBlack,
  ], 's25_black_4k (0.85s blackout)');
}

// Starry Night Finale + 2x crisp centered English LUMI STELLA logo (4K)
const segFinale = path.join(SEG_DIR, 's27_finale_4k.mp4');
if (!fs.existsSync(segFinale)) {
  const dur = 10.118;
  const frames = Math.round(dur * 30);
  ff([
    '-loop', '1', '-i', CUT_NIGHT,
    '-loop', '1', '-i', TITLE_LOGO_EN,
    '-filter_complex',
    `[0:v]scale=5760:3240:force_original_aspect_ratio=increase:flags=lanczos,crop=5760:3240,`
    + `zoompan=z='1.08-0.06*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)-36*on/${frames}':d=${frames}:s=3840x2160:fps=30,`
    + `eq=contrast=1.05:saturation=1.06,vignette=PI/6.2[nightbg];`
    + `color=c=#050814:s=3840x2160:r=30:d=${dur.toFixed(3)},format=rgba,geq=r=5:g=8:b=20:a='if(lt(T,1.1),0,if(lt(T,2.4),76*(T-1.1)/1.3,76))'[veil];`
    + `[nightbg][veil]overlay=shortest=1[dimbg];`
    + `[1:v]scale=iw*2:ih*2:flags=lanczos,trim=0:${dur.toFixed(3)},setpts=PTS-STARTPTS,format=rgba,fade=t=in:st=1.25:d=1.25:alpha=1,fade=t=out:st=8.45:d=1.45:alpha=1[logo];`
    + `[dimbg][logo]overlay=(W-w)/2:(H-h)/2-48:shortest=1,fade=t=out:st=8.55:d=1.50:color=black,format=yuv420p[out]`,
    '-map', '[out]', '-t', dur.toFixed(3), '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-r', '30', '-an',
    segFinale,
  ], 's27_finale_4k (4K Starry Night Village + Centered English LUMI STELLA Logo)');
}

const c4 = (n) => path.join(CLIPS_4K, `${n}.mp4`);
const cs = (n) => path.join(CLIPS_SPEC, `${n}.mp4`);

// Build all 28 beat-synced 4K segments!
const segs = [
  { file: prep3D4K(cs('s00a_coldopen'), 's00_coldopen', 8.750), dur: 8.750, xd: 0.034 },
  { file: prep3D4K(c4('v4_00b_wakeup_bed'), 's01_wakeup', 3.300, 'eq=contrast=1.04:saturation=1.06,vignette=PI/8,fade=t=in:st=0:d=0.45'), dur: 3.300, xd: 0.400 },
  { file: prepAnimeKB4K(CUT_SUNRISE, 's02_sunrise', 4.800, '1.0+0.09*on/{F}', 'iw/2-(iw/zoom/2)', 'ih/2-(ih/zoom/2)-40*on/{F}'), dur: 4.800, xd: 0.400 },
  { file: prep3D4K(c4('v4_01_pick_starter'), 's03_starter', 6.100, 'eq=contrast=1.04:saturation=1.06,vignette=PI/8'), dur: 6.100, xd: 0.400 },
  { file: prep3D4K(c4('v4_02_farm_dawn'), 's04_farm_dawn', 4.800, 'eq=contrast=1.04:saturation=1.06,vignette=PI/8'), dur: 4.800, xd: 0.250 },
  { file: prep3D4K(c4('v4_03_farm_hoe_water'), 's05_hoe_water', 4.800, 'eq=contrast=1.05:saturation=1.08,vignette=PI/8'), dur: 4.800, xd: 0.250 },
  { file: prep3D4K(c4('v4_04_mine_chop'), 's06_mine_chop', 4.800, 'eq=contrast=1.05:saturation=1.08,vignette=PI/7'), dur: 4.800, xd: 0.250 },
  // ✨ NEW SCENIC 1 & 2 (Act 2 Pastel Blossom Paradise + Boutique Starlight Walk!)
  { file: prep3D4K(c4('v4_05_scenic_paradise'), 's07_paradise', 4.100, 'eq=contrast=1.05:saturation=1.10,vignette=PI/7.5'), dur: 4.100, xd: 0.250 },
  { file: prep3D4K(c4('v4_06_scenic_boutique'), 's08_boutique', 4.100, 'eq=contrast=1.05:saturation=1.09,vignette=PI/7.5'), dur: 4.100, xd: 0.250 },
  { file: prep3D4K(c4('v4_07_maple_bike'), 's09_maple_bike', 3.900, 'eq=contrast=1.05:saturation=1.10,vignette=PI/7'), dur: 3.900, xd: 0.250 },
  // ✨ EVO 1 (4K)
  { file: prep3D4K(cs('evo1_saerok_to_saerok2'), 's10_evo1', 2.600), dur: 2.600, xd: 0.250 },
  // ✨ NEW SCENIC 3 & 4 (Massive 42x28 Grand Mall + Lumina Sunset Boulevard!)
  { file: prep3D4K(c4('v4_08_scenic_megamall'), 's11_megamall', 4.100, 'eq=contrast=1.05:saturation=1.08,vignette=PI/7.5'), dur: 4.100, xd: 0.250 },
  { file: prep3D4K(c4('v4_09_scenic_lumina'), 's12_lumina', 4.100, 'eq=contrast=1.06:saturation=1.10,vignette=PI/7'), dur: 4.100, xd: 0.250 },
  { file: prep3D4K(c4('v4_10_crown_city'), 's13_crown_city', 3.500, 'eq=contrast=1.06:saturation=1.06,vignette=PI/7'), dur: 3.500, xd: 0.250 },
  // Act 3 Voyage + NEW SCENIC 5 (Dawn Lake) + Legendary Gimmicks
  { file: prepAnimeKB4K(CUT_HARBOR, 's14_harbor', 4.200, '1.08-0.06*on/{F}', 'iw*0.04+(iw*0.04)*on/{F}', 'ih/2-(ih/zoom/2)'), dur: 4.200, xd: 0.250 },
  { file: prep3D4K(c4('v4_11_scenic_dawn_lake'), 's15_dawn_lake', 3.700, 'eq=contrast=1.06:saturation=1.10,vignette=PI/7'), dur: 3.700, xd: 0.250 },
  { file: prep3D4K(c4('v4_12_ocean_shrine'), 's16_ocean', 3.700, 'eq=contrast=1.08:saturation=1.10,vignette=PI/6'), dur: 3.700, xd: 0.200 },
  { file: prep3D4K(c4('v4_13_gym_lumina'), 's17_gym', 2.900, 'eq=contrast=1.08:saturation=1.12,vignette=PI/6'), dur: 2.900, xd: 0.200 },
  { file: prep3D4K(c4('v4_14_frost_storm'), 's18_frost', 3.100, 'eq=contrast=1.10:saturation=0.95,vignette=PI/5.5'), dur: 3.100, xd: 0.250 },
  // Act 4 Climax (Single Thunderbolt -> Fixed Solid-Wall Maze & Deep Cave -> Evo 2 -> Altar -> Snap to Black!)
  { file: prep3D4K(cs('s14_thunder_sil'), 's19_thunder', 6.000), dur: 6.000, xd: 0.250 },
  { file: prepCloud4K(c4('v4_15_star_maze'), 's20_maze', 4.400, 220), dur: 4.400, xd: 0.250 },
  { file: prepCloud4K(c4('v4_16_coronet_deep'), 's21_deep', 4.100, 250), dur: 4.100, xd: 0.250 },
  { file: prep3D4K(cs('evo2_saerok2_to_saerok3'), 's22_evo2', 2.850), dur: 2.850, xd: 0.250 },
  { file: prepCloud4K(c4('v4_17_altar_encounter'), 's23_altar', 7.800, 260), dur: 7.800, xd: 0.250 },
  {
    file: prepAnimeKB4K(
      CUT_ALTAR, 's24_altar_climax', 5.300,
      '1.0+0.16*on/{F}', 'iw/2-(iw/zoom/2)+60*on/{F}', 'ih/2-(ih/zoom/2)-45*on/{F}',
      'fade=t=out:st=5.18:d=0.12:color=black',
    ),
    dur: 5.300, xd: 0.034,
  },
  // Act 5 Homecoming & Centered English LUMI STELLA Finale
  { file: segBlack, dur: 0.850, xd: 0.250 },
  { file: prep3D4K(c4('v4_18_enter_house'), 's26_house', 5.400, 'eq=contrast=1.04:saturation=1.06,vignette=PI/6.5'), dur: 5.400, xd: 0.500 },
  { file: segFinale, dur: 10.118, xd: 0 },
];

// Stitch in 2 hierarchical batches (14 + 14 -> 2) so FFmpeg stays super light on RAM at 4K!
function stitchBatch(list, outFile, label) {
  const inputs = [];
  const chains = [];
  for (let i = 0; i < list.length; i++) {
    inputs.push('-i', list[i].file);
    chains.push(`[${i}:v]trim=0:${list[i].dur.toFixed(3)},setpts=PTS-STARTPTS,fps=30,settb=AVTB,format=yuv420p[v${i}]`);
  }
  let tl = 0;
  let cur = '[v0]';
  for (let i = 0; i < list.length; i++) {
    if (i === list.length - 1) { tl += list[i].dur; break; }
    const outL = i === list.length - 2 ? '[vout]' : `[x${i}]`;
    const off = tl + list[i].dur - list[i].xd;
    chains.push(`${cur}[v${i + 1}]xfade=transition=fade:duration=${list[i].xd.toFixed(3)}:offset=${off.toFixed(3)}${outL}`);
    tl = off;
    cur = outL;
  }
  if (fs.existsSync(outFile) && fs.statSync(outFile).size > 20000) {
    console.log(`[CACHED] ${label} (${tl.toFixed(3)}s)`);
    return tl;
  }
  ff([
    ...inputs,
    '-filter_complex', chains.join(';'),
    '-map', '[vout]',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-r', '30', '-pix_fmt', 'yuv420p',
    outFile,
  ], `${label} (${tl.toFixed(3)}s @ 4K 30fps)`);
  return tl;
}

// Compute exact global timeline & thunder/blackout timestamps
let tlCheck = 0;
let thunderAt = 78.5;
let blackoutAt = 105.6;
console.log('\n=== TRAILER V4 NATIVE 4K MASTER TIMELINE ===');
for (let i = 0; i < segs.length; i++) {
  const base = path.basename(segs[i].file);
  console.log(`  [${String(i + 1).padStart(2, '0')}] t=${tlCheck.toFixed(3)}s -> ${(tlCheck + segs[i].dur).toFixed(3)}s | ${base}`);
  if (base.includes('s19_thunder')) thunderAt = tlCheck + 2.15;
  if (base.includes('s25_black')) blackoutAt = tlCheck;
  if (i < segs.length - 1) tlCheck = tlCheck + segs[i].dur - segs[i].xd;
  else tlCheck += segs[i].dur;
}
console.log(`TOTAL DURATION = ${tlCheck.toFixed(3)}s | Thunder bolt = ${thunderAt.toFixed(3)}s | Blackout = ${blackoutAt.toFixed(3)}s`);

const PART_A = path.join(SEG_DIR, 'v4_part_a_4k.mp4');
const PART_B = path.join(SEG_DIR, 'v4_part_b_4k.mp4');
const durA = stitchBatch(segs.slice(0, 14), PART_A, 'Stitch Part A (clips 1-14)');
const durB = stitchBatch(segs.slice(14), PART_B, 'Stitch Part B (clips 15-28)');

const VIDEO_4K = path.join(SEG_DIR, 'v4_video_only_4k.mp4');
const joinXd = segs[13].xd;
const joinOff = durA - joinXd;
ff([
  '-i', PART_A,
  '-i', PART_B,
  '-filter_complex',
  `[0:v]fps=30,settb=AVTB,format=yuv420p[a];[1:v]fps=30,settb=AVTB,format=yuv420p[b];[a][b]xfade=transition=fade:duration=${joinXd.toFixed(3)}:offset=${joinOff.toFixed(3)}[vfinal]`,
  '-map', '[vfinal]',
  '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-r', '30', '-pix_fmt', 'yuv420p',
  VIDEO_4K,
], `Join Part A + Part B -> 4K Video Master (${(joinOff + durB).toFixed(3)}s)`);

// Mix Master Audio (exact beat alignment!)
const totalDur = joinOff + durB;
const thunderMs = Math.round(thunderAt * 1000);
const impactMs = Math.round((blackoutAt - 0.08) * 1000);
const pianoMs = Math.round((blackoutAt + 0.65) * 1000);
const AUDIO_MASTER = path.join(SEG_DIR, 'v4_audio_master.wav');
ff([
  '-i', SFX_COLDOPEN,
  '-i', MUSIC,
  '-i', SFX_THUNDER_1,
  '-i', SFX_DARK_IMPACT,
  '-filter_complex',
  `[0:a]atrim=0:12.2,asetpts=PTS-STARTPTS,volume=0.92,apad=whole_dur=${totalDur.toFixed(3)}[cold];`
  + `[1:a]asplit=2[m_main][m_reprise];`
  + `[m_main]atrim=0:97.20,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.45,afade=t=out:st=94.80:d=2.40,adelay=11600|11600,volume=1.00[bgm];`
  + `[m_reprise]atrim=2.40:17.00,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.90,afade=t=out:st=12.80:d=1.80,adelay=${pianoMs}|${pianoMs},volume=1.18[piano_outro];`
  + `[2:a]adelay=${thunderMs}|${thunderMs},volume=0.78[th1];`
  + `[3:a]adelay=${impactMs}|${impactMs},volume=0.76[imp];`
  + `[cold][bgm][piano_outro][th1][imp]amix=inputs=5:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=16[aout]`,
  '-map', '[aout]', '-ar', '48000', '-ac', '2',
  AUDIO_MASTER,
], `Mix Master Audio (BGM @ 11.6s, Thunder @ ${(thunderMs/1000).toFixed(2)}s, Impact @ ${(impactMs/1000).toFixed(2)}s)`);

// Final Output 1: TRUE 4K MASTER (3840x2160, 30.000fps CFR, crisp CRF 18!)
ff([
  '-i', VIDEO_4K,
  '-i', AUDIO_MASTER,
  '-map', '0:v', '-map', '1:a',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-maxrate', '24000k', '-bufsize', '48000k', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
  '-movflags', '+faststart', '-shortest',
  OUT_4K,
], 'Encode TRUE 4K MASTER -> trailer/lumi-stella-trailer-4k.mp4');

// Final Output 2: WEB 1080p MASTER (Lanczos downscaled from 4K master, <75 MB for GitHub!)
ff([
  '-i', VIDEO_4K,
  '-i', AUDIO_MASTER,
  '-map', '0:v', '-map', '1:a',
  '-vf', 'scale=1920:1080:flags=lanczos',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-maxrate', '4800k', '-bufsize', '9600k', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '160k', '-ar', '48000',
  '-movflags', '+faststart', '-shortest',
  OUT_WEB,
], 'Encode WEB 1080p MASTER -> trailer/lumi-stella-trailer-web.mp4');

// Generate updated Storyboard & Key Highlights QA sheets!
ff([
  '-i', OUT_4K,
  '-vf', `fps=20/${totalDur.toFixed(1)},scale=480:270,tile=5x4`,
  '-frames:v', '1', '-update', '1', path.join(ASSETS_DIR, 'storyboard_v4_20.png'),
], 'Build storyboard_v4_20.png (20-panel master sheet)');

ff(['-ss', '116.50', '-i', OUT_4K, '-vf', 'scale=1920:1080', '-frames:v', '1', '-update', '1', path.join(ASSETS_DIR, 'finale_logo_v4.png')], 'Save finale_logo_v4.png');

const khTimes = ['37.20', '41.20', '51.00', '55.00', '84.50', '116.50'];
const khImgs = khTimes.map((ts, i) => {
  const p = path.join(QA_DIR, `kh4_${i}.jpg`);
  ff(['-ss', ts, '-i', OUT_4K, '-vf', 'scale=960:540', '-frames:v', '1', '-update', '1', p], `Highlight ${i + 1} @ ${ts}s`);
  return p;
});
ff([
  ...khImgs.flatMap((p) => ['-i', p]),
  '-filter_complex', '[0][1][2]hstack=inputs=3[r0];[3][4][5]hstack=inputs=3[r1];[r0][r1]vstack=inputs=2',
  '-frames:v', '1', '-update', '1', path.join(ASSETS_DIR, 'key_highlights_v4.png'),
], 'Build key_highlights_v4.png (6-panel V4 scenic & fixed-wall showcase)');

const sz4k = (fs.statSync(OUT_4K).size / 1024 / 1024).toFixed(2);
const szWeb = (fs.statSync(OUT_WEB).size / 1024 / 1024).toFixed(2);
console.log(`\n=== TRAILER V4 COMPLETE! ===`);
console.log(`  4K Master : ${OUT_4K} (${sz4k} MB, 3840x2160 30fps CFR)`);
console.log(`  Web 1080p : ${OUT_WEB} (${szWeb} MB, 1920x1080 30fps CFR)`);
