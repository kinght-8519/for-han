(() => {
  'use strict';

  const name = 'darkroom_135';
  const unlockTime = Date.parse('2027-12-27T00:00:00+08:00');
  const number = i => String(i + 1).padStart(2, '0');
  let ctx, root, sheet, roll, viewer, count, session = 0, midnight, observer;
  const developed = new Set();
  let opened = false, selected = -1, frames = [], previousFocus, thumbnails, touch;

  const css = `
    .ritual-layer.d135:not([hidden]){display:block;opacity:1;pointer-events:auto;overflow:hidden;background:#140607;color:#f2d5bf;font-family:var(--font-serif,serif)}
    .d135 [hidden]{display:none!important}
    .d135 button{appearance:none;display:block;margin:0;padding:0;border:none;border-radius:0;background:none;color:inherit;font:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
    .d135 button:focus-visible{outline:1px solid #ffc899;outline-offset:3px;z-index:2}
    .d135 .dr-room{height:100%;box-sizing:border-box;display:grid;grid-template-rows:auto minmax(0,1fr);background:radial-gradient(ellipse 80% 45% at 18% -7%,#85221d80,transparent),radial-gradient(ellipse 60% 75% at 100% 83%,#5e100d44,transparent);padding-top:env(safe-area-inset-top)}
    .d135 .dr-top,.d135 .dr-tray{box-sizing:border-box;width:min(100%,1050px);margin:auto;padding-inline:clamp(16px,5vw,56px)}
    .d135 .dr-top{padding-top:clamp(12px,3vh,34px);padding-bottom:18px;display:flex;align-items:center;justify-content:space-between;gap:8px}
    .d135 .dr-top h2{font:400 clamp(19px,4vw,26px)/1.5 var(--font-serif,serif);letter-spacing:.16em;margin:0}
    .d135 .dr-top h2:before{content:'';display:inline-block;width:6px;height:6px;background:#ff7957;box-shadow:0 0 9px 3px #e63c25,0 0 24px 9px #d0211860;border-radius:50%;vertical-align:.22em;margin-right:12px}
    .d135 .dr-top p{font-size:13px;letter-spacing:.06em;color:#d69b8a;margin:6px 0 0;line-height:1.6;text-wrap:balance}
    .d135 .dr-top h2 small{margin-left:15px;font:11px var(--font-mono,monospace);color:#cf9181;letter-spacing:.12em;vertical-align:middle}
    .d135 .dr-status{display:grid;justify-items:end;flex:none}
    .d135 .dr-count{font:11px/1.4 var(--font-mono,monospace);font-variant-numeric:tabular-nums;letter-spacing:.04em;color:#d79d8bb0;white-space:nowrap}
    .d135 .dr-splice{margin:16px auto 0;padding:0 16px;min-height:44px;color:#d6a68d;font-size:13px;letter-spacing:.12em}
    .d135 .dr-splice:is(:hover,:focus-visible){color:#ffe3c4}
    .d135 .dr-exit{height:44px;min-width:44px;font-size:13px;letter-spacing:.12em;color:#efb6a7}
    .d135 .dr-scroll{overflow:auto;touch-action:pan-y;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#752821 transparent;padding-block:5px calc(44px + env(safe-area-inset-bottom))}
    .d135 .dr-sheet{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:clamp(10px,1.4vw,16px) 0}
    .d135 .dr-frame,.d135 .dr-roll{position:relative;box-sizing:border-box;background:#0a0404;border-block:1px solid #4a1e19;box-shadow:0 5px 10px #08010160}
    .d135 .dr-frame{padding:15px 3px 21px;touch-action:pan-y;min-width:0}
    .d135 .dr-frame:before,.d135 .dr-frame:after,.d135 .dr-roll:before,.d135 .dr-roll:after{content:'';position:absolute;inset:4px 0 auto;height:6px;background:linear-gradient(90deg,transparent 25%,#803426 26% 74%,transparent 75%) 0 0/12.5% 100% repeat-x;opacity:.78}
    .d135 .dr-frame:after,.d135 .dr-roll:after{top:auto;bottom:4px}
    .d135 .dr-frame:after{left:36%;background-size:20% 100%}
    .d135 .dr-num{position:absolute;bottom:4px;left:7%;font:10px/1 var(--font-mono,monospace);color:#d08558;letter-spacing:.1em}
    .d135 .dr-num:after{content:'▸';margin-left:3px;font-size:8px}
    .d135 .dr-bath{display:grid;place-items:center;position:relative;isolation:isolate;aspect-ratio:3/2;overflow:hidden;background:radial-gradient(#331411,#1b0a08);border-radius:2px;box-shadow:inset 0 0 0 1px #7a332830;color:#9a6051;font:12px var(--font-mono,monospace);letter-spacing:.14em}
    @property --dr-front{syntax:'<percentage>';inherits:true;initial-value:0%}
    .d135 .dr-bath{--film:invert(.94) grayscale(.86) brightness(.32) sepia(1) hue-rotate(-49deg) saturate(2.85) contrast(1.1)}
    .d135 .dr-bath img{position:absolute;inset:0;height:100%;width:100%;object-fit:contain;opacity:0;filter:var(--film);transition:opacity .45s;pointer-events:none}
    .d135 .dr-bath img.dr-ready{opacity:1}
    .d135 .dr-bath:after{position:absolute;content:'';inset:0;background:#970d0c27;box-shadow:inset 0 0 12px #1a020355;pointer-events:none}
    .d135 .dr-wet .dr-bath img{filter:sepia(.09) saturate(1.04)}
    .d135 .dr-wet .dr-bath{box-shadow:0 0 12px #ce69431f}
    .d135 .dr-wet .dr-bath:after{opacity:0}
    .d135 .dr-wet .dr-num{color:#ffcd8d}
    /* 仅在药液掠过时重建红色乳剂层，干透后只留下原图。 */
    .d135 .dr-wash .dr-bath{animation:dr-spread 1.22s cubic-bezier(.2,.52,.28,1) both}
    .d135 .dr-wash .dr-bath:after{clip-path:inset(var(--dr-y) var(--dr-x));--edge:radial-gradient(circle farthest-corner at var(--dx) var(--dy),transparent calc(var(--dr-front) - 14%),black calc(var(--dr-front) + 9%));-webkit-mask-image:var(--edge);mask-image:var(--edge);-webkit-backdrop-filter:var(--film);backdrop-filter:var(--film);animation:dr-wash 1.22s ease-in both}
    .d135 .dr-wash .dr-bath:before{position:absolute;content:'';inset:0;z-index:1;pointer-events:none;background:radial-gradient(circle farthest-corner at var(--dx) var(--dy),transparent calc(var(--dr-front) - 23%),#ffe1af28 calc(var(--dr-front) - 14%),transparent calc(var(--dr-front) - 10%),#ffdab538 var(--dr-front),transparent calc(var(--dr-front) + 9%));animation:dr-wash 1.22s ease-out both}
    @keyframes dr-spread{from{--dr-front:-10%}to{--dr-front:124%}}
    @keyframes dr-wash{from{opacity:1}to{opacity:0}}
    .d135 .dr-roll{margin:24px auto 0;max-width:520px;min-height:154px;padding:35px 18px;text-align:center;display:grid;place-content:center;background:#060404;letter-spacing:.12em}
    .d135 .dr-roll:before,.d135 .dr-roll:after{background-size:5% 100%;opacity:.42}
    .d135 .dr-roll p{margin:0 0 9px;font-size:16px;line-height:1.8}
    .d135 .dr-roll small{font-size:12px;line-height:1.8;letter-spacing:.14em;color:#c28c79}
    .d135 .dr-letter{color:#f3d2aa;letter-spacing:.055em;font:15px/2 var(--font-serif,serif);text-wrap:balance;padding:16px 4px 4px}
    .d135 .dr-roll[data-developed=false] .dr-letter{color:#c49081;font-size:14px}
    .d135 .dr-roll.dr-wait .dr-letter{opacity:0}
    .d135 .dr-roll[data-developed=true]{transition:background 2s;background:radial-gradient(ellipse at 22% 20%,#543021,#24110c)}
    .d135 .dr-roll.dr-print .dr-letter{animation:dr-print 2.6s ease-out both}
    @keyframes dr-print{from{filter:blur(6px);opacity:.02}to{filter:none;opacity:1}}
    .d135 .dr-viewer{position:absolute;inset:0;display:grid;grid-template-rows:auto minmax(0,1fr) auto;align-items:center;justify-items:center;background:radial-gradient(ellipse,#471d17,#100506 78%);padding:calc(10px + env(safe-area-inset-top)) 14px calc(16px + env(safe-area-inset-bottom));z-index:5}
    .d135 .dr-viewer .dr-exit{justify-self:end}
    .d135 .dr-printarea{min-height:0;min-width:0;width:100%;height:100%;display:grid;place-items:center;grid-template: minmax(0,1fr) / minmax(0,1fr)}
    .d135 .dr-viewer{grid-template-columns:minmax(0,1fr)}
    .d135 .dr-printarea img{object-fit:contain;max-width:min(100%,680px);max-height:100%;width:auto;height:auto;box-shadow:0 12px 42px #0009,0 0 0 5px #efdfc8;animation:dr-print 1s ease-out}
    .d135 .dr-foot{width:min(100%,680px);margin-top:16px;display:flex;align-items:center;justify-content:space-between;text-align:center;gap:4px}
    .d135 .dr-foot button{width:44px;height:44px;flex:none;font-size:24px;color:#dfa38a}
    .d135 .dr-foot small{font:11px var(--font-mono,monospace);letter-spacing:.18em;color:#c7846c}
    .d135 .dr-foot p{font-size:15px;letter-spacing:.08em;margin:6px 0;line-height:1.6}
    @media(max-width:720px){.d135 .dr-sheet{grid-template-columns:repeat(3,minmax(0,1fr))}.d135 .dr-top h2{letter-spacing:.1em}}
    @media(prefers-reduced-motion:reduce){.d135 *,.d135 *:before,.d135 *:after{animation:none!important;transition:none!important}}
  `;

  function init(context) {
    ctx = context;
    root = ctx.ui.getOverlayRoot(name);
    root.classList.add('d135');
    root.setAttribute('aria-label', '暗房红灯 · 135 印样');
    const style = document.createElement('style');
    style.id = 'style-ritual-' + name;
    style.textContent = css;
    document.head.append(style);
    root.innerHTML = `
      <div class="dr-room">
        <div class="dr-top"><div><h2>暗房<small>135 / 48</small></h2><p>我把照片放在这里，你慢慢看。</p></div>
          <div class="dr-status"><button type="button" class="dr-exit">回到放映厅</button><span class="dr-count">已显影 0 / 48</span></div></div>
        <div class="dr-scroll"><div class="dr-tray"><div class="dr-sheet" role="group" aria-label="轻触一格"></div><div class="dr-roll" aria-live="polite"></div>
          <button type="button" class="dr-splice">把这些格卷成一枚环 →</button></div></div>
      </div>
      <div class="dr-viewer" role="dialog" aria-modal="true" aria-label="放大印样" hidden>
        <button type="button" class="dr-exit">收起</button><div class="dr-printarea"></div>
        <div class="dr-foot"><button type="button" aria-label="上一格">‹</button><div><small></small><p></p></div><button type="button" aria-label="下一格">›</button></div>
      </div>`;
    sheet = root.querySelector('.dr-sheet');
    roll = root.querySelector('.dr-roll');
    viewer = root.querySelector('.dr-viewer');
    count = root.querySelector('.dr-count');
    root.querySelector('.dr-splice').onclick = () => ctx.nav.openRitual('mobius_splice');
    const dry = e => {
      if (e.animationName === 'dr-spread') e.target.closest('.dr-frame')?.classList.remove('dr-wash');
    };
    sheet.addEventListener('animationend', dry);
    sheet.addEventListener('animationcancel', dry);
    root.querySelector('.dr-exit').onclick = () => ctx.nav.closeRitual(name);
    viewer.querySelector('.dr-exit').onclick = hidePhoto;
    viewer.querySelector('.dr-printarea').onclick = e => { if (e.target.tagName !== 'IMG') hidePhoto(); };
    viewer.querySelectorAll('.dr-foot button').forEach((btn, i) => {
      btn.onclick = () => showPhoto((selected + (i ? 1 : 47)) % 48);
    });
    sheet.addEventListener('pointerover', e => develop(e.target, e));
    sheet.addEventListener('pointerdown', e => {
      touch = { x:e.clientX, y:e.clientY, id:e.pointerId, moved:false };
      develop(e.target, e);
    });
    // 触屏的隐式捕获会把整段手势派给首格，按指尖实落位置找下一格。
    sheet.addEventListener('pointermove', e => {
      if (touch?.id === e.pointerId && Math.hypot(touch.x-e.clientX,touch.y-e.clientY)>10) touch.moved=true;
      if (e.pointerType === 'touch' || e.pointerType === 'pen') develop(document.elementFromPoint(e.clientX, e.clientY), e);
    }, { passive: true });
    sheet.addEventListener('focusin', e => develop(e.target));
    sheet.addEventListener('click', e => {
      const target = e.target.closest('.dr-frame');
      if (target && (!e.detail || !touch?.moved)) showPhoto(Number(target.dataset.index));
    });
    root.addEventListener('keydown', e => {
      if (selected < 0) return;
      if (e.key === 'Escape') hidePhoto();
      else if (e.key === 'ArrowLeft') showPhoto((selected + 47) % 48);
      else if (e.key === 'ArrowRight') showPhoto((selected + 1) % 48);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
  }

  function develop(target, event) {
    const cell = target?.closest('.dr-frame');
    if (!opened || !cell || !sheet.contains(cell)) return;
    const frame = frames[Number(cell.dataset.index)];
    if (!frame?.url || frame.touched || cell.classList.contains('dr-wet')) return;
    frame.touched = true;
    const box = cell.firstElementChild.getBoundingClientRect();
    const percent = v => `${Math.min(1, Math.max(0, v)) * 100}%`;
    cell.style.setProperty('--dx', event && box.width ? percent((event.clientX - box.left) / box.width) : '50%');
    cell.style.setProperty('--dy', event && box.height ? percent((event.clientY - box.top) / box.height) : '50%');
    expose(frame);
    if (frame.ready) printFrame(frame);
  }

  function printFrame({cell}) {
    // 同一次入场保留显影进度；翻看大图、返回暗房均不重复计数。
    const index = cell.dataset.index;
    if (!developed.has(index)) {
      developed.add(index);
      count.textContent = `已显影 ${developed.size} / 48`;
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) cell.classList.add('dr-wash');
    }
    cell.classList.add('dr-wet');
  }

  // 只为即将进入印相盘的格子创建图片；触摸、焦点也可提前唤起单格。
  function expose(frame) {
    if (!frame?.url || frame.started) return;
    frame.started=true;
    thumbnails?.unobserve(frame.cell);
    const img=new Image();
    img.decoding='async';
    img.alt='';
    img.onload=()=>{
      if (!opened || !sheet.contains(frame.cell)) return;
      // 原片完整装进 3:2 片窗；反相只作用于乳剂，竖照两边的黑片基保持原色。
      const bath = img.parentElement;
      const ratio = img.naturalWidth / img.naturalHeight / 1.5;
      bath.style.setProperty('--dr-x', `${50 * Math.max(0, 1 - ratio)}%`);
      bath.style.setProperty('--dr-y', `${50 * Math.max(0, 1 - 1 / ratio)}%`);
      bath.style.background = '#170909';
      bath.style.color = 'transparent';
      frame.ready = true;
      img.classList.add('dr-ready');
      if (frame.touched || developed.has(frame.cell.dataset.index)) printFrame(frame);
    };
    img.onerror=()=>{ frame.url=''; img.remove(); };
    frame.cell.firstElementChild.append(img);
    img.src=frame.url;
  }

  function makeFrame(item, i) {
    const file = String(item.webp || item.file || item.thumb || '').split(/[\\/]/).pop();
    const url = file && file !== '.' && file !== '..' ? './assets/darkroom/thumbs/' + encodeURIComponent(file) : '';
    const note = Array.from(String(item.note || item.caption || '').trim()).slice(0, 12).join('');
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'dr-frame';
    cell.dataset.index = i;
    cell.setAttribute('aria-label', `放大第 ${i + 1} 格`);
    cell.innerHTML = `<span class="dr-bath">— ${number(i)} —</span><span class="dr-num">${number(i)}</span>`;
    return { cell, url, note }; 
  }

  function showPhoto(i) {
    const frame = frames[i];
    if (!frame) return;
    develop(frame.cell);
    const area = viewer.querySelector('.dr-printarea');
    area.textContent = `第 ${number(i)} 格`;
    if (frame.url) {
      const img = new Image();
      img.alt = frame.note;
      img.hidden = true;
      img.onload = () => { if (img.parentNode === area) { area.replaceChildren(img); img.hidden = false; } };
      img.onerror = () => { frame.url = ''; img.remove(); };
      area.append(img);
      img.src = frame.url;
    }
    viewer.querySelector('small').textContent = `135  /  ${number(i)}`;
    viewer.querySelector('p').textContent = frame.note;
    if (selected < 0) {
      root.dataset.locked = 'true';
      root.querySelector('.dr-room').inert = true;
      viewer.hidden = false;
      viewer.querySelector('.dr-exit').focus({ preventScroll: true });
    }
    selected = i;
  }

  function hidePhoto() {
    const cell = frames[selected]?.cell;
    selected = -1;
    delete root.dataset.locked;
    root.querySelector('.dr-room').inert = false;
    viewer.hidden = true;
    viewer.querySelector('.dr-printarea').replaceChildren();
    if (opened && cell) {
      cell.scrollIntoView({block:'nearest'});
      cell.focus({ preventScroll:true });
    }
  }

  function updateRoll() {
    clearTimeout(midnight);
    observer?.disconnect();
    roll.classList.remove('dr-print','dr-wait');
    const ready = ctx.state.isRoll14Developed();
    roll.dataset.developed = String(ready);
    roll.innerHTML = `<p>第 14 卷 · 2027.12.27</p><small>49　/　${ready ? '已显影' : '未显影'}</small>
      <div class="dr-letter">${ready ? '涵，又到12月27日了。我想和你接着往后拍。' : '这一格，我想留给明年的你和我。'}</div>`;
    if (!ready) {
      // 长时间开着暗房时也按重庆零点解封，避免超出浏览器定时器上限。
      midnight = setTimeout(updateRoll, Math.min(86400000, Math.max(100, unlockTime-Date.now()+50)));
      return;
    }
    if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      roll.classList.add('dr-wait');
      observer = new IntersectionObserver((entries, current) => {
        if (!opened || current!==observer || !entries.some(entry => entry.isIntersecting)) return;
        roll.classList.replace('dr-wait','dr-print');
        current.disconnect();
      }, { root: root.querySelector('.dr-scroll') });
      observer.observe(roll);
    }
  }

  async function open() {
    if (opened) return;
    opened = true;
    const token = ++session;
    previousFocus = document.activeElement;
    ctx.audio.setMode('darkroom');
    root.hidden = false;
    root.querySelector('.dr-exit').focus({ preventScroll: true });
    root.querySelector('.dr-scroll').scrollTop = 0;
    roll.hidden = true;
    let data;
    try {
      data = window.__DARKROOM_48_DATA__ ?? await ctx.ui.loadJsonAsset('./assets/data/darkroom_48.json', '__DARKROOM_48_DATA__');
    } catch { data = window.__DARKROOM_48_DATA__; }
    if (!opened || token !== session) return;
    const items = Array.isArray(data) ? data : data?.items || [];
    frames = Array.from({ length: 48 }, (_, i) => makeFrame(items[i] || {}, i));
    sheet.replaceChildren(...frames.map(frame => frame.cell));
    if ('IntersectionObserver' in window) {
      thumbnails = new IntersectionObserver(entries => {
        if (!opened || token!==session) return;
        for (const entry of entries) if (entry.isIntersecting) expose(frames[Number(entry.target.dataset.index)]);
      }, {root:root.querySelector('.dr-scroll'),rootMargin:'120px 0px'});
      frames.forEach(frame=>thumbnails.observe(frame.cell));
    } else frames.forEach(expose);
    roll.hidden = false;
    updateRoll();
  }

  function close() {
    if (!opened) return;
    opened = false;
    session++;
    clearTimeout(midnight);
    observer?.disconnect();
    thumbnails?.disconnect();
    thumbnails = touch = null;
    hidePhoto();
    root.hidden = true;
    sheet.replaceChildren();
    frames = [];
    ctx.audio.setMode('main');
    previousFocus?.focus({ preventScroll: true });
  }

  window.CINEMA.registerRitual(name, { init, open, close, isOpen: () => opened });
})();
