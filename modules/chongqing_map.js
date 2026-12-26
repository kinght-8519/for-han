(() => {
  'use strict';

  const name = 'chongqing_map';
  const ns = 'http://www.w3.org/2000/svg';
  let ctx, root, field, paper, detail, observer, previousFocus;
  let opened = false, points = [], selected;

  // 引线的标签端，单位是图幅百分比。原片端始终使用坐标投影；融创四幕在此展开。
  const labels = {
    S01A: [12, 11, '融创'], S01B: [32, 8, '融创 · 续'], S04: [28, 35, '文旅城'],
    S09: [49, 28, '红校服'], S08A: [10, 52, '虎溪'], S02: [71, 37, '大石坝'],
    S07: [36, 62, '华轩路'], S03: [53, 81, '彩云湖'], S05: [83, 68, '时代天街']
  };
  // 这四幕没有可靠定位，放在图外的星带，不补地理坐标。
  const loose = {
    S08B: '游乐园', S06: '书柜前', S08C: '夏夜', S10: '山城黄昏'
  };

  const css = `
    .ritual-layer.cq-map:not([hidden]){display:block;overflow:auto;overscroll-behavior:contain;pointer-events:auto;opacity:1;background:radial-gradient(ellipse at 50% 36%,#1d1b19,#0b0b0d 78%);color:var(--ivory,#ebe5d9);font-family:var(--font-serif,serif);touch-action:pan-y;scrollbar-width:thin;scrollbar-color:#675539 transparent}
    .cq-map button{appearance:none;margin:0;padding:0;background:transparent;border:none;font:inherit;color:inherit;letter-spacing:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
    .cq-map button:focus-visible{outline:1px solid #dfc08d;outline-offset:2px}
    .cq-map .cq-atlas{position:relative;box-sizing:border-box;max-width:980px;min-height:100%;height:100%;margin:auto;padding:calc(14px + env(safe-area-inset-top)) clamp(15px,4vw,46px) calc(22px + env(safe-area-inset-bottom));display:grid;grid-template-rows:auto minmax(276px,1fr) auto auto}
    .cq-map .cq-head,.cq-map .cq-meta{display:flex;align-items:center;justify-content:space-between;gap:10px}
    .cq-map .cq-head{padding:3px 4px 10px}
    .cq-map .cq-head h2{font:400 clamp(20px,3.7vw,26px)/1.5 var(--font-serif,serif);letter-spacing:.18em;margin:0 0 4px}
    .cq-map .cq-head p{font:12px/1.8 var(--font-serif,serif);color:#baaa91;letter-spacing:.09em;margin:0}
    .cq-map .cq-back{min-width:44px;height:44px;font-size:13px;color:#dac5a6;letter-spacing:.1em}
    .cq-map .cq-field{isolation:isolate;position:relative;min-width:0;overflow:hidden;max-height:720px;margin-block:auto;width:100%;height:100%;background:radial-gradient(ellipse at 36% 40%,#41352324,transparent 75%);border-block:1px solid #cfb27d21}
    .cq-map .cq-field canvas,.cq-map .cq-chart{position:absolute;inset:0;height:100%;width:100%;pointer-events:none}
    .cq-map .cq-field canvas{opacity:.86;mask-image:radial-gradient(ellipse 77% 92%,black 50%,transparent 100%)}
    .cq-map .cq-chart path{vector-effect:non-scaling-stroke;fill:none;stroke-linecap:round;stroke-linejoin:round}
    .cq-map .cq-river{stroke:#a89169;stroke-width:6;stroke-opacity:.55}
    .cq-map .cq-water{stroke:#232b2b;stroke-width:4.3}
    .cq-map .cq-current{stroke:#dfcd9f;stroke-width:1;stroke-opacity:.56;stroke-dasharray:1 9 7 92 3 117;animation:cq-flow 24s linear infinite}
    @keyframes cq-flow{to{stroke-dashoffset:-229}}
    .cq-map .cq-rail{stroke:#c8aa73;stroke-width:.85;stroke-opacity:.42;stroke-dasharray:3 6}
    .cq-map .cq-loop{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;fill:none;stroke-linecap:round;stroke-width:.8;stroke:#f2cb87;opacity:.9}
    .cq-map .cq-loop path{stroke-opacity:.38}
    .cq-map .cq-loop use{stroke-width:1.35;stroke-dasharray:var(--tail) calc(100 - var(--tail));stroke-dashoffset:var(--tail);animation:cq-run 17s linear infinite}
    .cq-map .cq-star{position:absolute;left:0;top:0;width:4px;height:4px;border-radius:50%;pointer-events:none;background:#fffdf4;offset-anchor:center;offset-rotate:0deg;animation:cq-travel 17s linear infinite,cq-silver 8.5s ease-in-out infinite}
    @keyframes cq-run{to{stroke-dashoffset:calc(var(--tail) - 100)}}
    @keyframes cq-travel{to{offset-distance:100%}}
    @keyframes cq-silver{0%,100%{box-shadow:0 0 4px 1px #ffdc94,0 0 13px 3px #ffb75b66}50%{box-shadow:0 0 4px 1px #eef6ff,0 0 13px 3px #c6dfff66}}
    .cq-map .cq-guide{stroke:#cdb17f;stroke-opacity:.57;stroke-width:.85}
    .cq-map .cq-guide.is-current{stroke:#ffe2ac;stroke-opacity:.94;stroke-width:1.25}
    .cq-map .cq-dot{position:absolute;border-radius:100%;width:4px;aspect-ratio:1;background:#dec18a;box-shadow:0 0 6px #fed2829c;transform:translate(-50%,-50%);pointer-events:none}
    .cq-map .cq-dot.is-current{background:#fff6d9;box-shadow:0 0 0 4px #f0cb8433,0 0 18px 3px #fdd5918c}
    .cq-map .cq-river-name{position:absolute;font:11px/1.2 var(--font-serif,serif);letter-spacing:.22em;color:#ad936a;text-shadow:0 1px 5px #0b0b0d;pointer-events:none}
    .cq-map .cq-jl{top:20%;left:66%;transform:rotate(42deg)}
    .cq-map .cq-cj{top:88%;left:75%;transform:rotate(-26deg)}
    .cq-map .cq-north{position:absolute;top:6%;right:4%;width:27px;height:50px;color:#bfaa81;opacity:.88}
    .cq-map .cq-pin{position:absolute;transform:translate(-50%,-18px);display:grid;grid-template-rows:36px auto;justify-items:center;align-items:center;min-width:44px;min-height:49px;font-size:clamp(12px,2.8vw,14px);line-height:1.4;letter-spacing:.08em;color:#dec8a1;white-space:nowrap;text-shadow:0 0 4px #111,0 0 12px #111,0 0 3px #111}
    .cq-map .cq-pin span{transform:translateY(-4px);text-shadow:0 0 2px #111,0 0 4px #111,0 0 8px #111,0 0 12px #111}
    .cq-map .cq-pin i{display:block;position:relative;background:#efce90;width:6px;height:6px;border-radius:50%;box-shadow:0 0 8px 1px #f4bf6d96,0 0 26px 5px #d9b46840}
    .cq-map .cq-pin i:after{content:'';position:absolute;inset:-6px;border-radius:50%;border:1px solid #efcb8e87;animation:cq-breathe 4s ease-in-out var(--phase) infinite}
    .cq-map .cq-pin[aria-pressed=true],.cq-map .cq-pin:hover{color:#fff4d5}
    .cq-map .cq-pin[aria-pressed=true] i{width:8px;height:8px;background:#fff5dc;box-shadow:0 0 10px 3px #ffcc74bd,0 0 24px 6px #ebac554c}
    .cq-map .cq-pin[aria-pressed=true] i:before{content:'';position:absolute;inset:-10px;border:1px solid #efcc8888;border-radius:50%}
    .cq-map .cq-loose{padding:12px 0 10px;display:flex;justify-content:space-around;align-items:center;gap:4px;background:linear-gradient(90deg,transparent 5%,#c5a56844 25%,#c5a56844 75%,transparent 95%) center 30px/100% 1px no-repeat}
    .cq-map .cq-loose .cq-pin{position:static;transform:none;flex:1;min-width:0;font-size:12px}
    .cq-map .cq-loose .cq-pin i{width:5px;height:5px}
    .cq-map .cq-detail{box-sizing:border-box;min-height:124px;border-top:1px solid #d4b58540;padding:12px 5px 4px}
    .cq-map .cq-meta strong{font-weight:400;letter-spacing:.1em;font-size:clamp(16px,3.8vw,19px)}
    .cq-map .cq-meta small{display:block;font:12px/1.6 var(--font-mono,monospace);letter-spacing:.06em;color:#bea578;margin-bottom:4px}
    .cq-map .cq-go{white-space:nowrap;font-size:14px;color:#e8c997;letter-spacing:.09em;min-height:44px;border-bottom:1px solid #dfbc785c}
    .cq-map .cq-detail p{font-size:14px;line-height:1.75;letter-spacing:.06em;margin:10px 0 0;color:#cfc6b7}
    @keyframes cq-breathe{0%,100%{opacity:.28;transform:scale(.66)}50%{opacity:.92;transform:scale(1.13)}}
    @media(min-width:700px){.cq-map .cq-detail{display:flex;align-items:center;gap:38px}.cq-map .cq-meta{display:contents}.cq-map .cq-go{order:2;margin-left:auto}.cq-map .cq-detail p{flex:1;margin:0;font-size:15px}.cq-map .cq-loose{padding-inline:12%}}
    @media(max-height:650px){.cq-map .cq-atlas{padding-top:calc(6px + env(safe-area-inset-top));padding-bottom:calc(10px + env(safe-area-inset-bottom))}.cq-map .cq-loose{padding-block:5px;background-position:center 23px}.cq-map .cq-head p{display:none}.cq-map .cq-head{padding-bottom:4px}.cq-map .cq-detail{padding-top:9px}}
    @media(min-width:700px){.cq-map .cq-detail{min-height:96px}}
    @media(orientation:landscape) and (max-height:500px) and (min-width:620px){
      .cq-map .cq-atlas{grid-template-columns:1fr 220px;grid-template-rows:auto minmax(155px,1fr) auto;column-gap:20px;padding-inline:max(18px,env(safe-area-inset-left)) max(18px,env(safe-area-inset-right))}
      .cq-map .cq-field{grid-area:1/1/4/2}.cq-map .cq-loose{display:grid;grid-template-columns:1fr 1fr;background:none;gap:0;padding:0}
      .cq-map .cq-detail{display:flex;flex-direction:column;align-items:start;gap:6px;min-height:0}.cq-map .cq-meta{display:contents}.cq-map .cq-detail p{font-size:13px;margin:0;flex:none}.cq-map .cq-go{order:2;margin:0}
    }
    @media(prefers-reduced-motion:reduce){.cq-map .cq-pin i:after,.cq-map .cq-current{animation:none}.cq-map .cq-star,.cq-map .cq-loop use{display:none}}
    @supports not (offset-path:path('M0 0L1 1')){.cq-map .cq-star,.cq-map .cq-loop use{display:none}}
  `;

  // 城区局部等距圆柱投影，以重庆纬度校正经度，最后适配图幅。
  function project(point) {
    const east = (point.lon ?? point.lng) - 106.267;
    const north = 29.689 - point.lat;
    const scale = 1000 / 0.36;
    return [east * scale, north * scale / Math.cos(29.57 * Math.PI / 180)];
  }

  // 手绘双江水系与轨道意象。朝天门为两江共用的汇流点。
  const rivers = 'M490 -20 C470 55 625 60 604 119 S500 151 518 223 C525 249 549 240 566 245 C608 253 594 303 674 310 S718 363 797 378 Q834 393 870 399 M609 750 C638 700 647 630 712 614 S803 577 764 530 C720 478 834 463 870 399 C901 344 978 364 1023 289';
  const rail = 'M-10 238 Q73 254 120 251 L226 217 Q295 196 335 223 L485 345 Q510 361 529 351 L590 330 Q618 322 632 354 L671 482 Q681 513 648 527 L534 575';

  // 八个端点只取原片投影。曲线控制点按图幅百分比排，绕开地名；最后从华轩路折返融创。
  const bends = {
    P008: [25.1,24.7,25.7,24.3], P013: [25.3,24,25.1,24.1],
    P050: [20,25,9,29], P069: [19,49,42,57], P117: [59,58,49,75],
    P138: [67,79,71,73], P144: [66,65,63,69], P006: [53,49,27,15]
  };
  function drawLoop(w,h) {
    // 同一路径以屏幕像素交给银线和星点，横竖屏都按实际弧长匀速走。
    const stops = [...ctx.data.mapNodes].sort((a,b)=>a.date.localeCompare(b.date));
    const xy = p => { const [x,y]=project(p); return `${x*w/1000} ${y*h/720}`; };
    let d=`M${xy(stops[0])}`;
    for (const p of [...stops.slice(1),stops[0]]) {
      const [a,b,c,e]=bends[p.id];
      d+=`C${a*w/100} ${b*h/100} ${c*w/100} ${e*h/100} ${xy(p)}`;
    }
    field.querySelector('#cq-orbit').setAttribute('d',d+'Z');
    field.querySelector('.cq-star').style.offsetPath=`path("${d}Z")`;
  }

  // 等高线仅作地形意象。多条不等宽的山脊被河谷切开；只在打开和改尺寸时绘制。
  function drawPaper() {
    if (!opened) return;
    const w = field.clientWidth, h = field.clientHeight;
    if (!w || !h) return;
    drawLoop(w,h);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    paper.width = Math.round(w * dpr);
    paper.height = Math.round(h * dpr);
    const c = paper.getContext('2d');
    if (!c) return;
    c.scale(paper.width / 1000, paper.height / 720);
    let seed = 1227;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 680; i++) {
      c.fillStyle = `rgba(238,213,167,${.06 + random() ** 4 * .57})`;
      c.beginPath();
      c.arc(random() * 1000, random() * 720, .32 + random() * 1.16, 0, Math.PI * 2);
      c.fill();
    }
    const ridges = [[-50,230,86,275],[145,575,72,236],[371,283,64,353],[437,160,37,292],[521,563,67,320],[841,258,99,205],[964,588,60,310]];
    c.strokeStyle = '#c6a06623';
    c.lineWidth = Math.max(.85, 520 / w);
    for (const [x,y,rx,ry] of ridges) {
      const bias = random() * 6;
      for (let ring = .24; ring < 1.3; ring += .086) {
        c.beginPath();
        for (let i = 0; i <= 190; i++) {
          const angle = i * Math.PI * 2 / 190;
          const radius = ring * (1 + .12 * Math.cos(3 * angle + bias) + .05 * Math.sin(9 * angle - ring));
          const dy = ry * Math.sin(angle) * radius;
          const dx = rx * Math.cos(angle) * radius + dy * .29 + 13 * Math.sin(dy * .028 + bias) + 6 * Math.cos(dy * .051);
          c.lineTo(x + dx, y + dy);
        }
        c.stroke();
      }
    }
  }

  function init(context) {
    ctx = context;
    root = ctx.ui.getOverlayRoot(name);
    root.setAttribute('aria-label', '重庆足迹星图');
    root.classList.add('cq-map');
    const style = document.createElement('style');
    style.id = 'style-ritual-' + name;
    style.textContent = css;
    document.head.append(style);
    root.innerHTML = `
      <div class="cq-atlas">
        <div class="cq-head"><div><h2>走过的重庆</h2><p>我把和你走过的地方，记在这里。</p></div><button type="button" class="cq-back">收起</button></div>
        <div class="cq-field">
          <canvas aria-hidden="true"></canvas>
          <svg class="cq-chart" viewBox="0 0 1000 720" preserveAspectRatio="none" aria-hidden="true">
            <path class="cq-river" d="${rivers}"/><path class="cq-water" d="${rivers}"/>
            <path class="cq-current" d="${rivers}"/><path class="cq-rail" d="${rail}"/>
          </svg>
          <svg class="cq-loop" aria-hidden="true">
            <path id="cq-orbit" pathLength="100"/>
            <use href="#cq-orbit" style="--tail:6;opacity:.45"/>
            <use href="#cq-orbit" style="--tail:2.4;stroke:#f7f5eb"/>
          </svg>
          <i class="cq-star" aria-hidden="true"></i>
          <span class="cq-river-name cq-jl">嘉陵江</span><span class="cq-river-name cq-cj">长江</span>
          <svg class="cq-north" viewBox="0 0 28 52" aria-hidden="true"><text x="14" y="10" text-anchor="middle" fill="currentColor" font-size="10">北</text><path d="M14 14L18 30 14 45 10 30Z M1 30H27" stroke="currentColor" stroke-width=".7" fill="none"/><path d="M14 14L18 30H14Z" fill="currentColor"/></svg>
        </div>
        <div class="cq-loose" role="group" aria-label="我还记得的四个瞬间"></div>
        <div class="cq-detail" aria-live="polite"><div class="cq-meta"><div><small></small><strong></strong></div><button type="button" class="cq-go">回到这一幕　→</button></div><p></p></div>
      </div>`;
    field = root.querySelector('.cq-field');
    paper = field.querySelector('canvas');
    detail = root.querySelector('.cq-detail');
    root.querySelector('.cq-back').onclick = () => ctx.nav.closeRitual(name);
    detail.querySelector('.cq-go').onclick = () => {
      if (!selected) return;
      const id = selected.sceneId;
      ctx.nav.closeRitual(name);
      ctx.nav.goToScene(id, {reveal:0,pauseAuto:true});
    };
  }

  function place(point, i) {
    const button = point.button = document.createElement('button');
    button.type = 'button';
    button.className = 'cq-pin';
    button.dataset.sceneId = point.sceneId;
    button.style.setProperty('--phase', `${-i * .67}s`);
    button.innerHTML = '<i aria-hidden="true"></i><span></span>';
    button.querySelector('span').textContent = point.label;
    button.setAttribute('aria-label', `${point.label}，${point.date}`);
    button.onclick = () => select(point);
    if (!point.origin) {
      root.querySelector('.cq-loose').append(button);
      return;
    }
    const [x, y] = project(point.origin);
    const [px, py] = labels[point.sceneId];
    const guide = point.guide = document.createElementNS(ns, 'path');
    guide.setAttribute('class', 'cq-guide');
    const dx=px*10-x, dy=py*7.2-y;
    guide.setAttribute('d', `M${x} ${y}Q${x+dx*.5-dy*.08} ${y+dy*.5+dx*.08} ${px*10} ${py*7.2}`);
    field.querySelector('.cq-chart').append(guide);
    const dot = point.dot = document.createElement('i');
    dot.className = 'cq-dot';
    dot.style.left = x / 10 + '%';
    dot.style.top = y / 7.2 + '%';
    button.style.left = px + '%';
    button.style.top = py + '%';
    field.append(dot, button);
  }

  function buildPoints() {
    const data = ctx.data || window.__CINEMA_DATA__;
    const byScene = new Map(data.mapNodes.map(node => [node.sceneId, node]));
    // 两幕共用 P006；S09 只标有定位的 P008，另一半教室照没有定位。
    for (const scene of data.scenes) {
      const sceneId = scene.id;
      const origin = byScene.get(sceneId) || (sceneId === 'S01B' && byScene.get('S01A'));
      if (origin && labels[sceneId]) {
        const note = sceneId === 'S01B' ? scene.caption : origin.note;
        points.push({ sceneId, origin, place: origin.place, date: origin.date, label: labels[sceneId][2], note });
      } else if (loose[sceneId]) {
        const label = loose[sceneId];
        points.push({ sceneId, date: scene.date, place: '重庆 · ' + label, label, note:scene.caption });
      }
    }
    points.forEach(place);
  }

  function select(point) {
    selected = point;
    for (const p of points) {
      const current = p === point;
      p.button.setAttribute('aria-pressed', String(current));
      p.dot?.classList.toggle('is-current', current);
      p.guide?.classList.toggle('is-current', current);
    }
    detail.querySelector('small').textContent = point.date;
    detail.querySelector('strong').textContent = point.place;
    detail.querySelector('p').textContent = point.note;
    detail.querySelector('.cq-go').setAttribute('aria-label', `回到这一幕：${point.label}`);
  }

  function open(opts = {}) {
    if (opened) return;
    opened = true;
    previousFocus = document.activeElement;
    if (!points.length) buildPoints();
    root.hidden = false;
    root.scrollTop = 0;
    select(points.find(p => p.sceneId === (opts.activeSceneId || ctx.state.activeSceneId)) || points[0]);
    root.querySelector('.cq-back').focus({ preventScroll: true });
    if ('ResizeObserver' in window) {
      observer = new ResizeObserver(drawPaper);
      observer.observe(field);
    } else {
      drawPaper();
      window.addEventListener('resize', drawPaper);
    }
  }

  function close() {
    if (!opened) return;
    opened = false;
    observer?.disconnect();
    window.removeEventListener('resize', drawPaper);
    root.hidden = true;
    paper.width = paper.height = 1;
    previousFocus?.focus({ preventScroll: true });
  }

  window.CINEMA.registerRitual(name, { init, open, close, isOpen: () => opened });
})();
