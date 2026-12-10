// 전설 루미 사이드 스토리 번역 (shared/data/legend_quests.json 위에 덮어씀)
//  - 원본(한국어)은 legend_quests.json. 여기에는 언어별로 바뀌는 글자만 단계 순서대로 둔다.
//  - 빠진 칸은 한국어 원문이 그대로 나옴. 진행 규칙(장소 · 순서 · 정답 번호)은 원본을 그대로 씀.
import type { LegendQuest, LQStep, LQTime } from '@shared/sim/legendQuest';
import { getLang, t } from './index';

/** 시작 조건 · 시간 조건 문구 (지금 언어) */
export const lqNeedLoc = (q: LegendQuest) => t('lq.need', { badges: q.need.badges, level: q.need.level });
export const lqTimeLoc = (time: LQTime) => t(`lq.time.${time}`);

type StepTx = Partial<Pick<LQStep, 'name' | 'lines' | 'hint' | 'wait' | 'fail' | 'q' | 'choices' | 'names'>> & { intro?: string[]; defeat?: string[]; tname?: string; ttitle?: string };
type QuestTx = { title: string; steps: StepTx[] };

const EN: Record<string, QuestTx> = {
  hwaryun: {
    title: 'Oath of the Embers',
    steps: [
      { name: 'Old Smith Dancheol', lines: ['Heh, that look in your eyes… you came to hear the legend of the fire mountain.', 'Long ago, a fire bird called “Hwaryun” fell asleep deep in the crater. They say the volcano breathes whenever it spreads its wings.', 'There is a cold brazier at the mountain entrance. The inscription on it is said to be the key to waking Hwaryun. Go and read it.'], hint: 'Hear the legend of the fire mountain from old smith Dancheol in Ember Town.' },
      { name: 'Cold Brazier Inscription', lines: ['You brush the ash off the inscription…', '“Light the first fire where the sun rises, the second where it sets, and the last at the top of the sky.”', '“To revive the dead embers, you will need the power of flame ore and coal.”', '(East → west → north… remember the order. Maybe old Dancheol can revive the embers?)'], hint: 'Find and read the inscription on the cold brazier at the mountain entrance.' },
      { name: 'Old Smith Dancheol', lines: ['Oho, so much flame ore! And plenty of coal too.', '(Red sparks fly each time Dancheol swings his hammer…)', 'Here, the “Ember Charm”. Have a Fire-type Lumi breathe on it and the sealed gate to the crater will open.'], wait: 'I need 5 flame ore and 10 coal to revive the embers. Search the mines and the land around the volcano.', hint: 'Gather 5 flame ore and 10 coal and bring them to Dancheol.' },
      { name: 'Sealed Crater Gate', lines: ['You hold the Ember Charm to the gate, and your Fire Lumi breathes on it with all its might!', 'The charm blazes red and the patterns on the gate light up one by one…', 'Rumble…! The path to the crater grows even hotter.'], wait: 'The gate will not budge. You need a Fire-type Lumi of Lv.45 or higher in your party to light the charm.', hint: 'Bring a Fire-type Lumi of Lv.45+ to the sealed gate deep inside the mountain entrance.' },
      { name: 'Crater Braziers', names: ['West brazier', 'East brazier', 'North brazier'], lines: ['The three braziers burn in the order of the inscription!', 'The lava at the bottom of the crater pulses like a heartbeat… something is about to wake.', 'Just then, you hear the footsteps of someone guarding the crater.'], fail: 'The brazier flames died out… Recall the order on the inscription. (Start over)', hint: 'Light the three crater braziers in the inscription’s order (sunrise → sunset → top of the sky).' },
      { name: 'Volcano Guardian Yeommu', tname: 'Yeommu', ttitle: 'Volcano Guardian', intro: ['So you are the one who lit the braziers.', 'Lord Hwaryun only accepts a mighty flame. Show me yours first!'], defeat: ['…A fine flame. When night falls, go to the heart of the crater. Lord Hwaryun will spread its wings.'], hint: 'Battle Yeommu, the guardian of the crater.' },
      { name: 'Boiling Crater', lines: ['The crater pulses red in the night… giant wings burst out of the lava!', 'The legendary Fire Lumi Hwaryun spreads its wings of flame!'], wait: 'The crater simmers quietly. The inscription says Hwaryun only wakes at night (after 19:00).', hint: 'Go to the heart of the crater at night (after 19:00). Hwaryun is waiting! (Lv.65)' },
    ],
  },
  hwiram: {
    title: 'Feathers of the Three Lakes',
    steps: [
      { name: 'Wind Researcher Solba', lines: ['Doesn’t the wind in Windvale feel strange lately? Like someone singing a song.', 'They say the legendary storm Lumi “Hwiram” dropped a feather at each of three lakes. Each feather carries one verse of a song…', 'Dawn Lake, Sunset Lake and Moonlight Lake. Go and hear the song of all three feathers!'], hint: 'Hear the legend of Hwiram from wind researcher Solba in Windvale.' },
      { name: 'Dawn Feather', lines: ['A blue feather glitters among the grass by the lake.', 'As you lift it, the wind begins to sing…', '“The first wind wakes the dawn…”'], hint: 'Find the first feather at Dawn Lake.' },
      { name: 'Sunset Feather', lines: ['A feather steeped in sunset light sways in the wind.', '“The second wind carries the sunset…”'], hint: 'Find the second feather at Sunset Lake.' },
      { name: 'Moonlight Feather', lines: ['A silver feather is stuck in the frozen lakeshore.', '“The third wind shakes the moon. Where the three winds meet, sing the song to the statue on Full Moon Isle.”', '(The three feathers tremble as if drawn to each other. Show them to Solba!)'], hint: 'Find the third feather at Moonlight Lake.' },
      { name: 'Wind Researcher Solba', lines: ['You found all three feathers! And you brought wind stones and cloud cotton too.', '(Solba weaves the feathers and wind stones together with cloud cotton into a small flute)', 'This is the “Wind Flute”. Play the three winds in the right order before the statue on Full Moon Isle and Hwiram will come down!'], wait: 'To weave the feathers I need 5 wind stones and 3 cloud cotton. Look on the rocks and fields around Windvale!', hint: 'Gather 5 wind stones and 3 cloud cotton and bring them to Solba.' },
      { name: 'Statue of the Wind', q: 'When you play the Wind Flute, the statue asks:\n“Sing the order in which the three winds wake.”', choices: ['Dawn → Sunset → Moon', 'Moon → Dawn → Sunset', 'Sunset → Moon → Dawn', 'Dawn → Moon → Sunset'], lines: ['The three winds blow one after another to the sound of the flute!', 'The statue’s eyes shine sky blue and the clouds part… but someone blocks the way.'], fail: 'The statue stays silent… Recall the songs of the three feathers.', hint: 'Sing the order of the three feathers’ songs to the Statue of the Wind on Full Moon Isle.' },
      { name: 'Sky Guardian Biyeon', tname: 'Biyeon', ttitle: 'Sky Guardian', intro: ['So you’re the one who sang the song.', 'Lord Hwiram’s wind is no breeze. Let me test whether you can weather the storm!'], defeat: ['…You don’t break even in a storm. Go to the top of the island while the sun is up.'], hint: 'Battle Biyeon, the sky guardian of Full Moon Isle.' },
      { name: 'Eye of the Storm', lines: ['The sky suddenly darkens and a giant whirlwind descends!', 'The legendary Wind Lumi Hwiram appears, riding the storm!'], wait: 'The sky is calm. Hwiram only comes down in the daytime (06:30–19:00).', hint: 'Go to the top of Full Moon Isle in the daytime. Hwiram is coming! (Lv.64)' },
    ],
  },
  narin: {
    title: 'Promise of the Flower-Star Fairy',
    steps: [
      { name: 'Flower Keeper Granny Dasom', lines: ['Oh my, did the scent of flowers lead you here? Hoho.', 'A flower-star fairy named “Narin”, who fell from the sky, lives in the Bloom Garden. It adores flowers grown with love.', 'If you want to meet the fairy, make a bouquet first. You’ll need three each of paradise roses, moon primroses and star flowers.'], hint: 'Hear the fairy tale from flower keeper Granny Dasom in Bloom Town.' },
      { name: 'Flower Keeper Granny Dasom', lines: ['My, every one of them bloomed so beautifully! Your care is in every petal.', '(Dasom weaves the flowers into a softly glowing bouquet)', 'Take this “Flower-Star Bouquet” to the fairy ring in Moon Town at night. The fairies will whisper to you.'], wait: 'I need three each of paradise roses, moon primroses and star flowers. Buy the seeds and grow them with care.', hint: 'Grow (or find) 3 each of paradise roses, moon primroses and star flowers and bring them to Dasom.' },
      { name: 'Fairy Ring', lines: ['Under the moonlight, the bouquet floats above the ring of mushrooms.', 'Tiny lights whisper… “Flowers sleep in moonlight, wake in dew, and bloom in song.”', '“If the mossy statue in the Misty Forest asks, tell it what flowers wake to.”'], wait: 'The mushrooms on the ring are asleep. The fairies only appear at night (after 19:00).', hint: 'Visit the fairy ring in Moon Town at night (after 19:00).' },
      { name: 'Mossy Statue of the Misty Forest', q: 'The moss-covered statue asks softly:\n“What do flowers wake to?”', choices: ['Moonlight', 'Dew', 'Song', 'Wind'], lines: ['Tiny flowers bloom all at once from the statue’s moss!', '“Correct. Go to the forest’s flower gate. A friend with the scent of grass will open it.”'], fail: 'The moss rustles as if the statue were shaking its head… Recall the fairies’ whisper.', hint: 'Answer the riddle of the mossy statue in the Misty Forest. (The fairy ring’s whisper is the hint!)' },
      { name: 'Fairy Flower Gate', lines: ['Your Grass Lumi touches the gate with its nose, and the petals open one by one!', 'A song drifts out from beyond the gate… “The rose sings first, the star flower answers, the primrose falls asleep, and the mint calls the wind.”', '(It seems you must wake the four flower beds of the Bloom Garden in this order!)'], wait: 'The flower gate is shut tight. A Grass-type Lumi of Lv.45 or higher might open it with its scent.', hint: 'Bring a Grass-type Lumi of Lv.45+ to the fairy flower gate deep in the Misty Forest.' },
      { name: 'Fairy Flower Beds', names: ['Rose bed', 'Primrose bed', 'Star flower bed', 'Mint bed'], lines: ['As the four beds sing in turn, petals fill the whole garden!', 'Shimmering lights gather among the petals… then the garden keeper steps in front of you.'], fail: 'The flowers droop and close… Recall the song from beyond the flower gate. (Start over)', hint: 'Wake the four flower beds of the Bloom Garden in the song’s order (rose → star flower → primrose → mint).' },
      { name: 'Flower Guardian Harang', tname: 'Harang', ttitle: 'Flower Guardian', intro: ['I heard the flowers singing! Was that you?', 'Narin only meets people who cherish flowers. I’ll see if your heart is true with a battle!'], defeat: ['Wow… that battle was strong and gentle, just like a flower. Go to the center of the garden at night!'], hint: 'Battle Harang, the flower guardian of the Bloom Garden.' },
      { name: 'Where the Flower-Star Fell', lines: ['A single flower-star slowly descends from the night sky…', 'The legendary fairy Lumi Narin appears, spreading its petal wings!'], wait: 'The center of the garden is quiet. Narin only comes down at night, when the flower-stars rise (after 19:00).', hint: 'Go to the center of the Bloom Garden at night. Narin is coming! (Lv.62)' },
    ],
  },
  banseok: {
    title: 'Tablets of the Earth',
    steps: [
      { name: 'Archaeologist Seogu', lines: ['Shh, can you hear the earth crying? Lately a low moan rises from beneath the canyon.', 'There is a legend of “Banseok”, the earth turtle that carries a mountain range on its back. Two tablets tell how to wake it.', 'One is in the underground passage, the other in Sandwind Town. Go and read them both!'], hint: 'Hear the legend of Banseok from archaeologist Seogu in the canyon town.' },
      { name: 'First Tablet', lines: ['A tablet half-buried in the earthen wall. You rub the surface and letters appear.', '“The heart of the earth sleeps in the deepest part of Iron Isle. Forge the key from iron, jasper and obsidian.”'], hint: 'Find and read the first tablet in the underground passage.' },
      { name: 'Second Tablet', lines: ['A broken tablet emerges from the sand.', '“The sleeping giant wakes in the order the four pillars ring — the mountain cries first, the river flows, the fire burns, and the sky opens.”', '(Mountain → river → fire → sky. Tell Seogu!)'], hint: 'Find and read the second tablet in Sandwind Town.' },
      { name: 'Archaeologist Seogu', lines: ['You read both tablets! And you brought the materials too… splendid.', '(Seogu melts the iron ore, jasper and obsidian into a heavy key)', 'This is the “Key of the Earth”. Insert it into the collapsed seal in the Iron Isle mine and the way will open. You’ll need the strength of a Ground Lumi, though.'], wait: 'To forge the key I need 10 iron ore, 3 jasper and 3 obsidian. Search the deep mines.', hint: 'Gather 10 iron ore, 3 jasper and 3 obsidian and bring them to Seogu.' },
      { name: 'Collapsed Mine Seal', lines: ['You insert the Key of the Earth, and your Ground Lumi stamps down with all its strength!', 'Rumble…! The seal cracks open and wind rushes down into the deep mine.'], wait: 'The key is in, but the seal is too heavy. A Ground-type Lumi of Lv.45 or higher needs to lend its strength.', hint: 'Bring a Ground-type Lumi of Lv.45+ to the collapsed seal in the Iron Isle mine.' },
      { name: 'Pillars of the Earth', names: ['River pillar', 'Mountain pillar', 'Sky pillar', 'Fire pillar'], lines: ['As the four pillars ring in turn, the whole mine shakes!', 'A giant breath rises from deep below… and someone stands guard before it.'], fail: 'The pillars ring out of tune and fall silent… Recall the order on the second tablet. (Start over)', hint: 'Ring the four pillars deep in the Iron Isle mine in the tablet’s order (mountain → river → fire → sky).' },
      { name: 'Earth Guardian Cheolbyeok', tname: 'Cheolbyeok', ttitle: 'Earth Guardian', intro: ['So you rang the pillars.', 'Lord Banseok only accepts those who cannot be shaken. Bear the weight of my Lumi!'], defeat: ['…Solid as a mountain. Go. Lord Banseok awaits in the heart of the mine.'], hint: 'Battle Cheolbyeok, the earth guardian of the mine.' },
      { name: 'Heart of the Earth', lines: ['The ground splits and a mountain range rises… no, it is a giant turtle carrying the mountains on its back!', 'The legendary Ground Lumi Banseok has awakened!'], hint: 'Go to the heart of the deep Iron Isle mine. Banseok is waking! (Lv.66)' },
    ],
  },
  cheongyeop: {
    title: 'Sprout of the World Tree',
    steps: [
      { name: 'Woodcutter Solmoe', lines: ['The forest has been wilting lately. Forty years I’ve cut wood, and I’ve never seen this.', 'Long ago a World Tree stood in the heart of the Misty Forest, and a deer called “Cheongyeop” guarded it. When the tree withered, Cheongyeop vanished too.', 'There’s a dried-up old tree in Maple Vale. They say it’s the World Tree’s last branch. Go take a look.'], hint: 'Hear about the World Tree from woodcutter Solmoe in Pinecone Town.' },
      { name: 'Withered Old Tree', lines: ['When you touch the bone-dry tree, a faint green light pulses between the bark.', '“The World Tree’s seed will wake with a grain of golden wheat, the light of amber and the root of a pine carrot.”', '(Bring the materials to Solmoe!)'], hint: 'Examine the withered old tree in Maple Vale.' },
      { name: 'Woodcutter Solmoe', lines: ['Golden wheat, amber, pine carrots… you got them all!', '(Solmoe rubs the materials together in a wooden bowl, and a small, hard seed hardens with a glow)', 'This is the “World Tree Seed”. They say it sprouts only after drinking morning dew… the morning dew of the Marsh Meadow is the clearest.'], wait: 'To wake the seed I need 3 golden wheat, 3 amber and 5 pine carrots. Grow them or dig them up.', hint: 'Gather 3 golden wheat, 3 amber and 5 pine carrots and bring them to Solmoe.' },
      { name: 'Morning Dew Pool', lines: ['Morning dew from every blade of grass rolls onto the seed.', 'The seed drinks the dew, trembles and whispers… “A tree remembers with its roots, sings with its leaves, and lives forever through its seeds.”'], wait: 'The dew has all dried up. Come back in the morning (06:00–10:00) to collect clear dew.', hint: 'Feed the seed dew at the dew pool in the Marsh Meadow in the morning (06:00–10:00).' },
      { name: 'Old Tree Spirit', q: 'The old tree spirit looks at the seed and asks:\n“Through what does a tree live forever?”', choices: ['Roots', 'Leaves', 'Seeds', 'Branches'], lines: ['The spirit shakes its branches as if laughing, and a tiny sprout appears on the seed!', '“Plant it in the World Tree seedbed. When a friend of the water gives it water, the sprout will grow.”'], fail: 'The spirit drops its leaves as if shaking its head… Recall the seed’s whisper.', hint: 'Answer the question of the old tree spirit in the Misty Forest. (The morning dew’s whisper is the hint!)' },
      { name: 'World Tree Seedbed', lines: ['You plant the sprout in the seedbed, and your Water Lumi sprinkles it with clear water!', 'The sprout shoots up into a young tree… the whole forest seems to breathe.'], wait: 'The sprout droops as if thirsty. A Water-type Lumi of Lv.45 or higher needs to water it.', hint: 'Bring a Water-type Lumi of Lv.45+ and plant the sprout in the World Tree seedbed in the Misty Forest.' },
      { name: 'Forest Guardian Chorong', tname: 'Chorong', ttitle: 'Forest Guardian', intro: ['Was it you who sprouted the World Tree?', 'Lord Cheongyeop only meets those strong enough to protect the forest. Show me that strength!'], defeat: ['…I can feel the forest welcoming you. Go to the heart of the forest while the sun is up.'], hint: 'Battle Chorong, the forest guardian of the Misty Forest.' },
      { name: 'Shade of the World Tree', lines: ['As sunlight pours over the young World Tree, a deer with leaves of all four seasons on its antlers steps forward…', 'The legendary Grass Lumi Cheongyeop appears!'], wait: 'The heart of the forest is dim. Cheongyeop only appears in the daytime, when the sun shines (06:30–19:00).', hint: 'Go to the heart of the Misty Forest in the daytime. Cheongyeop is waiting! (Lv.63)' },
    ],
  },
};

const JA: Record<string, QuestTx> = {
  hwaryun: {
    title: '残り火の誓い',
    steps: [
      { name: '鍛冶屋の老人タンチョル', lines: ['ほっほ、その目つき…炎の山の伝説を聞きに来たんじゃな。', 'はるか昔、火口の奥深くに「ファリュン」という火の鳥が眠りについた。あやつが翼を広げると火山が息をすると言われておる。', '炎の山の入口に消えた火鉢がある。そこに刻まれた碑文がファリュンを目覚めさせる鍵だと伝わっておる。読んでみるがよい。'], hint: '灰色の村の鍛冶屋の老人タンチョルから炎の山の伝説を聞こう。' },
      { name: '消えた火鉢の碑文', lines: ['灰に覆われた碑文を手で払った…', '「最初の火は日の昇る所に、二つ目の火は日の沈む所に、最後の火は天の頂に灯せ。」', '「消えた火種を蘇らせるには、火炎石と石炭の力が必要となろう。」', '（東 → 西 → 北…順番をよく覚えておこう。タンチョルなら火種を蘇らせられるかも？）'], hint: '炎の山の入口で消えた火鉢の碑文を見つけて読もう。' },
      { name: '鍛冶屋の老人タンチョル', lines: ['おお、火炎石がこんなに！石炭もたっぷりじゃな。', '（タンチョルが槌を振り下ろすたびに赤い火の粉が飛ぶ…）', 'ほれ、「残り火のお守り」じゃ。ほのおタイプのルミの息を吹き込めば、火口への封印の扉が開くはずじゃ。'], wait: '火種を蘇らせるには火炎石5個と石炭10個が必要じゃ。鉱山や火山の近くを探してみるがよい。', hint: '火炎石5個と石炭10個を集めてタンチョルに持っていこう。' },
      { name: '封印された火口の扉', lines: ['残り火のお守りを扉にかざすと、パーティのほのおルミが力強く息を吹き込んだ！', 'お守りが真っ赤に燃え上がり、扉の紋様がひとつずつ輝き出す…', 'ゴゴゴ…！火口へ続く道の熱気がいっそう強まった。'], wait: '扉はびくともしない。お守りに火をつけてくれるLv.45以上のほのおタイプのルミがパーティに必要なようだ。', hint: 'Lv.45以上のほのおタイプのルミを連れて、炎の山の入口奥の封印の扉へ行こう。' },
      { name: '火口の火鉢', names: ['西の火鉢', '東の火鉢', '北の火鉢'], lines: ['三つの火鉢が碑文の順に燃え上がった！', '火口の底の溶岩が鼓動のように揺らめく…何かが目覚めようとしている。', 'そのとき、火口を守る誰かの足音が聞こえてきた。'], fail: '火鉢の炎がふっと消えてしまった…碑文の順番を思い出そう。（最初からやり直し）', hint: '炎の山の火口にある三つの火鉢を碑文の順番（日の昇る所 → 日の沈む所 → 天の頂）に灯そう。' },
      { name: '火山の守護者ヨムム', tname: 'ヨムム', ttitle: '火山の守護者', intro: ['火鉢に火を灯したのはお前か。', 'ファリュン様は強い炎しか認めぬ。その炎、まず我に見せてみよ！'], defeat: ['…見事な炎だ。夜になったら火口の中心へ行け。ファリュン様が翼を広げられるだろう。'], hint: '火口を守る守護者ヨムムと勝負しよう。' },
      { name: '煮えたぎる火口', lines: ['夜の火口が赤く脈打つ…溶岩の中から巨大な翼が飛び出した！', '伝説のほのおルミ・ファリュンが炎の翼を広げた！'], wait: '火口は静かに煮えている。碑文によれば、ファリュンは夜（19時以降）にしか目覚めないという。', hint: '夜（19時以降）に炎の山の火口の中心へ行こう。ファリュンが待っている！（Lv.65）' },
    ],
  },
  hwiram: {
    title: '三つの湖の羽根',
    steps: [
      { name: '風の研究家ソルバ', lines: ['最近、風谷に吹く風が変だと思わない？まるで誰かが歌っているみたい。', '伝説の嵐のルミ「フィラム」が三つの湖に羽根を一枚ずつ落としたんだって。羽根ごとに歌が一節ずつ刻まれているらしいよ…', '夜明けの湖、夕焼けの湖、月光の湖。三枚の羽根の歌を全部聞いてきて！'], hint: '風谷の村の風の研究家ソルバからフィラムの伝説を聞こう。' },
      { name: '夜明けの羽根', lines: ['湖畔の草の間で青い羽根が一枚きらめいている。', '羽根を拾い上げると風が歌い出す…', '「最初の風は夜明けを起こし…」'], hint: '夜明けの湖で一枚目の羽根を探そう。' },
      { name: '夕焼けの羽根', lines: ['夕焼け色に染まった羽根が風に揺れている。', '「二番目の風は夕焼けを運び…」'], hint: '夕焼けの湖で二枚目の羽根を探そう。' },
      { name: '月光の羽根', lines: ['凍りついた湖畔に銀色の羽根が刺さっている。', '「三番目の風は月を揺らす。三つの風が集う所、満月島の石像に歌を聞かせよ。」', '（三枚の羽根が引き合うように震えている。ソルバに見せよう！）'], hint: '月光の湖で三枚目の羽根を探そう。' },
      { name: '風の研究家ソルバ', lines: ['三枚の羽根を全部集めたんだね！風の石と雲綿も持ってきてくれたんだ。', '（ソルバが羽根と風の石を雲綿で編んで小さな笛を作った）', '「風の笛」だよ。満月島の石像の前で三つの風の順番を当てれば、フィラムが降りてくるはず！'], wait: '羽根を編むには風の石5個と雲綿3個が必要なんだ。風谷の近くの岩や畑で探してきて！', hint: '風の石5個と雲綿3個を集めてソルバに持っていこう。' },
      { name: '風の石像', q: '風の笛を吹くと、石像が問いかける。\n「三つの風が目覚める順番を歌え。」', choices: ['夜明け → 夕焼け → 月', '月 → 夜明け → 夕焼け', '夕焼け → 月 → 夜明け', '夜明け → 月 → 夕焼け'], lines: ['笛の音に合わせて三つの風が順番に吹いてきた！', '石像の目が空色に輝き、雲が割れていく…だが、その前に誰かが立ちはだかる。'], fail: '石像は沈黙している…三枚の羽根の歌を思い出そう。', hint: '満月島の風の石像に三枚の羽根の歌の順番を聞かせよう。' },
      { name: '空の守護者ピヨン', tname: 'ピヨン', ttitle: '空の守護者', intro: ['歌を聞かせたのはあなたね。', 'フィラム様の風は軽くないわ。嵐に耐えられるか試してあげる！'], defeat: ['…嵐の中でも折れないのね。日が出ているうちに島の頂上へ行ってみて。'], hint: '満月島を守る空の守護者ピヨンと勝負しよう。' },
      { name: '嵐の目', lines: ['空が急に暗くなり、巨大なつむじ風が降りてくる！', '伝説のかぜルミ・フィラムが嵐を連れて現れた！'], wait: '空は穏やかだ。フィラムは日が出ている昼（06:30〜19:00）にしか降りてこないという。', hint: '昼に満月島の頂上へ行こう。フィラムが降りてくる！（Lv.64）' },
    ],
  },
  narin: {
    title: '花星の妖精の約束',
    steps: [
      { name: '花守りのおばあさんダソム', lines: ['あらまあ、花の香りに誘われて来たのかい？ほほ。', '花雲の庭園には空から降りてきた花星の妖精「ナリン」が住んでいるんだよ。心を込めて育てた花が大好きなのさ。', '妖精に会いたいなら、まず花束を作ってごらん。花雲バラ、月見草、星の花が三本ずつ必要だよ。'], hint: '花雲の村の花守りのおばあさんダソムから妖精の話を聞こう。' },
      { name: '花守りのおばあさんダソム', lines: ['まあ、どれもきれいに咲いたねえ！花びら一枚一枚にあんたの真心がこもっているよ。', '（ダソムが花を編んで、ほのかに光る花束を作った）', 'この「花星の花束」を持って、夜に月見の村の妖精の輪を訪ねてごらん。妖精たちがささやいてくれるよ。'], wait: '花雲バラ、月見草、星の花が三本ずつ必要だよ。種を買って心を込めて育ててごらん。', hint: '花雲バラ・月見草・星の花を3本ずつ育てて（または手に入れて）ダソムに持っていこう。' },
      { name: '妖精の輪', lines: ['月明かりの下、きのこが丸く生えた輪の上に花星の花束が浮かび上がった。', '小さな光たちがささやく…「花は月明かりに眠り、露に目覚め、歌に咲く。」', '「霧の森の苔むした石像に問われたら、花が何に目覚めるか答えなさい。」'], wait: '輪の上のきのこたちは眠っている。妖精たちは夜（19時以降）にしか現れないという。', hint: '夜（19時以降）に月見の村の妖精の輪を訪ねよう。' },
      { name: '霧の森の苔むした石像', q: '苔むした石像が低い声で問いかける。\n「花は何に目覚めるか？」', choices: ['月明かり', '露', '歌', '風'], lines: ['石像の苔から小さな花が一斉に咲いた！', '「正しい。森の花の門へ行け。草の香りを持つ友が門を開けてくれるだろう。」'], fail: '石像が首を振るように苔がかさかさ鳴る…妖精のささやきを思い出そう。', hint: '霧の森の苔むした石像のなぞなぞに答えよう。（妖精の輪で聞いたささやきがヒント！）' },
      { name: '妖精の花の門', lines: ['パーティのくさルミが門に鼻を寄せると、花びらが一枚ずつ開いた！', '門の向こうから歌声が流れてくる…「バラが先に歌い、星の花が応え、月見草が眠ると、ミントが風を呼ぶ。」', '（花雲の庭園の四つの花壇をこの順番で目覚めさせればよさそうだ！）'], wait: '花の門は固く閉じている。Lv.45以上のくさタイプのルミが香りを出せば開きそうだ。', hint: 'Lv.45以上のくさタイプのルミを連れて、霧の森の奥の妖精の花の門へ行こう。' },
      { name: '妖精の花壇', names: ['バラの花壇', '月見草の花壇', '星の花の花壇', 'ミントの花壇'], lines: ['四つの花壇が順に歌うと、庭園いっぱいに花びらが舞い散る！', '花びらの間にきらめく光が集まってくる…そのとき、庭園の番人が前に立ちはだかった。'], fail: '花壇の花がしょんぼりとしぼんでしまった…花の門の向こうの歌の順番を思い出そう。（最初からやり直し）', hint: '花雲の庭園の四つの花壇を歌の順番（バラ → 星の花 → 月見草 → ミント）に目覚めさせよう。' },
      { name: '花の守護者ハラン', tname: 'ハラン', ttitle: '花の守護者', intro: ['花たちが歌うのが聞こえたよ！あなただったの？', 'ナリンは花を大切にする人にしか会ってくれないの。あなたの気持ちが本物か、勝負で確かめるね！'], defeat: ['わあ…花みたいに強くて優しい勝負だった。夜になったら庭園の真ん中へ行ってみて！'], hint: '花雲の庭園を守る花の守護者ハランと勝負しよう。' },
      { name: '花星の降りた場所', lines: ['夜空から花星がひとつ、ゆっくりと降りてくる…', '花びらの翼を広げた伝説の妖精ルミ・ナリンが姿を現した！'], wait: '庭園の真ん中は静かだ。ナリンは花星が昇る夜（19時以降）にしか降りてこないという。', hint: '夜に花雲の庭園の真ん中へ行こう。ナリンが降りてくる！（Lv.62）' },
    ],
  },
  banseok: {
    title: '大地の石板',
    steps: [
      { name: '考古学者ソグ', lines: ['しっ、大地が泣く声が聞こえるかね？最近、岩谷の地下から低いうなり声が聞こえるんだ。', '背中に山脈を背負った大地の亀「バンソク」の伝説がある。二枚の石板に目覚めさせる方法が書かれているそうだ。', '一枚は地下通路に、もう一枚は砂風の村にあるという。両方読んできてくれ！'], hint: '岩谷の考古学者ソグからバンソクの伝説を聞こう。' },
      { name: '一枚目の石板', lines: ['土の壁に半分埋もれた石板だ。表面をこすると文字が現れた。', '「大地の心臓は鉄の島の最も深い所に眠る。鍵は鉄と碧玉と黒曜石で作れ。」'], hint: '地下通路で一枚目の石板を見つけて読もう。' },
      { name: '二枚目の石板', lines: ['砂の中から割れた石板が現れた。', '「眠れる巨人は四つの柱が鳴る順に目覚める — 山がまず鳴き、川が流れ、火が燃え、空が開く。」', '（山 → 川 → 火 → 空。ソグに知らせよう！）'], hint: '砂風の村で二枚目の石板を見つけて読もう。' },
      { name: '考古学者ソグ', lines: ['二枚とも読んだのか！それに材料まで…見事だ。', '（ソグが鉄鉱石と碧玉、黒曜石を溶かして重たい鍵を作った）', '「大地の鍵」だ。鉄の島の坑道の崩れた封印に差し込めば道が開くだろう。じめんルミの力が必要だろうがね。'], wait: '鍵を作るには鉄鉱石10個、碧玉3個、黒曜石3個が必要だ。深い鉱山を探してくれ。', hint: '鉄鉱石10個・碧玉3個・黒曜石3個を集めてソグに持っていこう。' },
      { name: '崩れた坑道の封印', lines: ['大地の鍵を差し込むと、パーティのじめんルミが力いっぱい足を踏み鳴らした！', 'ゴゴゴゴ…！封印が割れ、深い坑道へ風が吸い込まれていく。'], wait: '鍵は差したが、封印が重すぎる。Lv.45以上のじめんタイプのルミが力を貸す必要がありそうだ。', hint: 'Lv.45以上のじめんタイプのルミを連れて、鉄の島の坑道の崩れた封印へ行こう。' },
      { name: '大地の柱', names: ['川の柱', '山の柱', '空の柱', '火の柱'], lines: ['四つの柱が順に鳴り響くと、坑道全体が大きく揺れる！', '地の底から巨大な息づかいが…その前を誰かが守っている。'], fail: '柱の響きがずれて静まってしまった…二枚目の石板の順番を思い出そう。（最初からやり直し）', hint: '鉄の島の深い坑道の四つの柱を石板の順番（山 → 川 → 火 → 空）に鳴らそう。' },
      { name: '大地の守護者チョルビョク', tname: 'チョルビョク', ttitle: '大地の守護者', intro: ['柱を鳴らしたのは君か。', 'バンソク様は揺るがぬ者しか認めない。わしのルミたちの重さに耐えてみよ！'], defeat: ['…山のように堅いな。行け。バンソク様が坑道の中心で待っておられる。'], hint: '坑道を守る大地の守護者チョルビョクと勝負しよう。' },
      { name: '大地の心臓', lines: ['大地が割れて山脈がせり上がる…いや、山脈を背負った巨大な亀だ！', '伝説のじめんルミ・バンソクが目覚めた！'], hint: '鉄の島の深い坑道の中心へ行こう。バンソクが目覚める！（Lv.66）' },
    ],
  },
  cheongyeop: {
    title: '世界樹の芽',
    steps: [
      { name: '木こりのソルモ', lines: ['森が最近しおれているんだ。四十年木を切ってきたが、こんなことは初めてだ。', '昔、霧の森の真ん中に世界樹があって、それを守る鹿「チョンヨプ」がいたそうだ。世界樹が枯れると、チョンヨプも姿を消した。', '紅葉谷に枯れてしまった古木がある。世界樹の最後の枝だそうだ。一度行ってみるといい。'], hint: '松ぼっくり村の木こりソルモから世界樹の話を聞こう。' },
      { name: '枯れてしまった古木', lines: ['からからに乾いた古木に手を当てると、樹皮の間からかすかな緑の光が脈打つ。', '「世界樹の種は、黄金麦の粒、琥珀の光、松の香りのニンジンの根で目覚めるだろう。」', '（ソルモに材料を持っていこう！）'], hint: '紅葉谷の枯れてしまった古木を調べよう。' },
      { name: '木こりのソルモ', lines: ['黄金麦、琥珀、松の香りのニンジン…全部集めたんだな！', '（ソルモが材料を木の器に入れてこすり合わせると、小さく固い種がひとつ光りながら固まった）', '「世界樹の種」だ。朝露を飲ませないと芽が出ないそうだ…湿原の大草原の朝露がいちばん澄んでいるよ。'], wait: '種を目覚めさせるには黄金麦3個、琥珀3個、松の香りのニンジン5個が必要だ。畑で育てるか掘ってきてくれ。', hint: '黄金麦3個・琥珀3個・松の香りのニンジン5個を集めてソルモに持っていこう。' },
      { name: '朝露の水たまり', lines: ['草の葉ごとについた朝露が種の上に転がり落ちる。', '種が露を含んで小さく震え、ささやく…「木は根で覚え、葉で歌い、種で永遠に生きる。」'], wait: '露はすっかり乾いてしまった。朝（06:00〜10:00）にまた来れば澄んだ露を集められる。', hint: '朝（06:00〜10:00）に湿原の大草原の露の水たまりで種に露を飲ませよう。' },
      { name: '老いた木の精霊', q: '老いた木の精霊が種を見つめて問いかける。\n「木は何によって永遠に生きるのか？」', choices: ['根', '葉', '種', '枝'], lines: ['精霊が笑うように枝を揺らすと、種から小さな芽が出た！', '「世界樹の苗床に植えよ。水の友が水をやれば芽は育つだろう。」'], fail: '精霊が首を振るように葉を落とす…種のささやきを思い出そう。', hint: '霧の森の老いた木の精霊の問いに答えよう。（朝露で聞いたささやきがヒント！）' },
      { name: '世界樹の苗床', lines: ['芽を苗床に植えると、パーティのみずルミが澄んだ水をかけてくれた！', '芽はぐんぐん伸びて若木になった…森全体が息をしているようだ。'], wait: '芽が喉が渇いたようにしおれている。Lv.45以上のみずタイプのルミが水をやる必要がありそうだ。', hint: 'Lv.45以上のみずタイプのルミを連れて、霧の森の世界樹の苗床に芽を植えよう。' },
      { name: '森の守護者チョロン', tname: 'チョロン', ttitle: '森の守護者', intro: ['世界樹の芽を出したのはあなた？', 'チョンヨプ様は森を守る力のある人にしか会ってくださらないの。その力を見せて！'], defeat: ['…森があなたを歓迎しているのを感じる。日が出ているうちに森の真ん中へ行ってみて。'], hint: '霧の森を守る森の守護者チョロンと勝負しよう。' },
      { name: '世界樹の木陰', lines: ['若い世界樹に日差しが降り注ぐと、四季の葉を角に飾った鹿が歩み出てくる…', '伝説のくさルミ・チョンヨプが姿を現した！'], wait: '森の真ん中は薄暗い。チョンヨプは日差しが差す昼（06:30〜19:00）にしか現れないという。', hint: '昼に霧の森の真ん中へ行こう。チョンヨプが待っている！（Lv.63）' },
    ],
  },
};

const PACKS: Record<string, Record<string, QuestTx>> = { en: EN, ja: JA };
const cache = new Map<string, LegendQuest>();

/** 지금 언어로 옮긴 사이드 스토리 (번역이 없으면 원문 그대로) */
export function lqLoc(q: LegendQuest): LegendQuest {
  const lang = getLang(), tx = PACKS[lang]?.[q.id];
  if (!tx) return q;
  const key = `${lang}:${q.id}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const steps = q.steps.map((s, i) => {
    const o = tx.steps[i];
    if (!o) return s;
    const { intro, defeat, tname, ttitle, ...rest } = o;
    const out: LQStep = { ...s, ...rest };
    if (s.trainer) out.trainer = { ...s.trainer, ...(tname ? { name: tname } : {}), ...(ttitle ? { title: ttitle } : {}), ...(intro ? { intro } : {}), ...(defeat ? { defeat } : {}) };
    return out;
  });
  const loc: LegendQuest = { ...q, title: tx.title, steps };
  cache.set(key, loc);
  return loc;
}
