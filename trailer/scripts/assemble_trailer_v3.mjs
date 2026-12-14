import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve('c:/Users/kdy02/문서/GitHub/Stardew-Valley');
const BRAIN = path.resolve('C:/Users/kdy02/.gemini/antigravity/brain/8bb878eb-0e78-4aab-85b3-17f019843716');
const SCRATCH = path.join(BRAIN, 'scratch/trailer');
const RAW_V3 = path.join(SCRATCH, 'raw_v3');
const RAW_OLD = path.join(SCRATCH, 'raw');
const SEG = path.join(SCRATCH, 'seg_v3_final');
const OUT_DIR = path.join(ROOT, 'trailer');
fs.mkdirSync(SEG, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// Chosen Track #3: BotW Grand Piano, Erhu & Heroic Brass (1m40) — lossless 48kHz WAV!
const MUSIC = path.join(SCRATCH, 'botw_track03_erhu_brass.wav');
const SFX_COLDOPEN = path.join(RAW_OLD, 'sfx_coldopen_tension.wav');
const SFX_THUNDER_1 = path.join(RAW_OLD, 'sfx_thunder_1.wav');
const SFX_THUNDER_2 = path.join(RAW_OLD, 'sfx_thunder_2.wav');
const SFX_DARK_IMPACT = path.join(RAW_OLD, 'sfx_dark_impact.wav');
const TITLE_LOGO_EN = path.join(RAW_OLD, 'title_logo_en.png');

const CUTSCENE_SUNRISE = path.join(BRAIN, 'cutscene_1_sunrise_farm_1797237168638.jpg');
const CUTSCENE_HARBOR = path.join(BRAIN, 'cutscene_2_harbor_world_1797237170148.jpg');
const CUTSCENE_ALTAR = path.join(BRAIN, 'cutscene_3_star_altar_1797237168966.jpg');

function ff(args, label) {
  console.log(`\n[FFMPEG] ${label}`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'warning', ...args], { stdio: 'inherit' });
}

// 1) Seamless rolling dark storm-cloud fog overlay PNG (3840x1080 RGBA) for dungeon labyrinth scenes
const CLOUD_PNG = path.join(SEG, 'dark_cloud_fog.png');
if (!fs.existsSync(CLOUD_PNG)) ff([
  '-f', 'lavfi', '-i', 'nullsrc=s=3840x1080,format=rgba,geq=r=14:g=20:b=38:a=\'if(lt(Y,340), 175*(1-Y/340), if(gt(Y,740), 185*((Y-740)/340), 28))\'',
  '-f', 'lavfi', '-i', 'color=c=#182442:s=480x135,noise=alls=80:allf=t,gblur=sigma=12,scale=3840:1080:flags=bicubic,format=rgba',
  '-filter_complex',
  '[1:v]format=gray,curves=m=\'0/0 0.45/0.12 0.72/0.62 1/0.88\'[mask];'
  + '[0:v][mask]alphamerge,format=rgba,colorchannelmixer=aa=0.72[out]',
  '-map', '[out]', '-frames:v', '1', '-update', '1', CLOUD_PNG,
], 'Generate dark storm-cloud dungeon fog overlay PNG');

// Helper: exact locked 30.000fps CFR trim + gentle cinema grade (ZERO setpts speed hacking!)
function prep3D(inName, outName, durSec, extraVf = '') {
  const src = path.join(RAW_V3, `${inName}.mp4`);
  const dst = path.join(SEG, `${outName}.mp4`);
  if (fs.existsSync(dst) && fs.statSync(dst).size > 10000) return dst;
  if (!fs.existsSync(src)) throw new Error(`Missing raw clip: ${src}`);
  const vf = [
    `trim=0:${durSec.toFixed(3)},setpts=PTS-STARTPTS`,
    `scale=1920:1080:flags=lanczos`,
    extraVf,
    `format=yuv420p`,
  ].filter(Boolean).join(',');
  ff([
    '-i', src,
    '-vf', vf,
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-r', '30', '-an',
    dst,
  ], `${outName} (${durSec.toFixed(2)}s @ locked 30fps CFR)`);
  return dst;
}

// Helper: rolling dark storm-cloud fog layered over 3D dungeon/labyrinth/altar scenes
function prepCloudDungeon(inName, outName, durSec, speedPx = 120, extraPost = '') {
  const src = path.join(RAW_V3, `${inName}.mp4`);
  const dst = path.join(SEG, `${outName}.mp4`);
  if (fs.existsSync(dst) && fs.statSync(dst).size > 10000) return dst;
  if (!fs.existsSync(src)) throw new Error(`Missing raw clip: ${src}`);
  const post = extraPost ? `,${extraPost}` : '';
  ff([
    '-i', src,
    '-loop', '1', '-i', CLOUD_PNG,
    '-filter_complex',
    `[0:v]trim=0:${durSec.toFixed(3)},setpts=PTS-STARTPTS,scale=1920:1080:flags=lanczos,eq=contrast=1.10:brightness=-0.03:saturation=0.92[base];`
    + `[1:v]trim=0:${durSec.toFixed(3)},setpts=PTS-STARTPTS,format=rgba[cld];`
    + `[base][cld]overlay=x='-mod(t*${speedPx},1920)':y='0':shortest=1,vignette=PI/4.8${post},format=yuv420p[out]`,
    '-map', '[out]',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-r', '30', '-an',
    dst,
  ], `${outName} (3D dark cloud dungeon, ${durSec.toFixed(2)}s)`);
  return dst;
}

// Helper: ultra-smooth 2x supersampled Ken Burns anime cutscene (30.000fps CFR)
function prepAnimeKB(imgPath, outName, durSec, zExpr, xExpr, yExpr, extraPost = '') {
  const dst = path.join(SEG, `${outName}.mp4`);
  if (fs.existsSync(dst) && fs.statSync(dst).size > 10000) return dst;
  const frames = Math.round(durSec * 30);
  const post = extraPost ? `,${extraPost}` : '';
  ff([
    '-loop', '1', '-i', imgPath,
    '-vf',
    `scale=3840:2160:force_original_aspect_ratio=increase,crop=3840:2160,`
    + `zoompan=z='${zExpr.replaceAll('{F}', String(frames))}':x='${xExpr.replaceAll('{F}', String(frames))}':y='${yExpr.replaceAll('{F}', String(frames))}':d=${frames}:s=1920x1080:fps=30,`
    + `eq=contrast=1.05:saturation=1.07,vignette=PI/7${post},format=yuv420p`,
    '-t', durSec.toFixed(3), '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-r', '30', '-an',
    dst,
  ], `${outName} (2x supersampled anime Ken Burns, ${durSec.toFixed(2)}s)`);
  return dst;
}

// 2) Build ALL 22 Beat-Synced Segments
const segs = [];

// === COLD OPEN (0:00.00 - 0:07.80, NO BGM — eerie wind -> 0.2s lightning silhouette "쿠궁!" -> bedroom wake-up!) ===
segs.push({
  file: prep3D('v3_00_coldopen_nightmare', 's00a_coldopen', 4.95, 'fade=t=in:st=0:d=0.6'),
  dur: 4.95, xfade: 'hardcut', xdur: 0,
});
segs.push({
  file: prep3D('v3_00b_wakeup_bed', 's00b_wakeup', 3.35, 'eq=contrast=1.04:saturation=1.06,vignette=PI/8,fade=t=in:st=0:d=0.55'),
  dur: 3.35, xfade: 'fade', xdur: 0.50,
});

// === ACT 1 (0:07.80 - 0:25.10, M=0:00.0-0:17.3 — Solo Impressionist Grand Piano) ===
segs.push({
  file: prepAnimeKB(CUTSCENE_SUNRISE, 's01_sunrise', 5.70, '1.0+0.09*on/{F}', 'iw/2-(iw/zoom/2)', 'ih/2-(ih/zoom/2)-25*on/{F}'),
  dur: 5.70, xfade: 'fade', xdur: 0.45,
});
segs.push({
  file: prep3D('v3_01_pick_starter', 's02_starter', 6.25, 'eq=contrast=1.04:saturation=1.06,vignette=PI/8'),
  dur: 6.25, xfade: 'fade', xdur: 0.45,
});
segs.push({
  file: prep3D('v3_02_farm_dawn', 's03_farm_dawn', 6.55, 'eq=contrast=1.04:saturation=1.06,vignette=PI/8'),
  dur: 6.55, xfade: 'fade', xdur: 0.30,
});

// === ACT 2 (0:25.10 - 0:48.10, M=0:17.3-0:40.3 — Flute, Strings & Erhu Enter at +18 dB!) ===
segs.push({
  file: prep3D('v3_03_farm_hoe_water', 's04_hoe_water', 6.35, 'eq=contrast=1.05:saturation=1.08,vignette=PI/8'),
  dur: 6.35, xfade: 'fade', xdur: 0.25,
});
segs.push({
  file: prep3D('v3_04_mine_rock', 's05_mine_rock', 3.90, 'eq=contrast=1.06:saturation=1.08,vignette=PI/7'),
  dur: 3.90, xfade: 'fade', xdur: 0.25,
});
segs.push({
  file: prep3D('v3_05_chop_tree', 's06_chop_tree', 3.90, 'eq=contrast=1.05:saturation=1.08,vignette=PI/7'),
  dur: 3.90, xfade: 'fade', xdur: 0.25,
});
segs.push({
  file: prep3D('v3_06_new_maple_bike', 's07_maple_bike', 5.05, 'eq=contrast=1.05:saturation=1.10,vignette=PI/7'),
  dur: 5.05, xfade: 'fade', xdur: 0.25,
});
segs.push({
  file: prep3D('v3_07_new_crown_city', 's08_crown_city', 5.05, 'eq=contrast=1.06:saturation=1.06,vignette=PI/7'),
  dur: 5.05, xfade: 'fade', xdur: 0.25,
});

// === ACT 3 (0:48.10 - 1:07.65, M=0:40.3-0:59.8 — Taiko War-Drums & Brass -> Legendary Gimmicks!) ===
segs.push({
  file: prepAnimeKB(CUTSCENE_HARBOR, 's09_harbor_voyage', 5.95, '1.08-0.06*on/{F}', 'iw*0.04+(iw*0.04)*on/{F}', 'ih/2-(ih/zoom/2)'),
  dur: 5.95, xfade: 'fade', xdur: 0.30,
});
segs.push({
  file: prep3D('v3_08_ocean_shrine', 's10_ocean_shrine', 4.75, 'eq=contrast=1.08:saturation=1.10,vignette=PI/6'),
  dur: 4.75, xfade: 'fade', xdur: 0.20,
});
segs.push({
  file: prep3D('v3_09_gym_lumina', 's11_gym_lumina', 3.35, 'eq=contrast=1.08:saturation=1.12,vignette=PI/6'),
  dur: 3.35, xfade: 'fade', xdur: 0.20,
});
segs.push({
  file: prep3D('v3_10_spire_beam', 's12_spire_beam', 3.35, 'eq=contrast=1.10:saturation=1.10,vignette=PI/6'),
  dur: 3.35, xfade: 'fade', xdur: 0.20,
});
segs.push({
  file: prep3D('v3_11_new_frost_storm', 's13_frost_storm', 3.35, 'eq=contrast=1.10:saturation=0.95,vignette=PI/5.5'),
  dur: 3.35, xfade: 'fade', xdur: 0.30,
});

// === ACT 4 CLIMAX (1:07.65 - 1:41.80, M=0:59.8-1:34.0 — MASSIVE ERHU + HEROIC BRASS CLIMAX! NO BATTLE!) ===
segs.push({
  file: prep3D('v3_12_thunder_silhouette', 's14_thunder_sil', 10.15, ''),
  dur: 10.15, xfade: 'fade', xdur: 0.25,
});
segs.push({
  file: prepCloudDungeon('v3_13_star_maze', 's15_star_maze', 5.85, 125),
  dur: 5.85, xfade: 'fade', xdur: 0.25,
});
segs.push({
  file: prepCloudDungeon('v3_14_coronet_deep', 's16_coronet_deep', 5.55, 145),
  dur: 5.55, xfade: 'fade', xdur: 0.25,
});
segs.push({
  file: prepCloudDungeon('v3_15_altar_encounter', 's17_altar_3d', 7.35, 160),
  dur: 7.35, xfade: 'fade', xdur: 0.20,
});
// Anime Climax Awakening Face-off -> builds into M=94.00s (-13.2 dB FINAL SYMPHONIC CRASH) -> INSTANT SNAP TO BLACK ("확 어두워짐!")!
segs.push({
  file: prepAnimeKB(
    CUTSCENE_ALTAR,
    's18_altar_climax',
    6.20,
    '1.0+0.16*on/{F}',
    'iw/2-(iw/zoom/2)+40*on/{F}',
    'ih/2-(ih/zoom/2)-30*on/{F}',
    'fade=t=out:st=6.08:d=0.12:color=black',
  ),
  dur: 6.20, xfade: 'hardcut', xdur: 0,
});

// === ACT 5 HOMECOMING (1:41.80 - 1:57.50 — Sudden Darkness -> Entering House Front Door -> Cozy Home + Centered English LUMI STELLA Logo!) ===
const segBlack = path.join(SEG, 's19_black_breath.mp4');
if (!fs.existsSync(segBlack)) ff([
  '-f', 'lavfi', '-i', 'color=c=black:s=1920x1080:r=30:d=0.85',
  '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-pix_fmt', 'yuv420p',
  segBlack,
], 's19_black_breath (0.85s dramatic sudden darkness)');
segs.push({ file: segBlack, dur: 0.85, xfade: 'fade', xdur: 0.25 });

segs.push({
  file: prep3D('v3_16_enter_house', 's20_enter_house', 6.00, 'eq=contrast=1.04:saturation=1.06,vignette=PI/6'),
  dur: 6.00, xfade: 'fade', xdur: 0.50,
});

const segHomeLogo = path.join(SEG, 's21_home_logo.mp4');
if (!fs.existsSync(segHomeLogo)) {
  const srcHome = path.join(RAW_V3, 'v3_17_home_interior.mp4');
  if (!fs.existsSync(srcHome)) throw new Error(`Missing raw clip: ${srcHome}`);
  ff([
    '-i', srcHome,
    '-loop', '1', '-i', TITLE_LOGO_EN,
    '-filter_complex',
    `[0:v]trim=0:9.60,setpts=PTS-STARTPTS,scale=1920:1080:flags=lanczos,eq=contrast=1.04:saturation=1.05,vignette=PI/6.5[home];`
    + `color=c=#080b14:s=1920x1080:r=30:d=9.60,format=rgba,geq=r=8:g=11:b=20:a='if(lt(T,1.8),0,if(lt(T,3.2),118*(T-1.8)/1.4,118))'[veil];`
    + `[home][veil]overlay=shortest=1[dimhome];`
    + `[1:v]trim=0:9.60,setpts=PTS-STARTPTS,format=rgba,fade=t=in:st=2.0:d=1.2:alpha=1,fade=t=out:st=7.9:d=1.4:alpha=1[logo];`
    + `[dimhome][logo]overlay=(W-w)/2:(H-h)/2:shortest=1,fade=t=out:st=8.1:d=1.45:color=black,format=yuv420p[out]`,
    '-map', '[out]',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-r', '30', '-an',
    segHomeLogo,
  ], 's21_home_logo (3D cozy home + Mom + centered English LUMI STELLA logo, 9.60s)');
}
segs.push({ file: segHomeLogo, dur: 9.60, xfade: 'none', xdur: 0 });

// 3) Stitch all 23 segments with normalized timebase (settb=AVTB) so xfade & hard-cuts never fail!
let timeline = 0;
const inputs = [];
const chains = [];
console.log('\n=== V3 FINAL MASTER TIMELINE (TRACK #3: BOTW GRAND PIANO, ERHU & HEROIC BRASS) ===');
for (let i = 0; i < segs.length; i++) {
  inputs.push('-i', segs[i].file);
  chains.push(`[${i}:v]fps=30,settb=AVTB,format=yuv420p[n${i}]`);
}
let curLabel = '[n0]';
for (let i = 0; i < segs.length; i++) {
  const mStr = timeline >= 7.80 ? `M=${(timeline - 7.80).toFixed(2)}s` : 'NO-BGM ';
  console.log(`  [${String(i + 1).padStart(2, '0')}] t=${timeline.toFixed(2).padStart(6,' ')}s (${mStr.padStart(9,' ')}) -> ${(timeline + segs[i].dur).toFixed(2).padStart(6,' ')}s | ${path.basename(segs[i].file)}`);
  if (i === segs.length - 1) {
    timeline += segs[i].dur;
    break;
  }
  const next = `[n${i + 1}]`;
  const outL = i === segs.length - 2 ? '[vfinal]' : `[vx${i}]`;
  // For hard cuts, use a 1-frame (0.034s) xfade so timebases stay 100% unified through the entire chain
  const xd = (segs[i].xfade === 'hardcut' || segs[i].xdur <= 0) ? 0.034 : segs[i].xdur;
  const offset = timeline + segs[i].dur - xd;
  chains.push(`${curLabel}${next}xfade=transition=fade:duration=${xd.toFixed(3)}:offset=${offset.toFixed(3)}${outL}`);
  timeline = offset;
  curLabel = outL;
}
console.log(`TOTAL VIDEO DURATION = ${timeline.toFixed(2)}s (${Math.floor(timeline / 60)}:${(timeline % 60).toFixed(2).padStart(5, '0')})`);

const videoOnly = path.join(SEG, 'v3_video_only.mp4');
ff([
  ...inputs,
  '-filter_complex', chains.join(';'),
  '-map', '[vfinal]',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-r', '30', '-pix_fmt', 'yuv420p',
  videoOnly,
], 'Stitch 22 locked 30fps CFR segments');

// 4) Mix Master Audio:
//    0.00 - 8.40s:  NO BGM! sfx_coldopen_tension.wav (eerie wind + heartbeat -> 4.20s THUNDER CRACK -> soft wake-up breath)
//    7.80 - 105.0s: Track #3 (BotW Grand Piano, Erhu & Heroic Brass) UNCUT through 94.00s FINAL CRASH + natural hall decay (fade out 94.8..97.2s)
//   67.95s:         sfx_thunder_1.wav (Climax Thunderbolt 1 "콰과강!")
//   72.65s:         sfx_thunder_2.wav (Climax Thunderbolt 2 triple-bolt barrage "콰과강!!")
//  101.72s:         sfx_dark_impact.wav (Snap-to-black impact boom right on M=94.00s final crash!)
//  102.50 - 117.1s: Track #3's OWN Solo Impressionist Grand Piano Reprise (2.40..17.00s) warmly closing the homecoming & centered LUMI STELLA logo!
const audioMaster = path.join(SEG, 'v3_audio_master.wav');
ff([
  '-i', SFX_COLDOPEN,
  '-i', MUSIC,
  '-i', SFX_THUNDER_1,
  '-i', SFX_THUNDER_2,
  '-i', SFX_DARK_IMPACT,
  '-filter_complex',
  `[0:a]atrim=0:8.4,asetpts=PTS-STARTPTS,volume=0.92,apad=whole_dur=${timeline.toFixed(3)}[cold];`
  + `[1:a]asplit=2[m_main][m_reprise];`
  + `[m_main]atrim=0:97.20,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.45,afade=t=out:st=94.80:d=2.40,adelay=7800|7800,volume=1.00[bgm];`
  + `[m_reprise]atrim=2.40:17.00,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.90,afade=t=out:st=12.80:d=1.80,adelay=102500|102500,volume=1.18[piano_outro];`
  + `[2:a]adelay=67950|67950,volume=0.72[th1];`
  + `[3:a]adelay=72650|72650,volume=0.78[th2];`
  + `[4:a]adelay=101720|101720,volume=0.76[imp];`
  + `[cold][bgm][piano_outro][th1][th2][imp]amix=inputs=6:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=16[aout]`,
  '-map', '[aout]', '-ar', '48000', '-ac', '2',
  audioMaster,
], 'Mix BGM-Free Cold Open + Track #3 (Erhu & Heroic Brass) + Solo Piano Reprise + Thunder & Dark Impact SFX');

// 5) Final Mux: YouTube 1080p High-Bitrate Master + SNS/Web Compact Version + Artifact Copy
const OUT_MASTER = path.join(OUT_DIR, 'lumi-stella-trailer.mp4');
const OUT_WEB = path.join(OUT_DIR, 'lumi-stella-trailer-web.mp4');
const OUT_ARTIFACT = path.join(BRAIN, 'lumi_stella_trailer_v3.mp4');

ff([
  '-i', videoOnly,
  '-i', audioMaster,
  '-map', '0:v', '-map', '1:a',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-profile:v', 'high', '-level:v', '4.2', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '256k', '-ar', '48000',
  '-movflags', '+faststart', '-shortest',
  OUT_MASTER,
], 'Encode YouTube 1080p Master (lumi-stella-trailer.mp4)');

ff([
  '-i', videoOnly,
  '-i', audioMaster,
  '-map', '0:v', '-map', '1:a',
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-maxrate', '4800k', '-bufsize', '9600k', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '160k', '-ar', '48000',
  '-movflags', '+faststart', '-shortest',
  OUT_WEB,
], 'Encode SNS/Web 1080p Compact (lumi-stella-trailer-web.mp4)');

fs.copyFileSync(OUT_WEB, OUT_ARTIFACT);

// 6) Extract Visual Verification Assets directly into Brain Artifact Dir!
const QA_STORYBOARD = path.join(BRAIN, 'trailer_v3_storyboard_20.png');
const QA_KEY_HIGHLIGHTS = path.join(BRAIN, 'trailer_v3_key_highlights.png');
const QA_FINALE_LOGO = path.join(BRAIN, 'trailer_v3_finale_logo.png');

ff([
  '-i', OUT_MASTER,
  '-vf', `fps=20/${timeline.toFixed(1)},scale=480:270,tile=5x4`,
  '-frames:v', '1', QA_STORYBOARD,
], 'Extract 20-panel V3 master storyboard');

// 6-panel key moment verification sheet: Cold Open 0.2s Flash | Bedroom Wake-Up | Hoe/Water | Thunder Silhouette | 3D Altar Encounter | Entering House Front Door
const p1 = path.join(SEG, 'k1.jpg'), p2 = path.join(SEG, 'k2.jpg'), p3 = path.join(SEG, 'k3.jpg');
const p4 = path.join(SEG, 'k4.jpg'), p5 = path.join(SEG, 'k5.jpg'), p6 = path.join(SEG, 'k6.jpg');
ff(['-ss', '4.27', '-i', OUT_MASTER, '-frames:v', '1', p1], 'k1 cold open 0.2s flash');
ff(['-ss', '6.20', '-i', OUT_MASTER, '-frames:v', '1', p2], 'k2 bedroom wake-up');
ff(['-ss', '28.00', '-i', OUT_MASTER, '-frames:v', '1', p3], 'k3 farm hoe & water');
ff(['-ss', '68.05', '-i', OUT_MASTER, '-frames:v', '1', p4], 'k4 climax thunder silhouette');
ff(['-ss', '94.20', '-i', OUT_MASTER, '-frames:v', '1', p5], 'k5 3d star altar encounter');
ff(['-ss', '106.50', '-i', OUT_MASTER, '-frames:v', '1', p6], 'k6 entering house front door');
ff([
  '-i', p1, '-i', p2, '-i', p3, '-i', p4, '-i', p5, '-i', p6,
  '-filter_complex', '[0][1][2]hstack=inputs=3[r0];[3][4][5]hstack=inputs=3[r1];[r0][r1]vstack=inputs=2,scale=1920:-1',
  QA_KEY_HIGHLIGHTS,
], 'Build 6-panel key highlights proof sheet');

ff(['-ss', '113.00', '-i', OUT_MASTER, '-frames:v', '1', QA_FINALE_LOGO], 'Extract centered English LUMI STELLA finale frame');

console.log('\n=== V3 FINAL MASTERING COMPLETE! ===');
for (const p of [OUT_MASTER, OUT_WEB]) {
  console.log(` - ${p}: ${(fs.statSync(p).size / 1024 / 1024).toFixed(2)} MB`);
}
