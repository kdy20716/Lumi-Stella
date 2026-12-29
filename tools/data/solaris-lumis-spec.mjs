// 솔라리스 군도 고유 생태 루미 40개 진화 계열 × 3단계 = 120종 마스터 명세
//  - 기존 솔라리스 24종(18 + 6) + 신규 120종 = 총 144종 (루미나 본토 145종과 동등한 대륙 규모!)
//  - 야생 솔라리스 루미(Lv.60~146) 포획 후 직접 2단 진화 체험 가능 (1단→2단 Lv.72, 2단→3단 Lv.92)
//  - creatures.json 데이터 + creatures.mjs 픽셀아트 설정 + gen-solaris.mjs 바이옴 출현 풀을 단일 소스에서 파생

const tone = (d, b, l) => ({ d, b, l });

// 속성별 안전한 기술 풀 (모두 moves.json 에 검증된 기술 ID)
const TYPE_MOVES = {
  물:     ['bubble', 'water_gun', 'wave_ride', 'coral_crush', 'rain_dance', 'ether_nova'],
  풀:     ['leaf_toss', 'vine_whip', 'spore_burst', 'petal_slash', 'swords_dance', 'hyper_star_rush'],
  불:     ['ember', 'flame_tail', 'heatwave', 'solar_flare_burst', 'sunny_day', 'hyper_star_rush'],
  땅:     ['sand_throw', 'rock_throw', 'quake', 'amethyst_hammer', 'swords_dance', 'hyper_star_rush'],
  바람:   ['peck', 'gust', 'whirlwind', 'sky_dive', 'tailwind', 'hyper_star_rush'],
  빛:     ['flash', 'starlight', 'meteor', 'starlight_prism', 'ether_nova', 'hyper_star_rush'],
  노말:   ['tackle', 'quick_attack', 'rollout', 'swords_dance', 'protect', 'hyper_star_rush'],
  요정:   ['fairy_wind', 'pixie_dust', 'fairy_dance', 'starlight_prism', 'ether_nova', 'hyper_star_rush'],
  강철:   ['iron_bash', 'steel_blade', 'meteor_mash', 'amethyst_hammer', 'astral_blade', 'hyper_star_rush'],
  격투:   ['karate_chop', 'aura_strike', 'meteor_fist', 'titan_fist', 'swords_dance', 'hyper_star_rush'],
  암흑:   ['shadow_bite', 'night_pulse', 'abyss_fang', 'eclipse_fang', 'nasty_plot', 'eclipse_nova'],
  드래곤: ['dragon_claw', 'dragon_breath', 'star_draco', 'dragon_dance', 'celestial_draco', 'hyper_star_rush'],
  얼음:   ['frost_shard', 'ice_beam', 'blizzard_storm', 'aurora_lance', 'glacier_crash', 'aurora_veil_beam'],
  전기:   ['spark_jolt', 'thunderbolt', 'volt_storm', 'thunder_spear', 'ether_nova', 'hyper_star_rush'],
  에스퍼: ['psy_pulse', 'psy_beam', 'calm_mind', 'psychic_crush', 'starlight_prism', 'ether_nova'],
  독:     ['poison_sting', 'venom_fang', 'acid_armor', 'sludge_wave', 'toxic', 'bio_hazard'],
};

// [prefix, biome, type, [name1, name2, name3], [kind1, kind2, kind3], statProfile, artBase, loreBase]
// statProfile: 'bal' | 'atk' | 'spa' | 'def' | 'spd' | 'spe'
const FAMILIES = [
  // ── 1. 에메랄드 산호해 (Coral · 8계열 = 24종) ──
  ['sol_w1', 'coral', '물', ['산호방울', '에메랄드돌핀', '산호리바이어'], ['물방울 루미', '산호 돌고래 루미', '에메랄드 해룡 루미'], 'spe',
    { pal: ['#127082', '#28b4c4', '#8ef4fa'], acc: ['#c83868', '#ff7aa8', '#ffd0e4'], belly: '#eefcff', ears: 'fin', tail: 'watertail', extras: ['collar'] },
    '에메랄드 산호해의 투명한 파도를 가르는 산호 생태계의 대표 수호 루미.'],
  ['sol_w2', 'coral', '물', ['진주해마', '산호용마', '해류황제'], ['진주 해마 루미', '산호 해마 루미', '해류 군주 루미'], 'spa',
    { pal: ['#1a6298', '#3c9ee0', '#a0e4ff'], acc: ['#b88418', '#f6c848', '#fff4a8'], belly: '#fff8ec', ears: 'fin', tail: 'tidetail', extras: ['watermane'] },
    '산호항의 멈춘 조수를 되살리기 위해 해류를 일으키며 헤엄치는 고귀한 해마 루미.'],
  ['sol_w3', 'coral', '독', ['거품문어', '산호옥토', '심해크라켄'], ['독거품 문어 루미', '산호 독문어 루미', '심해 맹독 군주'], 'def',
    { pal: ['#682468', '#a844a0', '#ec94e0'], acc: ['#188090', '#48d4e0', '#b8fcff'], belly: '#ffe8fa', ears: 'none', tail: 'none', legs: 'none', extras: ['jelly'] },
    '촉수 끝에서 빛나는 진주 거품을 뿜어 산호초 밭을 가꾸는 영리한 문어 루미.'],
  ['sol_y1', 'coral', '요정', ['진주아기', '산호세이렌', '에메랄드여신'], ['진주 요정 루미', '바다 세이렌 루미', '산호 여신 루미'], 'spd',
    { pal: ['#b85888', '#f498c0', '#ffe0ee'], acc: ['#189498', '#52e4dc', '#c4fff8'], belly: '#fff8fc', ears: 'feather', tail: 'watertail', extras: ['clearwings'] },
    '진주조개의 노랫소리에 맞춰 파도 위에서 춤추는 산호항의 요정 루미.'],
  ['sol_s1', 'coral', '강철', ['조개갑주', '닻집게장', '아이언노틸'], ['갑각 집게 루미', '강철 집게 루미', '심해 잠수 루미'], 'def',
    { pal: ['#3c4c62', '#7088a4', '#c0d6ec'], acc: ['#b86020', '#ec9844', '#ffd898'], belly: '#e4eef8', ears: 'horn', tail: 'stub', extras: ['shell'] },
    '침몰선의 낡은 닻과 산호 껍질을 갑옷으로 두르고 해저를 순찰하는 강철 집게 루미.'],
  ['sol_e1', 'coral', '땅', ['모래별가', '암초거북', '대양아틀라스'], ['모래 별가사리', '산호 거북 루미', '대양 암초 거북'], 'def',
    { pal: ['#8c6438', '#c89a60', '#f4d8a4'], acc: ['#1e8878', '#48d4b8', '#b8fff0'], belly: '#fff4dc', ears: 'none', tail: 'stub', extras: ['shell', 'moss'] },
    '등껍질 위에 작은 산호초 숲을 기르며 섬과 섬 사이를 떠도는 온순한 거북 루미.'],
  ['sol_a1', 'coral', '바람', ['갈매별', '산호알바', '해풍제왕'], ['바다 제비 루미', '알바트로스 루미', '대양 해풍 제왕'], 'spe',
    { pal: ['#386ca0', '#70b0e8', '#d4f0ff'], acc: ['#d09820', '#ffe060', '#fff8c0'], belly: '#ffffff', ears: 'feather', tail: 'feathers', mouth: 'beak', extras: ['wings'] },
    '물결항과 산호항 사이의 거친 외해를 단숨에 날아오르는 선원들의 수호 새 루미.'],
  ['sol_t1', 'coral', '전기', ['찌릿해파', '전류만타', '썬더만타레이'], ['발광 해파리', '전류 가오리 루미', '번개 대가오리'], 'spa',
    { pal: ['#245298', '#4888e0', '#a8d4ff'], acc: ['#c8a014', '#ffe038', '#fff8a8'], belly: '#eef8ff', ears: 'fin', tail: 'watertail', legs: 'none', extras: ['wings', 'glow'] },
    '바닷속에서 푸른 전기 불꽃을 일으키며 어두운 해저 동굴을 비추는 전류 가오리 루미.'],

  // ── 2. 벚빛 하나비 숲 (Sakura · 7계열 = 21종) ──
  ['sol_g1', 'sakura', '풀', ['벚새싹', '하나비사슴', '천년왕벚록'], ['벚꽃 새싹 루미', '벚꽃 사슴 루미', '천년 왕벚꽃 사슴'], 'bal',
    { pal: ['#2e7844', '#58b86e', '#a8f0b0'], acc: ['#c84c80', '#ff94be', '#ffe0ee'], belly: '#fff8f4', ears: 'pointy', tail: 'curlleaf', extras: ['moss'] },
    '뿔마다 분홍빛 벚꽃 가지가 피어나 걸음마다 봄바람을 일으키는 하나비 숲의 사슴 루미.'],
  ['sol_g2', 'sakura', '풀', ['꽃봉오리', '벚잎무사', '화풍검성'], ['꽃봉오리 루미', '벚잎 검사 루미', '꽃바람 검성 루미'], 'atk',
    { pal: ['#386a34', '#68a854', '#b4e898'], acc: ['#b83868', '#f074a4', '#ffc4dc'], belly: '#f4fce8', ears: 'pointy', tail: 'starleaf', extras: ['leafcape'] },
    '날카로운 벚꽃잎을 칼날처럼 다루며 시든 나무를 해치는 침입자를 베어 내는 검사 루미.'],
  ['sol_g3', 'sakura', '풀', ['대나무곰', '벚차판다', '하나비신선'], ['아기 대나무곰', '벚꽃 찻집 판다', '하나비 도사 판다'], 'def',
    { pal: ['#34543c', '#608c68', '#a8d4b0'], acc: ['#d86c98', '#ffb0d0', '#ffe8f2'], belly: '#fffaf4', ears: 'round', tail: 'stub', extras: ['collar'] },
    '벚꽃 방울열매로 향긋한 차를 우리며 온천 마을을 지키는 듬직한 판다 루미.'],
  ['sol_y2', 'sakura', '요정', ['분홍반딧', '벚빛실프', '영혼꽃여왕'], ['벚꽃 반딧불', '꽃잎 실프 루미', '영혼 벚꽃 여왕'], 'spa',
    { pal: ['#cc5894', '#ff98cc', '#ffe0f0'], acc: ['#c89820', '#ffe468', '#fffad0'], belly: '#ffffff', ears: 'antenna', tail: 'glowbulb', extras: ['clearwings', 'glow'] },
    '밤의 벚꽃 환상미궁에서 길을 잃은 여행자를 분홍빛 등불로 인도하는 요정 루미.'],
  ['sol_y3', 'sakura', '에스퍼', ['달떡토끼', '벚떡마도사', '만월토선녀'], ['벚꽃 떡 토끼', '달빛 초능력 토끼', '만월 에스퍼 선녀'], 'spd',
    { pal: ['#d884a4', '#ffb8d4', '#fff0f6'], acc: ['#6848a8', '#a884e8', '#e4d4ff'], belly: '#ffffff', ears: 'long', tail: 'fluffy', extras: ['collar'] },
    '벚꽃 방울열매를 빻아 달콤한 별빛 떡을 빚는다는 하나비 마을의 귀여운 토끼 루미.'],
  ['sol_a2', 'sakura', '바람', ['꽃바람새', '벚날개학', '천화봉황'], ['벚꽃 참새 루미', '분홍 두루미 루미', '천화 벚빛 봉황'], 'spe',
    { pal: ['#c84878', '#f484ac', '#ffd0e2'], acc: ['#d09820', '#ffe060', '#fff8c0'], belly: '#fffaf8', ears: 'feather', tail: 'feathers', mouth: 'beak', extras: ['wings'] },
    '날개를 펼칠 때마다 수천 장의 벚꽃잎이 회오리치며 하늘을 수놓는 우아한 학 루미.'],
  ['sol_n1', 'sakura', '노말', ['온천너굴', '벚꽃요호', '천년구미신'], ['온천 너구리 루미', '벚꽃 영혼 여우', '천년 구미호 루미'], 'bal',
    { pal: ['#a86842', '#dc9c70', '#ffe0c0'], acc: ['#d85890', '#ffa4cc', '#ffe4f2'], belly: '#fff8ec', ears: 'pointy', tail: 'fluffy', bigTail: true, extras: ['mane'] },
    '하나비 마을의 따뜻한 온천수를 지키며 장난기 어린 환상을 보여 주는 여우 루미.'],

  // ── 3. 자수정 시티 & 심층광산 (Amethyst · 7계열 = 21종) ──
  ['sol_e2', 'amethyst', '땅', ['자수정두더', '수정드릴러', '성좌광산왕'], ['자수정 두더지', '수정 굴착 루미', '성좌 광산 제왕'], 'atk',
    { pal: ['#583088', '#8c5cc8', '#cca8f8'], acc: ['#8c5828', '#c88c4c', '#f4cca0'], belly: '#e8dcff', ears: 'round', tail: 'stub', extras: ['shell'] },
    '단단한 자수정 발톱으로 암반을 뚫으며 숨겨진 별핵 광맥을 찾아내는 광산 루미.'],
  ['sol_e3', 'amethyst', '땅', ['보라바위', '자수정기사', '프리즘거신'], ['수정 바위 루미', '자수정 기사 루미', '프리즘 거신 루미'], 'def',
    { pal: ['#422274', '#7448b8', '#b894f4'], acc: ['#287898', '#58c4e4', '#c0f4ff'], belly: '#dcd0ff', ears: 'horn', tail: 'stub', extras: ['shell', 'glow'] },
    '자수정 광산 최심부의 압력을 견디며 태어난 강인한 결정질 기사 루미.'],
  ['sol_s2', 'amethyst', '강철', ['태엽쥐', '시계골렘', '크로노스기어'], ['태엽 쥐 루미', '별빛 시계 골렘', '시간의 태엽신'], 'def',
    { pal: ['#4c566c', '#8290ac', '#ccd6ea'], acc: ['#c48e1c', '#f8ca4c', '#fff4a8'], belly: '#eef2f8', ears: 'round', tail: 'star', extras: ['glow'] },
    '자수정 시티의 멈춘 별빛 시계탑에서 태어나 시간의 톱니를 돌리는 기계 루미.'],
  ['sol_s3', 'amethyst', '강철', ['에테르단검', '성좌장검', '아스트랄성검'], ['에테르 단검 루미', '성좌 장검 루미', '아스트랄 성검신'], 'atk',
    { pal: ['#384878', '#6880c4', '#b8ccff'], acc: ['#7838c8', '#b878ff', '#ecd4ff'], belly: '#eef4ff', ears: 'horn', tail: 'star', legs: 'none', extras: ['wings', 'glow'] },
    '대장장이 볼칸의 화로에서 별빛과 오리할콘이 공명해 깨어난 살아 있는 검 루미.'],
  ['sol_k1', 'amethyst', '암흑', ['수정박쥐', '암흑바이퍼', '이클립스로드'], ['동굴 박쥐 루미', '암흑 비룡 루미', '월식의 군주 루미'], 'spe',
    { pal: ['#241642', '#4c3080', '#8c6cc4'], acc: ['#a8245c', '#f05898', '#ffb0d0'], belly: '#d8c8f4', ears: 'pointy', tail: 'star', extras: ['wings'] },
    '자수정 광산의 어둠 속을 초음파로 누비며 그림자를 자유자재로 다루는 박쥐 루미.'],
  ['sol_k2', 'amethyst', '암흑', ['그림자냥', '자수정팬서', '나이트메어킹'], ['그림자 아기냥', '자수정 흑표범', '밤의 제왕 루미'], 'atk',
    { pal: ['#1c1830', '#3a325c', '#7468a4'], acc: ['#7838c8', '#c078ff', '#efd8ff'], belly: '#ccc4e4', ears: 'pointy', tail: 'fluffy', extras: ['mane', 'spots'] },
    '자수정 빛을 흡수해 털빛을 감추고 밤의 협곡을 지배하는 날렵한 흑표범 루미.'],
  ['sol_l1', 'amethyst', '에스퍼', ['프리즘알', '수정프리즘', '스펙트럼신'], ['초능력 프리즘', '칠색 염동 루미', '스펙트럼 성좌신'], 'spa',
    { pal: ['#6c58b8', '#a894f4', '#e8e0ff'], acc: ['#d09820', '#ffe460', '#ffffff'], belly: '#ffffff', ears: 'horn', tail: 'star', legs: 'none', extras: ['stars', 'glow'] },
    '한 줄기 별빛을 일곱 색깔 무지개 광선으로 증폭시키는 자수정 협곡의 수호자.'],

  // ── 4. 황금 사원 오아시스 & 피라미드 (Golden · 6계열 = 18종) ──
  ['sol_f1', 'golden', '불', ['모래여우', '태양자칼', '아누비스솔라'], ['사막 불여우', '황금 자칼 루미', '태양신 아누비스'], 'spa',
    { pal: ['#b86018', '#f09438', '#ffd478'], acc: ['#284898', '#5888e8', '#b8d8ff'], belly: '#fff6dc', ears: 'pointy', tail: 'flame', bigTail: true, extras: ['mane'] },
    '황금 사원 피라미드를 수천 년 동안 지켜 온 불꽃 귀의 신성한 자칼 루미.'],
  ['sol_f2', 'golden', '불', ['황금풍뎅', '태양스카라', '솔라피닉스'], ['황금 풍뎅이', '태양 스카라브', '황금 불사조 루미'], 'def',
    { pal: ['#b07810', '#eca828', '#ffe478'], acc: ['#b82418', '#f45434', '#ffa478'], belly: '#fff8d4', ears: 'horn', tail: 'solartail', extras: ['shell', 'wings'] },
    '등껍질에 작은 태양 구슬을 굴리며 오아시스에 따뜻한 아침을 불러오는 황금 풍뎅이.'],
  ['sol_f3', 'golden', '불', ['불꽃도마', '사막이그니스', '태양염제룡'], ['사막 불도마뱀', '화염 이구아나', '태양 염제 루미'], 'atk',
    { pal: ['#a82818', '#e4522c', '#ff9860'], acc: ['#c88818', '#ffd048', '#fff4a8'], belly: '#ffe8c4', ears: 'horn', tail: 'flame', extras: ['flamemane'] },
    '한낮의 사막 모래 위를 달릴 때마다 뜨거운 불꽃 발자국을 남기는 정열의 화염 루미.'],
  ['sol_m1', 'golden', '격투', ['오아시스원', '사막권사', '태양투신'], ['오아시스 원숭이', '사막 무도가', '태양의 투신 루미'], 'atk',
    { pal: ['#9a5824', '#d48848', '#f8c488'], acc: ['#c82828', '#ff5c4c', '#ffb4a0'], belly: '#fff0d4', ears: 'round', tail: 'flame', extras: ['mane'] },
    '라미아 수호자와 함께 사막 폭풍 속에서 권법을 수련하는 열혈 격투가 루미.'],
  ['sol_m2', 'golden', '독', ['모래전갈', '황금격투가', '골든챔피언'], ['모래 독전갈 루미', '황금 독침 전갈', '사막 맹독 챔피언'], 'bal',
    { pal: ['#8c5418', '#c88430', '#f8c468'], acc: ['#782424', '#c84444', '#ff9488'], belly: '#ffecc4', ears: 'horn', tail: 'stub', extras: ['shell'] },
    '두 집게로 바위를 산산조각 내며 태양신전의 무투 대회를 제패하는 강인한 전갈 루미.'],
  ['sol_m3', 'golden', '격투', ['사막캥거', '열풍권사', '솔라타이탄'], ['아기 모래캥거', '열풍 킥복서', '태양 거신 투사'], 'spe',
    { pal: ['#a86828', '#e09c50', '#ffd494'], acc: ['#b83818', '#f06838', '#ffb078'], belly: '#fff4dc', ears: 'long', tail: 'fluffy', extras: ['collar'] },
    '모래 언덕을 한 번에 뛰어넘는 폭발적인 각력으로 사막을 수호하는 격투 루미.'],

  // ── 5. 오로라 빙하 & 심해 아비스 (Aurora · 6계열 = 18종) ──
  ['sol_i1', 'aurora', '얼음', ['눈꽃펭귄', '오로라펭귄', '극광황제펭'], ['아기 눈꽃펭귄', '오로라 펭귄 루미', '극광 황제 펭귄'], 'bal',
    { pal: ['#245288', '#4888cc', '#a4d8ff'], acc: ['#1ca098', '#52f0dc', '#c4fff8'], belly: '#ffffff', ears: 'none', tail: 'stub', mouth: 'beak', extras: ['collar'] },
    '빙하 위를 미끄러지며 배에서 무지개빛 오로라를 반사하는 사랑스러운 황제 펭귄 루미.'],
  ['sol_i2', 'aurora', '얼음', ['빙하물범', '극광일각', '오로라나르왈'], ['하얀 빙하물범', '극광 일각고래', '오로라 빙하 고래'], 'def',
    { pal: ['#5888b0', '#94c4ec', '#e0f4ff'], acc: ['#4868c8', '#88a8ff', '#d8e8ff'], belly: '#ffffff', ears: 'horn', tail: 'tidetail', extras: ['watermane'] },
    '이마의 투명한 얼음 뿔로 빙하를 가르고 심해와 설원을 오가는 우아한 일각고래 루미.'],
  ['sol_i3', 'aurora', '얼음', ['서리올빼', '빙결발키리', '극광여신'], ['눈꽃 올빼미', '빙결 발키리 루미', '극광 설원 여신'], 'spa',
    { pal: ['#4878a8', '#84b8e8', '#d8f0ff'], acc: ['#7850c8', '#bc98ff', '#f0e4ff'], belly: '#f8fcff', ears: 'feather', tail: 'feathers', mouth: 'beak', extras: ['wings', 'glow'] },
    '얼어붙은 밤하늘을 소리 없이 가르며 극광의 선율을 연주하는 신비한 빙결 여신 루미.'],
  ['sol_t2', 'aurora', '전기', ['자기다람', '오로라시라', '플라즈마라이거'], ['자기장 다람쥐', '극광 시라소니', '플라즈마 라이거'], 'spe',
    { pal: ['#206890', '#40b0d8', '#a8f0ff'], acc: ['#c8a014', '#ffe440', '#fff8b0'], belly: '#eefcff', ears: 'pointy', tail: 'fluffy', extras: ['mane', 'spots'] },
    '오로라의 자기장을 갈기에 모아 번개보다 빠르게 설원을 질주하는 맹수 루미.'],
  ['sol_t3', 'aurora', '에스퍼', ['극광반딧', '펄서드론', '썬더아스트라'], ['극광 염동 반딧불', '펄서 사이킥 구체', '초능력 성좌 구체'], 'spa',
    { pal: ['#304890', '#5c84e0', '#b4d0ff'], acc: ['#18a898', '#4cf4d8', '#c8fff6'], belly: '#ffffff', ears: 'antenna', tail: 'star', legs: 'none', extras: ['stars', 'glow'] },
    '오로라 빙하 신전 주위를 궤도 운동하며 고대 성좌 에너지를 송신하는 전기 루미.'],
  ['sol_k3', 'aurora', '독', ['심해아귀', '아비스망령', '심연의군주'], ['심해 독아귀', '아비스 독령 루미', '심연의 맹독 군주'], 'spa',
    { pal: ['#12183c', '#263474', '#5c72c4'], acc: ['#1898b0', '#4cf0ff', '#c8ffff'], belly: '#b8d0f8', ears: 'fin', tail: 'glowbulb', legs: 'none', extras: ['jelly', 'glow'] },
    '아비스항 깊은 해구의 침몰선 주변에서 푸른 등불로 보물을 지키는 심해 암흑 루미.'],

  // ── 6. 하늘나루 & 아스트랄 성채 (Sky & Astral · 6계열 = 18종) ──
  ['sol_d1', 'sky', '드래곤', ['성운아기용', '성좌와이번', '아스트랄드래곤'], ['성운 아기 용', '성좌 와이번 루미', '아스트랄 성좌룡'], 'atk',
    { pal: ['#20347c', '#4068c8', '#98bcff'], acc: ['#c89018', '#ffd850', '#fff8b8'], belly: '#eef4ff', ears: 'horn', tail: 'star', extras: ['wings', 'stars'] },
    '천공의 탑 구름 위에서 별자리의 궤도를 따라 비상하는 고대 성좌 드래곤.'],
  ['sol_d2', 'sky', '드래곤', ['혜성도룡', '유성비룡', '코스모스바하무트'], ['혜성 도롱뇽', '유성 비룡 루미', '우주 바하무트룡'], 'spa',
    { pal: ['#482078', '#8444c8', '#d09eff'], acc: ['#1898b8', '#52e8ff', '#ccffff'], belly: '#f0e4ff', ears: 'horn', tail: 'star', extras: ['wings', 'flamecape', 'glow'] },
    '꼬리에 혜성의 꼬리빛을 달고 성좌의 회랑을 가르는 초고속 유성 드래곤.'],
  ['sol_d3', 'sky', '드래곤', ['구름아기용', '천공청룡', '솔라리스신룡'], ['구름 아기 청룡', '천공 청룡 루미', '솔라리스 수호신룡'], 'bal',
    { pal: ['#14687c', '#2cb0c8', '#8ef4ff'], acc: ['#c88818', '#ffd24c', '#fff6b0'], belly: '#f4feff', ears: 'horn', tail: 'star', extras: ['wings', 'mane', 'stars'] },
    '아스트랄 성채 상공에서 두 대륙의 하늘을 지켜보는 전설적인 천공 청룡.'],
  ['sol_l2', 'sky', '빛', ['별빛양', '성좌유니콘', '셀레스티아페가수스'], ['구름 별빛양', '성좌 유니콘 루미', '천공 페가수스'], 'spe',
    { pal: ['#b89848', '#f4d878', '#fff8c8'], acc: ['#7850c8', '#b894ff', '#f0e4ff'], belly: '#ffffff', ears: 'horn', tail: 'star', extras: ['wings', 'stars', 'glow'] },
    '구름 위 천공 별밀 밭을 뛰어놀며 황금빛 갈기를 휘날리는 신성한 천마 루미.'],
  ['sol_l3', 'sky', '빛', ['소원별', '천체오르골', '아스트랄세라핌'], ['작은 소원별', '천체 오르골 루미', '아스트랄 천사 루미'], 'spd',
    { pal: ['#c88424', '#ffd058', '#fff8b8'], acc: ['#2888b8', '#68d8ff', '#d4f8ff'], belly: '#ffffff', ears: 'feather', tail: 'star', legs: 'none', extras: ['wings', 'stars', 'glow'] },
    '여섯 성좌의 빛이 모일 때 찬란한 화음을 울리며 축복을 내리는 천체 정령 루미.'],
  ['sol_n2', 'sky', '노말', ['구름알파카', '천공그리폰', '성좌스핑크스왕'], ['구름 알파카', '천공 그리폰 루미', '성좌 왕관 그리폰'], 'bal',
    { pal: ['#a89474', '#e4d2b4', '#fff8ec'], acc: ['#c48820', '#ffd04c', '#fff6b0'], belly: '#ffffff', ears: 'feather', tail: 'fluffy', bigTail: true, extras: ['wings', 'mane'] },
    '아스트랄 성채의 대문을 수호하며 위엄 있는 날개로 구름을 가르는 왕관 그리폰 루미.'],
];

const STAT_BASE = {
  // [hp, atk, def, spa, spd, spe] 1단(BST ~360) / 2단(BST ~460) / 3단(BST ~565) — 종족치 과하지 않게 균형 설계!
  bal: [[62, 60, 60, 60, 60, 58], [80, 78, 76, 78, 76, 74], [98, 95, 92, 95, 92, 92]],
  atk: [[60, 74, 58, 48, 54, 66], [78, 96, 74, 60, 68, 84], [96, 120, 90, 72, 84, 102]],
  spa: [[58, 48, 54, 74, 64, 62], [74, 60, 68, 96, 82, 80], [92, 72, 82, 122, 100, 96]],
  def: [[70, 62, 78, 48, 62, 40], [92, 80, 100, 60, 78, 50], [112, 98, 124, 72, 96, 62]],
  spd: [[68, 48, 58, 66, 78, 42], [88, 60, 72, 84, 102, 54], [108, 72, 88, 104, 126, 66]],
  spe: [[54, 64, 50, 62, 54, 76], [70, 84, 64, 80, 68, 96], [86, 104, 78, 100, 84, 118]],
};

// 솔라리스 40계열 × 3단계 고유 실루엣 골격 매핑 [bodyType, subStyle, motif?]
const SOLARIS_FORMS = {
  // 1. 에메랄드 산호해
  sol_w1: [['slime', 'droplet', 'bubbles'], ['aquatic', 'dolphin'], ['dragon', 'serpent', 'bubbles']],
  sol_w2: [['aquatic', 'seahorse'], ['aquatic', 'seahorse'], ['aquatic', 'seahorse', 'bubbles']],
  sol_w3: [['cephalopod', 'octo'], ['cephalopod', 'octo'], ['cephalopod', 'octo', 'bubbles']],
  sol_y1: [['float', 'crystal', 'bubbles'], ['biped', 'siren'], ['biped', 'siren', 'bubbles']],
  sol_s1: [['golem', 'crab'], ['golem', 'crab'], ['golem', 'crab', 'anchor']],
  sol_e1: [['golem', 'turtle'], ['golem', 'turtle'], ['golem', 'turtle', 'leaves']],
  sol_a1: [['avian', 'raptor'], ['avian', 'raptor'], ['avian', 'raptor']],
  sol_t1: [['cephalopod', 'jelly'], ['aquatic', 'manta'], ['aquatic', 'manta', 'bolts']],
  // 2. 벚빛 하나비 숲
  sol_g1: [['slime', 'sprout'], ['quadruped', 'deer'], ['quadruped', 'deer', 'petals']],
  sol_g2: [['slime', 'sprout'], ['biped', 'warrior'], ['biped', 'warrior', 'petals']],
  sol_g3: [['quadruped', 'bear'], ['quadruped', 'bear'], ['quadruped', 'bear', 'leaves']],
  sol_y2: [['float', 'butterfly'], ['float', 'butterfly'], ['biped', 'siren', 'lanterns']],
  sol_y3: [['biped', 'rabbit'], ['biped', 'rabbit'], ['biped', 'rabbit', 'crescent']],
  sol_a2: [['avian', 'raptor'], ['avian', 'raptor'], ['avian', 'raptor', 'petals']],
  sol_n1: [['cute', 'squirrel'], ['quadruped', 'canine'], ['quadruped', 'canine', 'tails3']],
  // 3. 자수정 시티 & 심층광산
  sol_e2: [['cute', 'mole'], ['cute', 'mole'], ['golem', 'titan', 'spikes']],
  sol_e3: [['golem', 'turtle'], ['biped', 'warrior'], ['golem', 'titan', 'spikes']],
  sol_s2: [['cute', 'squirrel'], ['golem', 'clock'], ['golem', 'clock', 'halo']],
  sol_s3: [['float', 'blade'], ['float', 'blade'], ['float', 'blade', 'halo']],
  sol_k1: [['avian', 'bat'], ['avian', 'bat'], ['dragon', 'wyvern', 'crescent']],
  sol_k2: [['quadruped', 'feline'], ['quadruped', 'feline'], ['quadruped', 'feline', 'crescent']],
  sol_l1: [['float', 'crystal'], ['float', 'crystal'], ['float', 'crystal', 'halo']],
  // 4. 황금 사원 오아시스
  sol_f1: [['quadruped', 'canine'], ['quadruped', 'canine'], ['biped', 'warrior', 'flames']],
  sol_f2: [['golem', 'turtle'], ['golem', 'turtle'], ['avian', 'raptor', 'flames']],
  sol_f3: [['quadruped', 'canine'], ['dragon', 'wyvern'], ['dragon', 'wyvern', 'flames']],
  sol_m1: [['cute', 'starter'], ['biped', 'warrior'], ['biped', 'warrior', 'flames']],
  sol_m2: [['golem', 'crab'], ['golem', 'crab'], ['golem', 'crab']],
  sol_m3: [['biped', 'rabbit'], ['biped', 'rabbit'], ['biped', 'warrior', 'flames']],
  // 5. 오로라 빙하 & 심해 아비스
  sol_i1: [['avian', 'penguin'], ['avian', 'penguin'], ['avian', 'penguin', 'halo']],
  sol_i2: [['aquatic', 'dolphin'], ['aquatic', 'dolphin'], ['aquatic', 'dolphin', 'halo']],
  sol_i3: [['avian', 'owl'], ['biped', 'siren'], ['biped', 'siren', 'halo']],
  sol_t2: [['cute', 'squirrel'], ['quadruped', 'feline'], ['quadruped', 'feline', 'bolts']],
  sol_t3: [['float', 'butterfly'], ['float', 'crystal'], ['float', 'crystal', 'bolts']],
  sol_k3: [['aquatic', 'fish'], ['aquatic', 'fish'], ['cephalopod', 'octo', 'lanterns']],
  // 6. 하늘나루 & 아스트랄 성채
  sol_d1: [['dragon', 'wyvern'], ['dragon', 'wyvern'], ['dragon', 'wyvern', 'halo']],
  sol_d2: [['dragon', 'wyvern'], ['dragon', 'wyvern'], ['dragon', 'cosmic', 'flames']],
  sol_d3: [['dragon', 'serpent'], ['dragon', 'serpent'], ['dragon', 'serpent', 'halo']],
  sol_l2: [['cute', 'sheep'], ['quadruped', 'deer'], ['quadruped', 'deer', 'halo']],
  sol_l3: [['float', 'crystal'], ['float', 'crystal'], ['float', 'seraph', 'halo']],
  sol_n2: [['cute', 'sheep'], ['avian', 'raptor'], ['quadruped', 'feline', 'halo']],
};

export const SOLARIS_NEW_CREATURES = {};
export const SOLARIS_NEW_ART = {};
export const SOLARIS_BIOME_EXTRAS = { coral: [], sakura: [], amethyst: [], golden: [], aurora: [], sky: [] };

for (const [prefix, biome, type, names, kinds, profile, art, lore] of FAMILIES) {
  const mvs = TYPE_MOVES[type] ?? TYPE_MOVES['빛'];
  const tiers = STAT_BASE[profile] ?? STAT_BASE.bal;
  const ids = [`${prefix}a`, `${prefix}b`, `${prefix}c`];
  const forms = SOLARIS_FORMS[prefix] ?? [['cute', 'starter'], ['quadruped', 'canine'], ['dragon', 'wyvern']];
  ids.forEach((id, stg) => {
    const [hp, atk, def, spa, spd, spe] = tiers[stg];
    const evolves = stg === 0 ? { to: ids[1], level: 72 } : stg === 1 ? { to: ids[2], level: 92 } : undefined;
    const learnset = stg === 0
      ? [[1, mvs[0]], [20, mvs[1]], [45, mvs[2]], [66, mvs[3]], [85, mvs[4]]]
      : stg === 1
        ? [[1, mvs[0]], [20, mvs[1]], [45, mvs[2]], [72, mvs[3]], [88, mvs[4]], [105, mvs[5]]]
        : [[1, mvs[1]], [45, mvs[2]], [72, mvs[3]], [92, mvs[4]], [115, mvs[5]]];
    SOLARIS_NEW_CREATURES[id] = {
      id,
      name: names[stg],
      type,
      kind: kinds[stg],
      hp, atk, def, spa, spd, spe,
      catchRate: stg === 0 ? 0.44 : stg === 1 ? 0.30 : 0.18,
      ...(evolves ? { evolves } : {}),
      learnset,
      description: stg === 0 ? `${lore} (솔라리스 고유 1단계)` : stg === 1 ? `${lore} 성좌의 빛을 받아 한층 강인해진 2단계 모습.` : `${lore} 솔라리스의 별빛이 극한까지 각성한 최종 진화체!`,
    };

    const headSz = stg === 0 ? 6.6 : stg === 1 ? 7.3 : 8.0;
    const bodySz = stg === 0 ? [5.4, 4.6] : stg === 1 ? [6.6, 5.5] : [7.8, 6.2];
    const extras = [...(art.extras ?? [])];
    if (stg >= 1 && !extras.includes('glow')) extras.push('glow');
    if (stg === 2 && !extras.includes('stars')) extras.push('stars');
    const [bodyType, subStyle, motif] = forms[stg] ?? forms[0];
    SOLARIS_NEW_ART[id] = {
      id,
      stage: stg,
      bodyType,
      subStyle,
      ...(motif ? { motif } : {}),
      pal: tone(art.pal[0], art.pal[1], art.pal[2]),
      belly: art.belly,
      accent: tone(art.acc[0], art.acc[1], art.acc[2]),
      wingPal: tone(art.acc[0], art.acc[1], art.acc[2]),
      ears: art.ears,
      tail: art.tail,
      ...(art.mouth ? { mouth: art.mouth } : {}),
      ...(art.legs ? { legs: art.legs } : {}),
      ...(art.bigTail || stg === 2 ? { bigTail: true } : {}),
      extras,
      head: headSz,
      body: bodySz,
      faceMask: stg >= 1,
      eyeColor: stg === 2 ? '#ffe860' : art.acc[1],
    };

    SOLARIS_BIOME_EXTRAS[biome].push(id);
  });
}
