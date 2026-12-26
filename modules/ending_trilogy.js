(() => {
  'use strict';

  const name = 'ending_trilogy';
  const bestPhoto = './assets/darkroom/photo_by_you_best.webp';
  const wishes = ['我会永远陪着你。','我会记住每一个瞬间。','我会给你所有美好的明天。'];
  const duration = [0, 9400, 8200, 8300];
  const timers = new Set();
  let ctx, root, screen, stage, pinned, changing, reduced;

  const css = `
    section[data-ritual="ending_trilogy"] { background:#0B0B0D; color:#ebe5d9; }
    section[data-ritual="ending_trilogy"][data-stage="3"] { background:#110f0e; }
    section[data-ritual="ending_trilogy"][data-stage="4"] { background:#F3EFE7; color:#1C1A17; --et-width:min(82vw,270px);
      animation:et-lights 2.5s cubic-bezier(.42,0,.36,1) both; }
    .et-screen { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center;
      justify-content:center; text-align:center; box-sizing:border-box; touch-action:manipulation;
      -webkit-tap-highlight-color:transparent; user-select:none; -webkit-user-select:none;
      padding:max(14px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right))
              max(14px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));
      font:400 clamp(14px,4.1vw,21px)/1.95 var(--font-serif,"Songti SC",STSong,SimSun,serif);
      letter-spacing:.055em; outline:none; }
    .et-screen[role=button] { cursor:pointer; }
    .et-screen p { margin:0; font:inherit; color:inherit; }
    .et-screen.et-cut { animation:et-out .36s ease both; }
    .et-screen .et-in { animation:et-in 1.3s var(--at,0s) ease both; }
    .et-screen .et-title { font:400 .8em/1.6 var(--font-serif); color:#cdb58a; letter-spacing:.32em;
      padding-left:.32em; margin:0 0 clamp(16px,4vh,42px); }
    .et-screen .et-story { text-wrap:balance; max-width:24em; margin-bottom:clamp(16px,5vh,56px); }
    .et-story span { display:block; }
    .et-story > span:last-child { margin-top:.9em; }
    .et-screen .et-cell { position:relative; display:grid; place-items:center;
      width:min(76vw,47vh,428px); aspect-ratio:40/35; flex:none; }
    .et-cell canvas { width:100%; height:100%; position:absolute; inset:0; }
    .et-cell span { position:relative; z-index:1; font-size:.9em; letter-spacing:.13em; color:#e0d7c6; }
    .et-screen .et-credit { font-size:clamp(26px,7vw,46px); line-height:1.5; letter-spacing:.14em;
      margin-bottom:4vh; animation:et-credit 1.1s 2.45s cubic-bezier(.42,0,.2,1) both; }
    .et-credit span { display:inline-block; position:relative; text-align:left; width:1.14em; height:1.5em; vertical-align:bottom; }
    .et-credit span::after { content:''; position:absolute; top:22%; bottom:22%; right:-.05em;
      width:1px; background:#dfc08d; animation:et-cursor .66s steps(1) 4 forwards; }
    .et-credit span:empty::after { right:100%; }
    .et-screen .et-print { display:grid; place-items:center; width:100%; height:46vh; }
    .et-screen .et-print:not([aria-hidden]) { animation:et-develop 2.25s .65s both; }
    .et-screen [aria-hidden=true]:is(.et-print,.et-caption) { visibility:hidden; }
    .et-print .et-cell,.et-print img { grid-area:1 / 1; }
    .et-print img { display:block; box-sizing:border-box; max-height:46vh; max-width:min(78vw,580px);
      width:auto; height:auto; background:#ebe4d6; border:clamp(4px,.9vh,10px) solid #ebe4d6;
      box-shadow:0 4px 26px #0007; transform:rotate(-1.2deg); }
    .et-screen .et-caption { margin-top:5vh; font-size:.96em; text-wrap:balance; --at:1.95s; }
    .et-draft { display:flex; flex-direction:column; align-items:center; transition:opacity .64s ease; }
    .et-draft.et-fading { opacity:0; }
    .et-screen .et-line { position:relative; font-size:clamp(18px,5.2vw,30px); letter-spacing:.13em;
      line-height:2.55; transition:color .65s; }
    .et-screen .et-line.et-marked { color:#afa397; }
    .et-line svg { position:absolute; width:116%; height:.94em; top:32%; left:-8%; overflow:visible;
      clip-path:inset(0 100% 0 0); }
    .et-marked svg { animation:et-strike var(--stroke) cubic-bezier(.3,.04,.38,.98) both; }
    .et-screen .et-truth { padding-left:.55em; font-size:clamp(27px,7.5vw,46px); line-height:1.6;
      letter-spacing:.18em; animation-duration:1.08s; }
    .et-screen .et-house { font-size:clamp(23px,6.2vw,36px); letter-spacing:.18em; padding-left:.55em; --at:1.1s; }
    .et-screen .et-signature { letter-spacing:.15em; font-size:clamp(13px,3.5vw,17px); color:#736656;
      margin:.55em 0 clamp(12px,3.4vh,38px); line-height:1.5; --at:1.45s; }
    .et-screen .et-film { display:flex; align-items:center; justify-content:center; gap:.6em; flex:none;
      width:var(--et-width); min-height:clamp(50px,7.6vh,60px); border-radius:3em; background:#1C1A17; color:#F3EFE7;
      font-size:clamp(16px,4.35vw,19px); letter-spacing:.09em; white-space:nowrap;
      box-shadow:0 4px 13px #3827171c; animation:et-doors 1.12s 2s both; transition:background-color .26s; }
    .et-film small { font-size:.8em; letter-spacing:.055em; color:#e2ceb0; }
    .et-film:focus-visible { outline:2px solid #574d3f; outline-offset:4px; }
    .et-screen .et-film:is(:hover,:active) { background:#383027; }
    .et-screen .et-exits { display:flex; justify-content:center; flex:none; flex-wrap:wrap; align-items:center; color:#534b40;
      margin-top:clamp(14px,3.5vh,40px); animation:et-doors .98s 2.5s both; }
    @keyframes et-doors { from { visibility:hidden; opacity:0; } to { visibility:visible; opacity:1; } }
    .et-exits button { appearance:none; cursor:pointer; border:none; background:none; border-radius:0;
      box-shadow:none; font:400 clamp(13px,3.7vw,16px)/1.5 var(--font-serif,"Songti SC",SimSun,serif);
      min-height:clamp(44px,6.6vh,60px); padding:0 1em; margin:0; letter-spacing:.08em; color:inherit; }
    .et-exits button:hover { text-decoration:underline; text-underline-offset:.4em; text-decoration-thickness:1px; }
    .et-exits button:focus-visible { outline:1px solid currentColor; }
    .et-exits span { position:relative; }
    .et-exits span::before { content:''; position:absolute; border-radius:50%; height:5px; width:5px;
      background:#831e20; left:-.9em; top:calc(50% - 2px); }
    @keyframes et-in { from { opacity:0; } to { opacity:1; } }
    @keyframes et-out { to { opacity:0; } }
    @keyframes et-lights { from { background-color:#110f0e; } to { background-color:#F3EFE7; } }
    @keyframes et-cursor { 0% { opacity:1; } 64%,100% { opacity:0; } }
    @keyframes et-credit { from { transform:translateY(calc(27.5vh + .34em)); } to { transform:none; } }
    @keyframes et-develop { from { opacity:0; filter:sepia(1) brightness(.35); } to { opacity:1; filter:none; } }
    @keyframes et-strike { from { clip-path:inset(0 100% 0 0); } to { clip-path:inset(0); } }
    @media(max-height:560px) {
      [data-stage="4"] .et-screen { overflow-y:auto; justify-content:safe center; }
      .et-screen .et-signature { margin:0 0 6px; }
      .et-screen .et-exits { margin-top:4px; }
      .et-screen .et-film { min-height:44px; }
    }
    @media(max-height:490px) {
      .et-screen { font-size:clamp(13px,4.4vh,17px); line-height:1.55; }
      .et-screen .et-title { margin-bottom:1vh; }
      .et-screen .et-story { margin-bottom:3vh; max-width:36em; }
      .et-story > span:last-child { margin-top:.4em; }
      .et-screen .et-credit { font-size:clamp(20px,7vh,29px); }
      .et-screen .et-line { line-height:2; font-size:clamp(17px,5vh,24px); }
      .et-screen .et-truth { font-size:clamp(23px,7vh,32px); }
      .et-screen .et-house { font-size:21px; line-height:1.3; }
    }
    @media(prefers-reduced-motion:reduce) {
      section[data-ritual="ending_trilogy"][data-stage="4"],.et-screen *,.et-credit span::after {
        animation-duration:1ms!important; animation-delay:0s!important; transition:none!important; }
    }
  `;

  function later(delay, fn) {
    const id = setTimeout(() => { timers.delete(id); fn(); }, delay);
    timers.add(id);
  }

  function stop() {
    timers.forEach(clearTimeout);
    timers.clear();
  }

  // 35 毫米片宽，36×24 画幅，双边八孔；按每毫米 24 像素画一格。
  function blankFrame() {
    const c = document.createElement('canvas');
    c.width=960; c.height=840;
    c.setAttribute('aria-hidden','true');
    const g=c.getContext('2d');
    g.scale(24,24);
    const base=g.createLinearGradient(0,0,38,35);
    base.addColorStop(0,'#544135'); base.addColorStop(.4,'#302622'); base.addColorStop(1,'#4b3b31');
    g.fillStyle=base; g.fillRect(0,0,40,35);
    const shadow=g.createRadialGradient(21,18,2,20,17.5,21);
    shadow.addColorStop(0,'#211c19'); shadow.addColorStop(1,'#0d0d0d');
    g.fillStyle=shadow; g.fillRect(2,5.5,36,24);
    g.fillRect(0,5.5,.65,24); g.fillRect(39.35,5.5,.65,24);
    g.strokeStyle='#d5a6754d'; g.lineWidth=.04; g.strokeRect(2,5.5,36,24);
    g.fillStyle='#d2a16f'; g.font='.88px monospace';
    g.fillText('13',3,1.36); g.fillText('13A',32,34.43);
    g.fillText('12  27',31.6,1.36);
    g.beginPath(); g.moveTo(5,.65); g.lineTo(6.45,1); g.lineTo(5,1.31); g.fill();
    for (let i=0;i<44;i++) g.fillRect(3+i*.18,33.8,i%3 ? .06 : .13,.66);
    for (let i=0;i<36000;i++) {
      g.fillStyle=i%2 ? '#ffe9bb0c' : '#08060926';
      g.fillRect(Math.random()*40,Math.random()*35,.05,.05);
    }
    for (let i=0;i<8;i++) for (const y of [3.18,31.82]) {
      const x=3.375+4.75*i;
      g.beginPath();
      if (g.roundRect) g.roundRect(x-1.395,y-.99,2.79,1.98,.46);
      else g.rect(x-1.395,y-.99,2.79,1.98);
      g.strokeStyle='#b99567'; g.lineWidth=.065; g.stroke();
      g.globalCompositeOperation='destination-out'; g.fillStyle='#000'; g.fill();
      g.globalCompositeOperation='source-over';
    }
    return c;
  }

  function missing() {
    screen.innerHTML=`<h2 class="et-title et-in">缺的一格</h2>
      <p class="et-story"><span class="et-in">那些趁家里睡着后半夜偷偷溜出来的凌晨，<span class="et-in" style="--at:1.15s">几乎都没留下照片。</span></span><span class="et-in" style="--at:2.55s">最长的一次，我们在公园里一直逛到了天亮。</span></p>
      <div class="et-cell et-in" style="--at:.5s"><span class="et-in" style="--at:4.65s">这一格先空着。</span></div>`;
    screen.querySelector('.et-cell').prepend(blankFrame());
  }

  async function develop(slot) {
    // 元数据只用于识别打包照片，绝不把原始路径、图注写进页面。
    let data;
    try { data=window.__PHOTO_BY_YOU_DATA__ ?? await ctx.ui.loadJsonAsset('./assets/data/photo_by_you.json','__PHOTO_BY_YOU_DATA__'); }
    catch { data=window.__PHOTO_BY_YOU_DATA__; }
    if (!slot.isConnected) return;
    const file=String(data?.best?.file || data?.best?.path || '').split(/[\\/]/).pop();
    const available=window.__AVAILABLE_MEDIA__;
    let src=bestPhoto;
    if (Array.isArray(available)) {
      const local='./assets/darkroom/'+file;
      if (/^photo_by_you_[a-z0-9_-]+\.webp$/i.test(file) && available.includes(local)) src=local;
      if (!available.includes(src)) return;
    } else if (data?.best===null) return;
    const img=new Image();
    img.alt='你拍下的我';
    img.decoding='async';
    img.onload=()=>{ if (slot.isConnected && img.naturalWidth) slot.replaceChildren(img); };
    img.onerror=()=>img.remove();
    img.src=src;
  }

  function photographer() {
    screen.innerHTML=`<p class="et-credit">摄影：<span>我</span></p>
      <div class="et-print" aria-hidden="true"><div class="et-cell"></div></div>
      <p class="et-caption" aria-hidden="true">这三年里，原来你也一直偷偷拍着我。</p>`;
    const who=screen.querySelector('.et-credit span'), slot=screen.querySelector('.et-print');
    const credit=()=>{
      who.textContent='你';
      slot.removeAttribute('aria-hidden');
      const note=screen.querySelector('.et-caption');
      note.removeAttribute('aria-hidden');
      note.classList.add('et-in');
    };
    if (reduced) credit();
    else {
      later(1300,()=>{ who.textContent=''; });
      later(2060,credit);
    }
    develop(slot);
  }

  // 分成主笔、复擦、断续的铅粉三层。每行的落笔、拐点和收笔都不同。
  function graphite(i) {
    const paths=[
      'M3 18 Q53 9 101 12 T204 9 Q252 7 298 10',
      'M1 10 C65 14 74 8 138 12 S227 10 299 6',
      'M4 17 Q64 11 149 11 Q251 9 295 13'
    ];
    return `<svg viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke-linecap="round">
      <path d="${paths[i]}" stroke="#8e261c" stroke-width="3.8" opacity=".8"/>
      <path d="${paths[i]}" transform="translate(1 -1)" stroke="#de543b" stroke-width="2" stroke-dasharray="29 .7 6 .4 13 .6 39 1"/>
      <path d="${paths[i]}" transform="translate(-2 1.9)" stroke="#e05840" stroke-width=".85" stroke-dasharray="8 3 1 2 24 1 9 .9"/>
      <path d="${paths[i]}" transform="translate(3 -2.7)" stroke="#e35a3b" stroke-width=".65" stroke-dasharray="1 2 3 5 .8 .8"/>
    </svg>`;
  }

  function pencil() {
    const clean=()=>{ screen.innerHTML='<p class="et-truth et-in">早点睡。</p>'; };
    if (reduced) return clean();
    const draft=document.createElement('div');
    draft.className='et-draft';
    draft.innerHTML=wishes.map((line,i)=>`<p class="et-line" style="--stroke:${[330,270,500][i]}ms">${line}${graphite(i)}</p>`).join('');
    screen.replaceChildren(draft);
    // 三笔按母带分段同步，擦去草稿后才把最后一句交给读屏。
    draft.querySelectorAll('.et-line').forEach((line,i)=>{
      later([810,1510,2210][i],()=>{
        line.classList.add('et-marked');
        ctx.audio.playFoley('red_pencil_strike',{stroke:i});
      });
    });
    later(2960,()=>draft.classList.add('et-fading'));
    later(3640,clean);
  }

  function silverMark() {
    const m=ctx.data.mobiusMark;
    const stones=ctx.ticket.gemCenters.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.8"/>`).join('');
    return `<svg viewBox="28 -4 176 202" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="et-foil" x1="0" y1="0" x2="1" y2=".5">
          <stop stop-color="#505a64"/><stop offset=".15" stop-color="#f9fcff"/><stop offset=".29" stop-color="#969ea6"/>
          <stop offset=".52" stop-color="#56616e"/><stop offset=".75" stop-color="#c6cbd0"/>
          <stop offset=".9" stop-color="#fff"/><stop offset="1" stop-color="#6d7784"/>
        </linearGradient>
        <linearGradient id="et-fold" x2=".25" y2="1">
          <stop stop-color="#8b9198"/><stop offset=".42" stop-color="#f8fcff"/><stop offset=".69" stop-color="#7b828b"/>
          <stop offset=".9" stop-color="#d8dfe5"/><stop offset="1" stop-color="#6a727b"/>
        </linearGradient>
        <linearGradient id="et-bail" gradientUnits="userSpaceOnUse" x1="133" y1="67" x2="150" y2="75.2">
          <stop stop-color="#636673"/><stop offset=".12" stop-color="#e7eaf1"/>
          <stop offset=".35" stop-color="#717986"/><stop offset=".66" stop-color="#505664"/>
          <stop offset=".9" stop-color="#f9fbff"/><stop offset="1" stop-color="#858b98"/>
        </linearGradient>
      </defs>
      <g stroke="#525e6cb3" stroke-width="1.4" stroke-linejoin="round">
        <path d="${m.left}" fill="url(#et-foil)"/><path d="${m.right}" fill="url(#et-fold)"/>
        <path d="${m.bevel}" fill="url(#et-fold)" stroke="none"/><path d="${m.rim}" stroke="white" stroke-width="1.8"/>
        <path d="${m.clasp}" fill="url(#et-bail)"/>
      </g>
      <g fill="#fff" stroke="#c4d7eb" stroke-width=".5">${stones}</g>
      <path class="et-glint" d="${m.flare}" fill="#fff" stroke="#ecf8ff" stroke-width="1.2"/>
    </svg>`;
  }

  function lights() {
    const copy=ctx.data.mobiusCopy;
    screen.innerHTML=`<p class="et-house et-in">场灯亮了。</p><p class="et-signature et-in">致 涵 · 2026.12.27</p>
      <button type="button" class="et-splice" data-exit="mobius_splice" aria-haspopup="dialog"
              aria-labelledby="et-entry" aria-describedby="et-invitation" inert>
        ${silverMark()}<span class="et-note" id="et-invitation">${copy.line.replace('，','，<br>')}</span>
        <span class="et-link" id="et-entry">${copy.entry}</span>
      </button>
      <button type="button" class="et-film" data-exit="film" aria-haspopup="dialog" aria-controls="filmLayer" inert>
        <span class="film-mark" aria-hidden="true">▶</span> 一起看电影 <small>· 3分20秒</small>
      </button>
      <div class="et-exits" inert>
        <button type="button" data-exit="electronic_stub">留一张存根</button>
        <button type="button" data-exit="darkroom_135"><span>暗房</span></button>
        <button type="button" data-exit="again">再看一遍</button>
      </div>`;
    const unlock=()=>screen.querySelectorAll('[inert]').forEach(el=>{ el.inert=false; });
    if (reduced) unlock();
    else later(2500,unlock);
    ctx.audio.playFoley('house_lights_click');
  }

  function show(number) {
    stop();
    stage=number;
    changing=false;
    root.dataset.stage=String(stage);
    screen.classList.remove('et-cut');
    screen.setAttribute('role',stage===4 ? 'group' : 'button');
    screen.tabIndex=stage===4 ? -1 : 0;
    [null,missing,photographer,pencil,lights][stage]();
    if (stage<4 && !pinned) later(duration[stage],next);
    screen.focus({preventScroll:true});
  }

  function next() {
    if (changing || stage===4 || root.hidden) return;
    changing=true;
    stop();
    if (reduced) show(stage+1);
    else {
      screen.classList.add('et-cut');
      later(360,()=>show(stage+1));
    }
  }

  function init(context) {
    ctx=context;
    root=ctx.ui.getOverlayRoot(name);
    root.setAttribute('aria-label','致 涵');
    root.innerHTML=`<style id="style-ritual-ending_trilogy">${css}</style><div class="et-screen" aria-live="polite"></div>`;
    screen=root.querySelector('.et-screen');
    screen.addEventListener('click',e=>{
      if (stage!==4) return next();
      const target=e.target.closest('[data-exit]')?.dataset.exit;
      if (target==='again') {
        ctx.nav.closeRitual(name);
        ctx.nav.goToScene('S01A',{reveal:0,pauseAuto:true});
      } else if (target==='film') ctx.nav.openMicrofilm('main');
      else if (target) ctx.nav.openRitual(target);
    });
    screen.addEventListener('keydown',e=>{
      if (stage<4 && !e.repeat && ['Enter',' ','ArrowRight'].includes(e.key)) {
        e.preventDefault(); e.stopPropagation(); next();
      }
    });
  }

  function open(opts={}) {
    const query=new URLSearchParams(location.search);
    const qa=query.get('ritual')===name ? Number(query.get('stage')) : 0;
    pinned=Number.isInteger(qa) && qa>=1 && qa<=4;
    reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.hidden=false;
    const requested=pinned ? qa : Number(opts.stage);
    show([1,2,3,4].includes(requested) ? requested : 1);
  }

  function close() {
    stop();
    root.hidden=true;
    delete root.dataset.stage;
    screen.replaceChildren();
    changing=false;
  }

  window.CINEMA.registerRitual(name,{init,open,close,isOpen:()=>!!root && !root.hidden});
})();
