(() => {
  'use strict';
  const portrait = 2 / 3, landscape = 3 / 2;
  const scenes = [
    {
      id: 'S01A', date: '2024.04.25', place: '重庆 融创', aspect: portrait,
      art: './assets/S01A_P006_torn_whitehorse.webp', raw: './assets/raw/S01A_P006_raw.webp',
      caption: '那天游乐场的灯泡一直没亮。我把你和那片阴天，一起留在了这张照片里。', hint: '轻划画面，或拧动发条'
    },
    {
      id: 'S01B', date: '2024.04.25', place: '重庆 融创', aspect: portrait,
      art: './assets/S01B_P006_4panel_manga.webp', raw: './assets/raw/S01A_P006_raw.webp',
      caption: '我把那天的照片一格一格排好，想陪你再坐一会儿。', hint: '轻划画面'
    },
    {
      id: 'S04', date: '2024.06.22', place: '重庆 融创', aspect: landscape,
      art: './assets/S04_P013_starry_waterfall.webp', raw: './assets/S04_P013_day_waterfall.webp', rawAlt: './assets/raw/S04_P013_raw.webp',
      caption: '那天我和你连着玩了两趟激流勇进。头发和镜片全淋透了，你还在笑。', hint: '轻划画面'
    },
    {
      id: 'S08B', date: '2024 春夏', place: '重庆 游乐园', aspect: landscape,
      art: './assets/S08B_U01_spring_train.webp', raw: './assets/raw/S08B_U01_raw.webp',
      caption: '我记得蓝色路牌背后的假墙，也记得那天和你一起坐过的车。', hint: '轻划画面'
    },
    {
      id: 'S06', date: '2025.03.09', place: '重庆', aspect: landscape,
      art: './assets/S06_P020_P021_kiss_origami.webp', raw: './assets/raw/S06_P021_raw.webp', rawAlt: './assets/raw/S06_P020_raw.webp',
      caption: '我还记得书柜前偷亲的那个午后。两张照片，隔了85秒。', hint: '轻划画面'
    },
    {
      id: 'S08C', date: '2025 夏夜', place: '重庆', aspect: portrait,
      art: './assets/S08C_U02_shrimp_feast.webp', raw: './assets/raw/S08C_U02_raw.webp',
      caption: '那天夏夜，我低头替你剥虾。现在看照片，还记得栏杆外那串灯。', hint: '轻划画面'
    },
    {
      id: 'S08A', date: '2026.05.03', place: '重庆 虎溪', aspect: portrait,
      art: './assets/S08A_P050_huxi_cape.webp', raw: './assets/raw/S08A_P050_raw.webp',
      caption: '虎溪的晚风有点凉。我把格纹衬衫脱给你披着，你在后座靠着我偷笑。', hint: '轻划画面'
    },
    {
      id: 'S09', date: '2024.04 — 2026.05', place: '重庆', aspect: landscape,
      art: './assets/S09_P008_P055_uniform_thread.webp', raw: './assets/raw/S09_uniform_raw.webp',
      caption: '从初中红校服到高中深蓝，我和你留下的照片，慢慢装满了两年。', hint: '轻划画面'
    },
    {
      id: 'S02', date: '2026.06.10', place: '重庆 大石坝', aspect: landscape,
      art: './assets/S02_P069_cinema_boom.webp', raw: './assets/raw/S02_P069_raw.webp',
      caption: '影院熄灯那一秒，你靠在我肩头没说话。我也没说，就和你一起看着银幕。', hint: '移动手指细看，或长按画面'
    },
    {
      id: 'S03', date: '2026.09.25', place: '重庆 彩云湖', aspect: landscape,
      art: './assets/S03_P117_caiyun_sea.webp', raw: './assets/raw/S03_P117_raw.webp',
      caption: '你靠在我肩上那一会儿，彩云湖的晚风，我到现在还记得。', hint: '轻划画面'
    },
    {
      id: 'S05', date: '2026.11.14', place: '重庆 时代天街', aspect: portrait,
      art: './assets/S05_P138_P139_escher_pillars.webp', raw: './assets/raw/S05_P138_raw.webp', rawAlt: './assets/raw/S05_P139_raw.webp',
      caption: '这两张照片隔了81秒。我和你站在同一根柱子旁，像在平行时空里。', hint: '轻划画面'
    },
    {
      id: 'S07', date: '2024.06 — 2026.12', place: '重庆 华轩路', aspect: landscape,
      art: './assets/S07_huaxuan_910days.webp', raw: './assets/raw/S07_huaxuan_raw.webp',
      caption: '同一条华轩路，我和你走了910天。我还记得那几扇亮着灯的窗。', hint: '轻划画面'
    },
    {
      id: 'S10', date: '2026 黄昏', place: '重庆 山城', aspect: landscape,
      art: './assets/S10_U03_rooftop_floating_city.webp', raw: './assets/raw/S10_U03_raw.webp',
      caption: '夕阳落下去很快，你笑着转过头的这一刻，我想多看一会儿。', hint: '轻划画面'
    }
  ];
  scenes.forEach((s, i) => {
    s.code = String(i + 1).padStart(2, '0');
    s.reel = `REEL 0${i < 4 ? 1 : i < 8 ? 2 : 3}`;
    const labelDate = ['S09','S07'].includes(s.id) ? '2024 — 2026' : s.date;
    s.indexLabel = `${labelDate} · ${s.place}${i === 1 ? ' · 续' : ''}`;
    s.rawAlt ??= null;
  });

  const companionReels = [
    ['书签一', '前两幕', 'S01A', 28, '翻相册第一眼就撞见红光那件红校服了。戴好耳机慢慢往后滑，第一页左下角那个小发条也可以拧拧看。'],
    ['书签二', '激流勇进与游乐园', 'S04', 32, '那天忘带学生证真挺离谱的，辛苦你在地铁口站着等我。后面那张很土的路牌，滑开看看我怎么把它救回来的。'],
    ['书签三', '中段日常', 'S06', 38, '书柜前那页点一下画面会换张，滑开有小惊喜；再往后还有虎溪后座披衬衫和两件校服那两页，录音里没剧透，你自己翻着看。'],
    ['书签四', '最后五幕', 'S02', 56, '最后这几页慢点翻就好。大石坝电影院那一页可以按住屏幕一两秒试试；整本看完以后，后面还藏着给你的散场小电影和那枚环。']
  ].map(([cue, pageHint, sceneId, durationSec, note], i) => {
    const code = `0${i + 1}`, file = `./assets/voices/voice_${code}`;
    return { code, cue, title: cue, pageHint, sceneId, durationSec, note, voiceLabel: `我的伴读 · ${code}`, audio: `${file}.mp3`, audioAlt: `${file}.m4a` };
  });

  // 逐张核对原片定位；相机未写海拔的点留空，不用附近照片的读数补齐。
  const mapNodes = [
    ['P006', 'S01A', '融创渝乐小镇', '2024.04.25', 29.631718, 106.356692, 286.6, '我记得那天是阴天。'],
    ['P008', 'S09', '融创 · 红校服', '2024.04.25', 29.634595, 106.358534, null, '我还留着你穿红校服的照片。'],
    ['P013', 'S04', '融创文旅城', '2024.06.22', 29.634339, 106.356580, null, '那天我和你连着玩了两趟激流勇进。'],
    ['P050', 'S08A', '虎溪 · 景阳路', '2026.05.03', 29.610389, 106.310139, 289.6, '那件格纹衬衫，我还记得。'],
    ['P069', 'S02', '大石坝', '2026.06.10', 29.573628, 106.493686, null, '我也没说，就和你一起看着银幕。'],
    ['P117', 'S03', '彩云湖', '2026.09.25', 29.513858, 106.483436, 244.3, '我想再和你走一遍长廊。'],
    ['P138', 'S05', '龙湖时代天街', '2026.11.14', 29.536475, 106.509825, null, '我和你站在同一根柱子旁。'],
    ['P144', 'S07', '华轩路', '2026.12.16', 29.540106, 106.485928, 352.7, '那晚十一点多，我们还在路上。']
  ].map(([id, sceneId, place, date, lat, lon, alt, note]) => ({ id, sceneId, place, name: place, date, lat, lon, lng: lon, alt, altitude: alt, note }));

  const endingCopy = {
    missingTitle: '缺的一格',
    missing: '那些趁家里睡着后半夜偷偷溜出来的凌晨，几乎都没留下照片。\n最长的一次，我们在公园里一直逛到了天亮。',
    photographer: '摄影', before: '我', after: '你', goodnight: '早点睡。'
  };
  // 从斜扣的下端往上读；书柜、窗边等记忆只留日期和题签，不补猜定位。
  const mobiusGems = [
    '2024.04.25 · 融创旋转木马',
    '2024.06.22 · 激流勇进',
    '2025.03.09 · 书柜前八十五秒',
    '2025.10.06 · 时代天街小恐龙',
    '2026.05.03 · 虎溪晚风后座',
    '2026.05.23 · 窗边深蓝校服',
    '2026.06.10 · 大石坝熄灯银幕',
    '2026.09.25 · 彩云湖傍晚浪声',
    '2026.11.14 · 时代天街平行白柱',
    '2026.12.16 · 华轩路九百一十天'
  ];
  const mobiusCopy = {
    line: '我把胶片拧了半圈，让我们的第一张照片，挨着最后一张。',
    entry: '看回忆凝成这枚环', hint: '把首尾两段胶片轻轻拉到一起',
    ends: [{ id:'S01A', label:'2024.04.25 · 红校服' }, { id:'S10', label:'2026 黄昏 · 重庆' }],
    joined: ['2024 的红校服和 2026 的夕阳，原来一直在同一面胶片上。', '往后的日子，我们接着一圈一圈往后拍。'],
    back: '回到散场', replay: '从第一幕重映'
  };
  // 票面、散场和存根共用 240 × 194 印版。环心 (116,116)，扣轴从 (139,77) 指向 (166,21)。
  const mobiusMark = {
    left: 'M148 50 C138 45 127 43 116 43 A73 73 0 0 0 85 182 Q97 175 116 166 A50 50 0 1 1 148 77 Z',
    right: 'M148 50 A73 73 0 0 1 85 182 Q97 175 116 166 A50 50 0 0 0 148 77 Z',
    rim: 'M146 52 A71 71 0 0 0 84 179 C113 182 156 165 166 130 M65 122 A51 51 0 0 1 146 74 M180 91 Q186 104 186 119',
    bevel: 'M48 100 C58 63 103 42 146 61 C113 49 77 64 67 99 Q58 92 48 100 Z M68 134 C90 181 160 175 166 119 C170 148 144 180 110 182 C89 180 74 159 68 134 Z',
    clasp: 'M75 37 A9 9 0 1 1 75 55 A9 9 0 1 1 75 37 M75 41 A5 5 0 1 0 75 51 A5 5 0 1 0 75 41 M172 2 A8 8 0 1 1 172 18 A8 8 0 1 1 172 2 M172 5.5 A4.5 4.5 0 1 0 172 14.5 A4.5 4.5 0 1 0 172 5.5 M130 75 L159 15 Q160 12 164 14 L175 19 Q178 21 176 24 L147 84 Q146 87 142 85 L132 80 Q128 79 130 75 Z',
    flare: 'M160 22 Q161 32 171 33 Q161 34 160 44 Q159 34 149 33 Q159 32 160 22 Z'
  };
  const credits = {
    title: '致 涵 · 私人放映记录', subtitle: '2024 — 2026 · 重庆',
    blocks: [
      { role: '献给', lines: ['涵'] }, { role: '出演与记录', lines: ['你和我'] },
      { role: '重庆足迹', lines: [
        '2024.04.25 · 融创渝乐小镇', '2024.06.19 · 九龙坡 华轩路', '2024.06.22 · 融创文旅城',
        '2025.03.09 · 书柜前的午后', '2025.07.09 · 九龙坡 华轩路', '2026.05.03 · 虎溪 景阳路',
        '2026.05.23 · 高中教室窗边', '2026.06.10 · 大石坝 电影院', '2026.09.25 · 彩云湖 红木长廊',
        '2026.11.14 · 龙湖时代天街', '2026.12.16 · 华轩路 冬夜'
      ] }
    ],
    letter: '涵，从融创那个阴天，到华轩路的冬夜，这些照片我又看了一遍。好多没来得及摆好姿势的瞬间，我都想留着。以后的日子，我想和你一格一格接着拍。', fin: '完'
  };
  const films = {
    main: { title: '纪念微电影', h264: './assets/video/for_han_film_720p_web.mp4', hevc: './assets/video/for_han_film_web_hevc.mp4' },
    pendant: { title: '莫比乌斯吊坠', h264: './assets/video/for_han_mobius_pendant_web_hd.mp4', hevc: './assets/video/for_han_mobius_pendant_web_hevc.mp4' }
  };
  // 清单保留原路径，网络请求用版本号隔离旧电影与旧配乐的浏览器缓存。
  const mediaURL = path => location.protocol === 'file:' ? path : `${path}?v=3`;
  const ui = { autoCinemaStart: '自动', autoCinemaPause: '暂停', autoCinemaResume: '继续', nextScene: '下一幕', entryLabel: '继续看' };
  window.__CINEMA_DATA__ = { title: '致 涵', defaultSceneId: 'S01A', scenes, companionReels, mapNodes, endingCopy, mobiusCopy, mobiusGems, mobiusMark, credits, films, mediaURL, ui };
})();
