(() => {
  'use strict';

  const name='mobius_splice', PI=Math.PI;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>x*x*(3-2*x);
  const ramp=(from,to,x)=>ease(clamp((x-from)/(to-from)));
  const css=`
    [data-ritual="mobius_splice"] { background:radial-gradient(ellipse at 50% 42%,#1c1a19 0,#101012 44%,#09090b 82%);
      color:var(--ivory); text-align:center; user-select:none; -webkit-user-select:none; }
    .ms-room { position:absolute; inset:max(12px,env(safe-area-inset-top)) 0 max(12px,env(safe-area-inset-bottom));
      display:grid; grid-template-rows:minmax(0,1fr) auto; justify-items:center; font-family:var(--font-serif); }
    .ms-room .ms-table { width:min(100%,calc(var(--vh) * .92),850px); align-self:center; min-width:0; }
    .ms-room [data-splice] { position:relative; display:block; width:100%; cursor:grab; touch-action:none; outline-offset:-4px; }
    .ms-room [data-splice]:active { cursor:grabbing; }
    .ms-room [data-splice][aria-disabled=true] { cursor:default; }
    .ms-room canvas { display:block; width:100%; height:auto; aspect-ratio:1000/680; pointer-events:none; }
    .ms-labels { position:absolute; top:81%; left:0; width:100%; display:flex; justify-content:space-between;
      font:400 clamp(11px,2.96vw,14px)/1.5 var(--font-serif); font-variant-numeric:tabular-nums; color:#c8bba7;
      letter-spacing:.075em; pointer-events:none; }
    .ms-labels span { width:44%; }
    .ms-text { position:relative; min-height:7.1em; margin:0 12px; font-size:clamp(13px,3.52vw,17px);
      letter-spacing:.045em; line-height:2.05; line-break:strict; text-wrap:balance; }
    .ms-text p { margin:0; }
    .ms-text .ms-hint { position:absolute; inset:1em 0 auto; font:inherit; letter-spacing:.15em; color:#ded3c2;
      padding:.7em 0; margin:auto; width:fit-content; }
    .ms-hint::before,.ms-hint::after { content:''; display:inline-block; width:1.25em; height:1px;
      margin:0 .9em; vertical-align:middle; background:linear-gradient(to right,transparent,#b1a087); }
    .ms-hint::after { transform:scaleX(-1); }
    .ms-joined { font-size:clamp(13px,3.33vw,17px); letter-spacing:.02em; }
    .ms-joined p+p { margin-top:.58em; }
    .ms-joined span { display:inline-block; }
    .ms-room nav { display:flex; align-items:center; padding-bottom:clamp(0px,3vh,30px); color:#b6b1a9;
      font-size:clamp(13px,3.3vw,15px); }
    .ms-room nav::after { content:''; order:1; background:#beb5a952; width:1px; height:11px; }
    .ms-room nav button { padding:0 1.5em; min-height:44px; letter-spacing:.11em; }
    .ms-room [data-replay] { order:2; }
    .ms-room button:hover { color:#fff; }
    @media(max-height:540px) {
      .ms-room .ms-table { width:min(100%,calc(var(--vh) * .78)); }
      .ms-room nav { padding:0; }
      .ms-room .ms-text { font-size:12px; min-height:5.8em; margin:0; line-height:1.55; }
      .ms-room .ms-labels { font-size:10px; letter-spacing:0; }
    }
    @media(max-width:350px),(max-height:430px) {
      .ms-hint::before,.ms-hint::after { display:none; }
      .ms-room .ms-hint { letter-spacing:.05em; }
    }
  `;

  let ctx,root,canvas,g,button,hint,labels,words,mark,observer;
  let run=0,raf=0,chime=0,drag,motion,progress,joined,quiet,films=[];
  const gradient=(p,colors)=>{
    colors.forEach((color,i)=>p.addColorStop(i/(colors.length-1),color)); return p;
  };

  // 每端按 40 × 35 毫米制成一格离屏底片，照片等比装入，双边各八孔。
  function negative(i,img) {
    const c=document.createElement('canvas'); c.width=960; c.height=840;
    const f=c.getContext('2d'); f.scale(24,24);
    f.fillStyle=gradient(f.createLinearGradient(0,0,36,35),['#997451','#40302a','#251e1b','#73523b','#38281f']);
    f.fillRect(0,0,40,35);
    f.fillStyle='#130f0f'; f.fillRect(1.6,5.5,36.8,24);
    if (img) {
      const k=Math.min(36.8/img.naturalWidth,24/img.naturalHeight),w=img.naturalWidth*k,h=img.naturalHeight*k;
      f.imageSmoothingQuality='high'; f.drawImage(img,20-w/2,17.5-h/2,w,h);
      f.fillStyle=gradient(f.createLinearGradient(0,5.5,0,29.5),['#ffd7a11f','#fff0','#130c0b29']);
      f.fillRect(1.6,5.5,36.8,24);
    }
    f.strokeStyle='#ffda9f85'; f.lineWidth=.08; f.strokeRect(1.6,5.5,36.8,24);
    f.fillStyle='#ffda9f'; f.font='1.06px monospace';
    f.fillText(i?'13  ◂':'01  ▸',2.2,1.36); f.fillText('35 mm',34,1.36);
    f.fillText(i?'13A':'01A',33.8,34.55);
    for (let k=0;k<40;k++) f.fillRect(2.2+k*.2,33.8,k%3 ? .06 : .15,.75);
    for (let k=0;k<8;k++) for (const y of [3.18,31.82]) {
      f.beginPath();
      const x=1.98+4.75*k;
      if (f.roundRect) f.roundRect(x,y-.99,2.79,1.98,.44); else f.rect(x,y-.99,2.79,1.98);
      f.strokeStyle='#edc18d'; f.lineWidth=.115; f.stroke();
      f.globalCompositeOperation='destination-out'; f.fill(); f.globalCompositeOperation='source-over';
    }
    return c;
  }

  // 从接片点沿两段胶片各走 u。先绕长轴翻转，再把中线卷成半椭圆。
  // 两端在 u=0 的滚转角差为 πp；p=1 时接片点两条边互换，远端同向相接。
  function section(side,u,p,bend) {
    const a=PI*bend*u, sin=Math.sin(a),cos=Math.cos(a);
    const x=side*(92*(1-p)+(1-bend)*376*u+bend*282*sin);
    const y=-180*bend*cos;
    const angle=PI*p*(side>0 ? 1-.41*u*u : .59*u*u*u);
    const h=164.5*(1-bend)+17*bend;
    const r=h*Math.cos(angle),z=h*Math.sin(angle);
    const project=k=>{
      const scale=1550/(1550-k*z);
      return [(x-side*k*r*sin)*scale,(y+k*r*cos)*scale];
    };
    return [project(-1),project(1)];
  }

  // 用两个仿射三角形铺一段投影梯形，沿公共边多铺约半个像素，避免亚像素亮缝。
  function triangle(img,sx,sw,a,b,c,flip) {
    g.save();
    g.transform(b[0]-a[0],b[1]-a[1],c[0]-a[0],c[1]-a[1],a[0],a[1]);
    g.beginPath(); g.moveTo(-.045,0); g.lineTo(1.055,0); g.lineTo(-.045,1.1); g.closePath(); g.clip();
    if (flip) g.transform(-1,0,0,-1,1,1);
    g.drawImage(img,sx,0,sw,840,-.032,0,1.064,1);
    g.restore();
  }

  function strip(i,p,bend,t) {
    const side=i?1:-1, img=films[i];
    g.save();
    g.translate(0,(1-p)*side*Math.sin(t*1.35)*4);
    g.lineWidth=1.35; g.strokeStyle='#f7cc92b8';
    if (p===0) {
      const x=i?92:-468;
      g.drawImage(img,x,-164.5,376,329); g.strokeRect(x,-164.5,376,329);
      g.restore(); return;
    }
    const n=32, sw=img.width/n;
    const top=[],bottom=[];
    for (let k=0;k<=n;k++) {
      const [a,b]=section(side,i?k/n:1-k/n,p,bend);
      if (k) {
        const sx=(k-1)*sw;
        triangle(img,sx,sw,top[k-1],a,bottom[k-1],false);
        triangle(img,sx,sw,b,bottom[k-1],a,true);
      }
      top.push(a); bottom.push(b);
    }
    const edge=top.concat(bottom.reverse());
    g.beginPath(); edge.forEach(([x,y])=>g.lineTo(x,y)); g.closePath();
    g.stroke();
    if (p>.42) {
      const light=gradient(g.createLinearGradient(0,-180,0,180),['#829cbd','#fff','#8999ae','#f7fbff']);
      g.fillStyle=light; g.globalAlpha*=ramp(.42,.98,p); g.fill();
    }
    g.restore();
  }

  function bloom(x,y,r,color) {
    const glow=g.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,color); glow.addColorStop(1,'transparent');
    g.fillStyle=glow; g.fillRect(x-r,y-r,2*r,2*r);
  }

  // 同一印版的两面采用相反的反射梯度；细倒角沿下边翻到里侧。
  function silver(t,flash,settleTime) {
    g.save();
    const k=2.76*(1+.079*Math.sin(21*settleTime)*Math.exp(-6.8*settleTime));
    g.scale(k,k); g.translate(-120,-98);
    const drift=7*Math.sin(t*.83);
    const face=gradient(g.createLinearGradient(13,54,108+drift,130),
      ['#495462','#cad6e2','#fff','#9fb0c4','#43505e','#899aac','#f5faff','#8798a8']);
    const back=gradient(g.createLinearGradient(168,23,210+drift,159),
      ['#eff7ff','#6d7e93','#283343','#a7b9cd','#ffffff','#8496a9','#425269','#eff9ff']);
    g.lineJoin='round'; g.lineWidth=.7; g.strokeStyle='#dceaff';
    for (const [path,fill] of [[mark.left,face],[mark.right,back]]) {
      g.fillStyle=fill; g.fill(path); g.stroke(path);
    }
    g.fillStyle=gradient(g.createLinearGradient(20,110,218,145),['#aec2d5','#fff','#4a5d73','#e2ecf8','#fff']);
    g.fill(mark.bevel); g.lineWidth=.65; g.strokeStyle='#fff'; g.stroke(mark.rim);
    bloom(120,31,35,'#abcfff53');
    g.fillStyle=gradient(g.createLinearGradient(114,0,126,0),['#70859c','#fff','#738696','#27354a','#e4f3ff','#879bab']);
    g.fill(mark.clasp); g.lineWidth=.5; g.stroke(mark.clasp);
    for (let i=0;i<5;i++) {
      const y=19+i*6.2;
      g.beginPath(); g.moveTo(120,y-3.3); g.lineTo(123.8,y); g.lineTo(120,y+3.3); g.lineTo(116.2,y); g.closePath();
      g.fillStyle=i%2?'#daeeff':'#fff'; g.fill();
      g.beginPath(); g.moveTo(116.2,y); g.lineTo(120,y-3.3); g.lineTo(120,y+3.3); g.fillStyle='#8395a8'; g.fill();
    }
    const sparkle=.76+.19*Math.sin(t*2.3)+flash*.68;
    g.translate(120,19); g.scale(sparkle,sparkle); g.translate(-120,-19);
    bloom(120,19,22,'#b4dcffbb'); g.fillStyle='#fff'; g.fill(mark.flare);
    g.restore();
  }

  function draw(now) {
    const t=quiet?0:now/1000;
    const p=progress, bend=ramp(.57,1,p),silvering=ramp(.82,1,p);
    const settleTime=joined?Math.max(0,(now-joined)/1000):0;
    const flash=joined?Math.max(0,1-settleTime/.82)**3:0;
    g.setTransform(canvas.width/1000,0,0,canvas.height/680,canvas.width/2,canvas.height/2);
    g.clearRect(-500,-340,1000,680);
    g.save(); g.globalAlpha=1-silvering;
    for (const side of [-1,1]) bloom(side*233,0,305,'#e2a55525');
    if (p<1) {
      strip(0,p,bend,t); strip(1,p,bend,t);
      const gap=92*(1-p);
      for (const side of [-1,1]) bloom(side*gap,-180*bend,56,'#ffe4b72e');
    }
    g.restore();
    if (silvering) {
      g.save(); g.globalAlpha=silvering;
      bloom(0,-25,336,'#cadfff27'); bloom(20,138,190,'#a1c2ef21');
      silver(t,flash,settleTime); g.restore();
    }
    labels.style.opacity=hint.style.opacity=String(1-ramp(0,.27,p));
  }

  function resize() {
    if (root.hidden) return;
    // 与主舞台相同，转动时按最高双倍密度合成，避免高分屏重复填充透明像素。
    const dpr=Math.max(1,Math.min(2,window.devicePixelRatio || 1));
    const w=Math.round(button.clientWidth*dpr);
    if (!w) return;
    canvas.width=w; canvas.height=Math.round(w*.68); draw(performance.now());
  }

  function reveal(sound,now) {
    progress=1; motion=drag=null; joined=sound && !quiet ? now : 0;
    button.setAttribute('aria-disabled','true'); button.tabIndex=-1;
    button.setAttribute('aria-label','莫比乌斯环');
    labels.hidden=hint.hidden=true; words.hidden=false;
    if (sound) {
      ctx.audio.playMusicBoxNote(2);
      chime=setTimeout(()=>ctx.audio.playMusicBoxNote(5),220);
    }
    if (joined) {
      [...words.children].forEach((line,i)=>line.animate?.([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],
        {duration:900,delay:110+410*i,easing:'ease-out',fill:'backwards'}));
    }
    root.dataset.spliced='1';
  }

  function tick(now) {
    if (motion) {
      const u=clamp((now-motion.start)/motion.duration);
      progress=motion.from+(motion.to-motion.from)*ease(u);
      if (u===1) {
        if (motion.to) reveal(true,now);
        else motion=null;
      }
    }
    draw(now); raf=requestAnimationFrame(tick);
  }

  function settle(to) {
    drag=null;
    if (quiet) {
      if (to) reveal(true,performance.now());
      else progress=0;
      draw(performance.now()); return;
    }
    motion={from:progress,to,start:performance.now(),duration:to?Math.max(260,1580*(1-progress)):440};
  }

  function down(e) {
    if (progress===1 || motion?.to || !e.isPrimary || e.button!==0) return;
    const box=button.getBoundingClientRect();
    button.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,side:e.clientX<box.left+box.width/2?1:-1,span:box.width*.29,p:progress};
    motion=null;
  }
  function move(e) {
    if (e.pointerId!==drag?.id || quiet) return;
    const dx=(e.clientX-drag.x)*drag.side;
    progress=Math.min(.96,clamp(drag.p+dx/drag.span));
  }
  function release(e) {
    if (e.pointerId!==drag?.id) return;
    move(e);
    const tap=Math.abs(e.clientX-drag.x)<7;
    settle(e.type==='pointerup' && (tap || quiet || progress>.13)?1:0);
  }

  function back() {
    ctx.nav.closeRitual(name);
    const house=ctx.ui.getOverlayRoot('ending_trilogy');
    if (house.hidden || house.dataset.stage!=='4') ctx.nav.openRitual('ending_trilogy',{stage:4});
    else house.querySelector('[data-exit="mobius_splice"]')?.focus({preventScroll:true});
  }

  function init(context) {
    ctx=context; root=ctx.ui.getOverlayRoot(name);
    const copy=ctx.data.mobiusCopy;
    mark=Object.fromEntries(Object.entries(ctx.data.mobiusMark).map(([k,path])=>[k,new Path2D(path)]));
    root.setAttribute('aria-label','莫比乌斯环');
    root.innerHTML=`<style id="style-ritual-mobius_splice">${css}</style>
      <div class="ms-room"><div class="ms-table">
        <button type="button" data-splice aria-label="${copy.hint}">
          <canvas width="1000" height="680" aria-hidden="true"></canvas>
          <span class="ms-labels">${copy.ends.map(end=>`<span>${end.label}</span>`).join('')}</span>
        </button>
        <div class="ms-text" aria-live="polite">
          <button type="button" class="ms-hint">${copy.hint}</button>
          <div class="ms-joined" hidden><p><span>${copy.joined[0].replace('，','，</span><span>')}</span></p><p>${copy.joined[1]}</p></div>
        </div>
      </div><nav><button type="button" data-return>${copy.back}</button><button type="button" data-replay>${copy.replay}</button></nav></div>`;
    button=root.querySelector('[data-splice]'); canvas=button.querySelector('canvas'); g=canvas.getContext('2d');
    labels=root.querySelector('.ms-labels'); hint=root.querySelector('.ms-hint'); words=root.querySelector('.ms-joined');
    observer=new ResizeObserver(resize);
    button.onpointerdown=down; button.onpointermove=move; button.onpointerup=button.onpointercancel=button.onlostpointercapture=release;
    button.onclick=e=>{ if (!e.detail && !motion?.to && progress<1) settle(1); };
    hint.onclick=()=>{ if (!motion?.to && progress<1) settle(1); };
    root.querySelector('[data-return]').onclick=back;
    root.querySelector('[data-replay]').onclick=()=>ctx.nav.goToScene('S01A',{reveal:0,pauseAuto:true});
    root.onkeydown=e=>{ if (e.key==='Escape') { e.preventDefault(); back(); } };
  }

  function open(opts={}) {
    const token=++run;
    quiet=ctx.state.reducedMotion; progress=joined=0; motion=drag=null;
    root.hidden=false; root.dataset.spliced='0';
    button.setAttribute('aria-disabled','false'); button.tabIndex=0;
    button.setAttribute('aria-label',ctx.data.mobiusCopy.hint);
    labels.hidden=hint.hidden=false; words.hidden=true;
    if ([true,1,'1'].includes(opts.spliced)) reveal(false,performance.now());
    else ctx.data.mobiusCopy.ends.forEach(({id},i)=>{
      films[i]=negative(i,null);
      const scene=ctx.data.scenes.find(s=>s.id===id);
      ctx.shaders.loadImageSafe(scene.raw).then(({img})=>{
        if (token!==run || !img || progress===1) return;
        films[i]=negative(i,img); draw(performance.now());
      });
    });
    resize(); observer.observe(button);
    if (!quiet) raf=requestAnimationFrame(tick);
  }

  function close() {
    ++run; cancelAnimationFrame(raf); clearTimeout(chime); observer.disconnect();
    words.getAnimations({subtree:true}).forEach(a=>a.cancel());
    drag=motion=null; films=[]; root.hidden=true; canvas.width=canvas.height=1;
    delete root.dataset.spliced;
  }

  window.CINEMA.registerRitual(name,{init,open,close,isOpen:()=>!!root && !root.hidden});
})();
