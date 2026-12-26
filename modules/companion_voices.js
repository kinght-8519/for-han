(() => {
  'use strict';

  const name = 'companion_voices';
  const dock = [
    ['light_table', '灯箱', '把照片放到灯下'], ['chongqing_map', '重庆', '走过的重庆'],
    ['electronic_stub', '存根', '留一张存根'], ['darkroom_135', '暗房', '暗房'],
    ['mobius_splice', '莫比乌斯', '莫比乌斯']
  ];
  let ctx, root, drawer, list, previousFocus;
  let opened = false, tracks = [], playing = null;

  const css = `
    .ritual-layer.cv-book:not([hidden]){display:flex;align-items:stretch;justify-content:flex-end;overflow:hidden;opacity:1;pointer-events:auto;background:#040405ad;color:var(--ivory,#ebe5d9);font-family:var(--font-serif,serif);backdrop-filter:blur(7px)}
    .cv-book [hidden]{display:none!important}
    .cv-book button{margin:0;border:0;border-radius:0;padding:0;background:transparent;color:inherit;font:inherit;letter-spacing:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
    .cv-book button:focus-visible{outline:1px solid #dfc08d;outline-offset:2px}
    .cv-book .cv-page{box-sizing:border-box;width:min(100%,470px);height:100%;display:flex;flex-direction:column;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:thin;scrollbar-color:#5d5344 transparent;border-left:1px solid #d2ba8d2a;background:radial-gradient(ellipse 120% 70% at 0 100%,#392c1c45,transparent),#121214;box-shadow:-18px 0 70px #0006;animation:cv-page-in .46s cubic-bezier(.2,.8,.2,1);padding:calc(clamp(22px,6vh,64px) + env(safe-area-inset-top)) clamp(24px,6vw,42px) calc(20px + env(safe-area-inset-bottom))}
    .cv-book .cv-page>*{flex-shrink:0}
    .cv-book .cv-head,.cv-book .cv-fold,.cv-book .cv-audio{display:flex;align-items:center;justify-content:space-between}
    .cv-book .cv-head h2{margin:0;font:400 24px/1.5 var(--font-serif,serif);letter-spacing:.26em}
    .cv-book .cv-back{font-size:13px;letter-spacing:.1em;min-width:44px;height:44px;color:#d6cbbb}
    .cv-book .cv-intro{font-size:14px;line-height:2;letter-spacing:.07em;margin:14px 0 clamp(18px,5vh,42px);color:#c8bca9;text-wrap:balance}
    .cv-book .cv-list{padding-bottom:clamp(20px,6vh,60px)}
    .cv-book .cv-card{border-top:1px solid #d8c59424}
    .cv-book .cv-fold{width:100%;min-height:clamp(54px,9vh,78px);letter-spacing:.18em;font-size:16px;position:relative;gap:14px;text-align:left}
    .cv-book .cv-fold span{flex:1;white-space:nowrap}
    .cv-book .cv-fold small{font:12px/1.5 var(--font-serif,serif);letter-spacing:.06em;color:#b9ad99;text-align:right}
    .cv-book .cv-fold svg{width:13px;height:24px;fill:none;stroke:currentColor;color:#b79d72;stroke-width:1}
    .cv-book .cv-fold:after{content:'';width:12px;height:12px;margin-right:4px;background:linear-gradient(currentColor,currentColor) center/100% 1px no-repeat,linear-gradient(currentColor,currentColor) center/1px 100% no-repeat;color:#b79d72}
    .cv-book .cv-fold[aria-expanded=true]{color:#dfc08d}
    .cv-book .cv-fold[aria-expanded=true]:after{height:1px}
    .cv-book .cv-fold[aria-expanded=true] svg{fill:#dfc08d33}
    .cv-book .cv-content{padding:0 4px 22px 27px;animation:cv-read .4s ease-out}
    .cv-book .cv-content p{font-size:15px;line-height:2.05;letter-spacing:.05em;white-space:pre-line;margin:0;color:#e4dccf;user-select:text}
    .cv-book .cv-audio{height:44px;padding:0 16px 0 8px;gap:10px;color:#f6e2bc;font-size:13px;letter-spacing:.1em;margin-top:12px;text-align:left;border:1px solid #dfc08d7d;border-radius:99px;background:linear-gradient(115deg,#dfb77126,#b88c4614);transition:border-color .25s,background .25s}
    .cv-book .cv-audio[aria-pressed=true]{border-color:#e8cb99;background:linear-gradient(115deg,#e4be7842,#b88c4624)}
    .cv-book .cv-here{margin-left:8px;padding:2px 8px;border:1px solid #dfc08d85;border-radius:99px;font-style:normal;font-size:11px;letter-spacing:.08em;color:#f4d9a6;background:#dfc08d1f;vertical-align:1px}
    .cv-book .cv-audio svg{width:30px;height:30px;fill:none;stroke:currentColor;stroke-width:1;stroke-linejoin:round}
    .cv-book .cv-audio[aria-pressed=false] .cv-pause,.cv-book .cv-audio[aria-pressed=true] .cv-play{display:none}
    .cv-book .cv-films{display:grid;grid-template-columns:1fr auto;align-items:center;gap:clamp(8px,2.5vw,14px);margin-top:auto;margin-bottom:18px;animation:cv-read .42s .1s backwards}
    .cv-book .cv-feature{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:76px;border:1px solid #cda86a8c;border-radius:10px;color:#f5e1ba;background:linear-gradient(115deg,#49361f,#2a221a);font-size:clamp(16px,4.2vw,18px);letter-spacing:.09em}
    .cv-book .cv-feature small{color:#d9c4a0;font-size:12px;letter-spacing:.04em}
    .cv-book .cv-short{min-height:44px;padding-inline:.8em;border:1px solid #c5aa785c;border-radius:99px;color:#e2d1b4;font-size:clamp(12px,3.2vw,13px);letter-spacing:.02em}
    .cv-films button{white-space:nowrap;font-variant-numeric:tabular-nums;transition:border-color .25s}
    .cv-films button:is(:hover,:active){border-color:#dfc08d}
    .cv-book .cv-dock{border-top:1px solid #d8c5943d;display:grid;grid-template-columns:repeat(4,minmax(44px,1fr)) minmax(76px,1.5fr);align-items:center;padding-top:12px;color:#c5b9a6;letter-spacing:.08em;font-size:13px;line-height:1.6;animation:cv-read .42s .1s backwards}
    .cv-book .cv-dock button{min-height:44px;white-space:nowrap;position:relative;transition:color .22s}
    .cv-book .cv-dock button+button:before{content:'';background:#d8c59435;position:absolute;top:40%;bottom:40%;width:1px;left:0}
    .cv-book .cv-dock [data-open=mobius_splice]{color:#dedad3}
    @media(max-width:359px){.cv-book .cv-short{padding:.55em 1em}.cv-short span{display:block;font-size:11px;margin-top:2px}}
    .cv-book .cv-dock button:hover,.cv-book .cv-fold:hover{color:#efcf9c}
    @keyframes cv-page-in{from{opacity:.3;transform:translateX(10%)}}
    @keyframes cv-read{from{opacity:0;transform:translateY(-5px)}}
    @media(max-width:560px){.ritual-layer.cv-book:not([hidden]){align-items:flex-end}.cv-book .cv-page{height:auto;max-height:calc(100% - max(28px,env(safe-area-inset-top)));min-height:min(76%,680px);border:0;border-top:1px solid #d2ba8d38;padding-top:24px;animation-name:cv-rise}.cv-book .cv-list{padding-bottom:22px}.cv-book .cv-intro{margin-bottom:22px}}
    @media(max-height:625px){
      .cv-book .cv-page{padding-top:12px;padding-bottom:max(10px,env(safe-area-inset-bottom))}
      .cv-book .cv-intro{margin:6px 0 12px}
      .cv-book .cv-list{padding-bottom:12px}
      .cv-book .cv-films{margin-bottom:12px}
      .cv-book .cv-dock{padding-top:6px}
    }
    @keyframes cv-rise{from{opacity:.3;transform:translateY(10%)}}
    @media(prefers-reduced-motion:reduce){.cv-book *{animation:none!important}}
  `;

  function init(context) {
    ctx = context;
    root = ctx.ui.getOverlayRoot(name);
    root.classList.add('cv-book');
    root.setAttribute('aria-label', '书签伴读');
    const style = document.createElement('style');
    style.id = 'style-ritual-' + name;
    style.textContent = css;
    document.head.append(style);
    root.innerHTML = `
      <div class="cv-page">
        <div class="cv-head"><h2>书签伴读</h2><button type="button" class="cv-back">收好书签</button></div>
        <p class="cv-intro">涵，书签按顺序放好了。<br>翻到哪一页，就从哪里听我慢慢说。</p>
        <div class="cv-list"></div>
        <nav class="cv-films" aria-label="一起看电影">
          <button type="button" class="cv-feature" data-open="microfilm" aria-haspopup="dialog" aria-controls="filmLayer">
            <span><span class="film-mark" aria-hidden="true">▶</span> 一起看电影</span> <small>· 纪念微电影（3:20）</small>
          </button>
          <button type="button" class="cv-short" data-open="pendant" aria-haspopup="dialog" aria-controls="filmLayer">莫比乌斯彩蛋<span>（0:15）</span></button>
        </nav>
        <nav class="cv-dock" aria-label="放映厅收藏"></nav>
      </div>`;
    drawer = root.querySelector('.cv-page');
    list = root.querySelector('.cv-list');
    root.querySelector('.cv-back').onclick = () => ctx.nav.closeRitual(name);
    root.querySelector('.cv-feature').onclick = () => ctx.nav.openMicrofilm('main');
    root.querySelector('.cv-short').onclick = () => ctx.nav.openMicrofilm('pendant');
    root.addEventListener('click', e => { if (e.target === root) ctx.nav.closeRitual(name); });
    for (const [key, title, label] of dock) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.open = key;
      button.textContent = title;
      button.setAttribute('aria-label', label);
      button.title = label;
      button.onclick = () => {
        ctx.nav.closeRitual(name);
        ctx.nav.openRitual(key);
      };
      root.querySelector('.cv-dock').append(button);
    }
  }

  function setPlaying(track, value) {
    track.button.setAttribute('aria-pressed', String(value));
    track.button.querySelector('span').textContent = value ? '暂停' : track.audio?.ended ? '再听一遍' : '听我读';
    if (value && playing !== track) {
      playing = track;
      ctx.audio.duck(-10);
    } else if (!value && playing === track) {
      playing = null;
      ctx.audio.duck(0);
    }
  }

  function pause(track) {
    track.audio?.pause();
    setPlaying(track, false);
  }

  function release(track) {
    const audio = track.audio;
    if (!audio) return;
    track.audio = null;
    audio.onloadedmetadata = audio.oncanplay = audio.onplaying = audio.onpause = audio.onended = audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  function probe(track, files) {
    // 离线包给出实存文件；不对空目录轮询，也不向本地文件发跨域请求。
    const url = files.shift();
    if (!url || !opened) return;
    const audio = track.audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = audio.oncanplay = () => {
      if (opened && track.audio === audio && audio.duration > 0) track.button.hidden = false;
    };
    audio.onplaying = () => {
      if (opened && track.audio === audio && !audio.paused) setPlaying(track, true);
    };
    // 保留录音的呼吸和按停声。全程只跟随媒体事件，不按文稿长度计时。
    audio.onpause = audio.onended = () => {
      if (track.audio === audio && (audio.paused || audio.ended)) setPlaying(track, false);
    };
    audio.onerror = () => {
      if (!opened || track.audio !== audio) return;
      setPlaying(track, false);
      track.button.hidden = true;
      release(track);
      probe(track, files);
    };
    audio.src = url;
    audio.load();
  }

  function toggleAudio(track) {
    const audio = track.audio;
    if (!audio) return;
    if (!audio.paused && !audio.ended) { pause(track); return; }
    for (const other of tracks) if (other !== track) pause(other);
    audio.play().catch(() => {
      if (track.audio === audio && audio.paused) setPlaying(track, false);
    });
  }

  function fold(track, expand) {
    track.fold.setAttribute('aria-expanded', String(expand));
    track.content.hidden = !expand;
    if (!expand) pause(track);
    else if (track.files.length && !track.audio) probe(track, track.files);
  }

  function bookmark(card, i) {
    const el = document.createElement('div');
    el.className = 'cv-card';
    el.innerHTML = `
      <button type="button" class="cv-fold" aria-expanded="false" aria-controls="cv-note-${i}">
        <svg aria-hidden="true" viewBox="0 0 14 24"><path d="M1 1H13V22L7 17 1 22Z"/><path d="M4 5H10"/></svg>
        <span>书签${'一二三四'[i]}</span><small></small>
      </button>
      <div class="cv-content" id="cv-note-${i}" hidden><p></p>
        <button type="button" class="cv-audio" aria-pressed="false" hidden>
          <svg aria-hidden="true" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15"/><path class="cv-play" d="M13 10L22 16 13 22Z"/><path class="cv-pause" d="M13 10V22M19 10V22"/></svg>
          <span>听我读</span>
        </button>
      </div>`;
    const track = { fold: el.querySelector('.cv-fold'), content: el.querySelector('.cv-content'), button: el.querySelector('.cv-audio'), audio: null };
    const idx = ctx.state?.activeIndex ?? 0;
    const activeReel = idx < 2 ? 0 : idx < 4 ? 1 : idx < 8 ? 2 : 3;
    if (i === activeReel) {
      const badge = document.createElement('em');
      badge.className = 'cv-here';
      badge.textContent = '当前这一幕';
      track.fold.querySelector('span').append(badge);
    }
    track.fold.querySelector('small').textContent = card.pageHint || '';
    track.content.querySelector('p').textContent = card.note;
    track.fold.onclick = () => {
      const expand = track.content.hidden;
      for (const other of tracks) fold(other, other === track && expand);
      if (expand) el.scrollIntoView({ block: 'nearest' });
    };
    track.button.onclick = () => toggleAudio(track);
    list.append(el);
    const base = `./assets/voices/voice_0${i + 1}`;
    const index = window.__AVAILABLE_MEDIA__;
    // 清单由构建器对实物逐项校验。清单缺失时保留文稿，杜绝猜路径、发 404。
    track.files = [card.audio || base + '.mp3', card.audioAlt || base + '.m4a']
      .filter(file => Array.isArray(index) && index.includes(file));
    return track;
  }

  function open() {
    if (opened) return;
    opened = true;
    document.getElementById('companionOpenBtn')?.classList.remove('unread');
    previousFocus = document.activeElement;
    const data = ctx.data || window.__CINEMA_DATA__;
    tracks = data.companionReels.flatMap(reel => reel.cards || [reel]).slice(0, 4).map(bookmark);
    root.hidden = false;
    drawer.scrollTop = 0;
    root.querySelector('.cv-back').focus({ preventScroll: true });
  }

  function close() {
    if (!opened) return;
    opened = false;
    for (const track of tracks) { pause(track); release(track); }
    tracks = [];
    list.replaceChildren();
    root.hidden = true;
    previousFocus?.focus({ preventScroll: true });
  }

  window.CINEMA.registerRitual(name, { init, open, close, isOpen: () => opened });
})();
