(() => {
  'use strict';
  const C=window.CINEMA, $=id=>document.getElementById(id);
  const curtain=$('ticketCurtain'), card=$('ticketCard'), status=$('ticketStatus'), escape=$('ticketEscape');
  const canvas=$('ticketMobius'), ctx=canvas.getContext('2d');
  const query=new URLSearchParams(location.search), local=location.protocol==='file:';
  const preview=query.get('preload')==='1', ticket=!preview && query.get('ticket')==='1';
  const images=new Map(), tau=2*Math.PI;
  let torn=false, drag, timer, frame, started=0, last=0, closed=0, shown=0, target=0, percent=0;

  // 与舞台保持相同的跨域模式和地址；两幕共用的一张原片只装一次。
  async function image(url) {
    const {img,ok}=await C.shaders.loadImageSafe(url);
    if (!ok) throw new Error('底片未到');
    if (img.decode) await img.decode();
    images.set(url,img);
  }
  function remember(urls) {
    // 首刷时服务线程可能还没接管页面，只补齐已加载的文件。
    if (local || !navigator.serviceWorker) return;
    navigator.serviceWorker.ready.then(reg=>reg.active?.postMessage({warm:urls})).catch(()=>{});
  }
  async function background(first) {
    const remaining=new Set();
    for (const s of C.data.scenes) {
      for (const url of [s.raw,s.rawAlt,s.art]) if (url && !first.has(url)) remaining.add(url);
    }
    remaining.add('./assets/darkroom/photo_by_you_best.webp');
    const sounds=[...C.audio.effects.slice(3),'darkroom'];
    const jobs=Array.from(remaining,url=>()=>image(url));
    for (const key of sounds) jobs.push(()=>C.audio.warmAudio(key));
    let complete=true;
    async function run() {
      while (jobs.length) {
        try { await jobs.shift()(); } catch { complete=false; }
      }
    }
    await Promise.all([run(),run(),run()]);
    if (!complete) return;
    remember([...remaining,...sounds.map(C.audio.pathFor)]);
    const film=$('film'), url='./assets/video/for_han_film_720p_web.mp4';
    if ((!local && !navigator.onLine) || film.hasAttribute('src') || !$('filmLayer').hidden) return;
    if (Array.isArray(window.__AVAILABLE_MEDIA__) && !window.__AVAILABLE_MEDIA__.includes(url)) return;
    film.preload='metadata'; film.src=url;
  }
  async function preload() {
    const first=new Set(C.data.scenes.slice(0,3).flatMap(s=>[s.raw,s.art]));
    const sounds=['main',...C.audio.effects.slice(0,3)];
    // 主配乐占一半，其余按资源计。流末尾保留解码份额，失败的项目不记为完成。
    const units=first.size+sounds.length-1;
    let progress=0;
    function meter(weight) {
      let part=0;
      return value=>{
        progress+=weight*(value-part); part=value;
        if (!ticket && !preview) target=Math.min(.99,progress);
      };
    }
    await Promise.all([
      ...sounds.map(async key=>{
        const update=meter(key==='main' ? .5 : .5/units);
        await C.audio.warmAudio(key,(bytes,total)=>{ if (total>0) update(.94*Math.min(1,bytes/total)); });
        update(1);
      }),
      ...[...first].map(async url=>{ await image(url); meter(.5/units)(1); })
    ]);
    remember([...first,...sounds.map(C.audio.pathFor)]);
    if (preview) return;
    target=1;
    await background(first);
  }

  // 参数 t 绕轴一周，横向基向量转过半周；接片两端的内外齿孔正好互换。
  const band=document.createElement('canvas'), ink=band.getContext('2d');
  function point(t,w=0) {
    const r=93+w*Math.cos(t/2), shear=w*.82*Math.sin(t/2);
    return [r*Math.sin(t)+shear*Math.cos(t),.68*(-r*Math.cos(t)+shear*Math.sin(t))];
  }
  function space(c) {
    c.setTransform(c.canvas.width/250,0,0,c.canvas.height/180,0,0);
    c.translate(125,90); c.rotate(-.105);
  }
  // 将金属渐层、边线和齿孔栅格化一次；逐帧只裁切弧长和绘制接片反光。
  function prepare() {
    const size=Math.ceil(canvas.clientWidth*Math.min(3,window.devicePixelRatio||1));
    if (!size || (size===canvas.width && canvas.height===Math.round(size*.72))) return;
    canvas.width=band.width=size; canvas.height=band.height=Math.round(size*.72);
    space(ink);
    const metal=ink.createLinearGradient(-90,-67,97,59);
    ['#d8b989','#fff3dd','#93847a','#c9c8c3','#f6fbff','#8e8d92','#d9bc90','#fff8ea','#8e8073'].forEach((color,i)=>metal.addColorStop(i/8,color));
    function strip(a,b,left,right,fill) {
      const n=Math.max(1,Math.ceil((b-a)*42));
      ink.beginPath();
      for (let i=0;i<=n;i++) ink.lineTo(...point(a+(b-a)*i/n,left));
      for (let i=n;i>=0;i--) ink.lineTo(...point(a+(b-a)*i/n,right));
      ink.closePath(); ink.fillStyle=fill; ink.fill();
    }
    for (const a of [0,Math.PI]) {
      const b=a+Math.PI;
      strip(a,b,-11,11,metal);
      strip(a,b,-10,10,'#30262551');
      strip(a,b,-6,6,metal);
      strip(a,b,-5,5,'#30282340');
      strip(a,b,-.65,.65,'#fff8ee3b');
      strip(a,b,10,11,'#fff9ed95');
    }
    for (let i=0;i<96;i++) {
      const t=i*tau/96;
      for (const w of [-8,8]) strip(t+.012,t+.051,w-1.12,w+1.12,'#241f1dd9');
      if (i%4===0) strip(t,t+.009,-5.8,5.8,'#3c2b205e');
    }
    strip(0,.016,-11,11,'#f3faff');
  }
  function gleam(t,intensity,radius) {
    const [x,y]=point(t);
    ctx.save(); ctx.translate(x,y); ctx.globalAlpha=intensity;
    const glow=ctx.createRadialGradient(0,0,0,0,0,radius);
    glow.addColorStop(0,'#fff'); glow.addColorStop(.13,'#dbeeffc9'); glow.addColorStop(.42,'#b6d5ff4d'); glow.addColorStop(1,'#abcfff00');
    ctx.fillStyle=glow; ctx.fillRect(-radius,-radius,2*radius,2*radius);
    ctx.fillStyle='#f6fdff'; ctx.beginPath();
    ctx.moveTo(0,-4); ctx.lineTo(1,-1); ctx.lineTo(7,0); ctx.lineTo(1,1); ctx.lineTo(0,4); ctx.lineTo(-1,1); ctx.lineTo(-7,0); ctx.lineTo(-1,-1); ctx.fill();
    ctx.restore();
  }
  function draw(now) {
    if (!ctx || !ink) return;
    prepare();
    const t=shown*tau, age=closed?(now-closed)/1000:0;
    const flash=closed && !C.reducedMotion ? Math.sin(Math.PI*Math.min(1,age/1.16)) : 0;
    ctx.resetTransform(); ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.globalAlpha=.14; ctx.drawImage(band,0,0); ctx.globalAlpha=1;
    ctx.save(); space(ctx);
    if (shown<1) {
      ctx.beginPath(); ctx.moveTo(0,0); ctx.ellipse(0,0,182,182*.68,0,-Math.PI/2,t-Math.PI/2); ctx.closePath(); ctx.clip();
    }
    ctx.resetTransform(); ctx.drawImage(band,0,0);
    if (flash>0) {
      ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=flash*.52;
      ctx.shadowColor='#c4e5ff'; ctx.shadowBlur=canvas.width*.036; ctx.drawImage(band,0,0);
    }
    ctx.restore(); space(ctx);
    const pulse=C.reducedMotion ? 1 : .88+.12*Math.cos(now*.0026);
    gleam(t,pulse,shown===1?16+flash*14:12);
    if (flash>0) gleam(tau*age/1.16,flash*.66,22);
  }
  function animate(now) {
    frame=0;
    if (torn || curtain.hidden) return;
    const dt=Math.max(0,now-last); last=now;
    const duration=local?590:C.state.isRevisit?95:460;
    if (preview || ticket || C.reducedMotion) shown=target;
    else shown=Math.min(target,shown+dt/duration);
    const value=Math.floor(shown*100);
    if (shown===1 && !closed) {
      closed=now; clearTimeout(timer); escape.hidden=true;
      status.setAttribute('role','status');
      status.textContent='装片完成 · 沿着虚线撕开票根入场';
      card.disabled=false; curtain.dataset.phase='ready';
    } else if (!closed && value!==percent) {
      percent=value; status.textContent=`正在校光装片 · ${value}%`;
    }
    draw(now);
    if (!C.reducedMotion || (!closed && !preview)) frame=requestAnimationFrame(animate);
  }
  function open() {
    curtain.hidden=false;
    if (started) return;
    started=last=performance.now();
    target=preview ? .68 : ticket ? 1 : 0;
    if (!preview && !ticket) timer=setTimeout(()=>{ if (!closed && !torn) escape.hidden=false; },15000);
    animate(started);
    preload().catch(()=>{ /* 未解码的文件不放行；信号弱时仍可手动入场。 */ });
  }
  function enter() {
    if (torn || curtain.hidden || card.disabled) return;
    torn=true; drag=null; clearTimeout(timer); cancelAnimationFrame(frame);
    C.audio.unlock(); C.audio.playFoley('ticket_tear');
    card.classList.remove('tearing');
    card.style.setProperty('--cut',1); card.classList.add('torn');
    // 首刷先落到黑场，避免票根和准映证之间闪出第一张照片。
    if (!C.state.isRevisit) curtain.classList.add('blackout');
    setTimeout(()=>curtain.classList.add('away'),C.reducedMotion?0:215);
    setTimeout(()=>{
      curtain.hidden=true;
      if (C.state.isRevisit) C.ui.syncLayers();
      else C.dragon.open();
    },C.reducedMotion?30:660);
  }
  escape.onclick=()=>{
    if (escape.hidden || torn) return;
    card.disabled=false; escape.hidden=true; enter();
  };
  window.addEventListener('resize',()=>{ if (started && !torn && !frame) draw(performance.now()); });
  document.addEventListener('keydown',e=>{
    if (e.target===document.body && !curtain.hidden && ['Enter',' '].includes(e.key)) enter();
  });
  card.addEventListener('pointerdown',e=>{
    if (card.disabled || torn || drag || e.button!==0 || !e.isPrimary) return;
    const box=card.getBoundingClientRect(), perf=$('ticketPerf').getBoundingClientRect();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,width:box.width,near:Math.abs(e.clientY-perf.top-perf.height/2)<50};
    card.setPointerCapture(e.pointerId);
  });
  card.addEventListener('pointermove',e=>{
    if (drag?.id!==e.pointerId || !drag.near) return;
    const dx=e.clientX-drag.x;
    card.classList.add('tearing');
    card.style.setProperty('--edge',dx<0?'right':'left');
    card.style.setProperty('--hinge',dx<0?'left':'right');
    card.style.setProperty('--tilt',dx<0?1:-1);
    const p=Math.abs(dx)/(drag.width*.44);
    card.style.setProperty('--cut',Math.min(1,p));
    if (p>=1) enter();
  });
  function release(e) {
    // 触屏浏览器可能要到抬手才授予播放权限，拖动过线后在这里补一次唤醒。
    if (torn && e.type==='pointerup') C.audio.unlock();
    if (drag?.id!==e.pointerId) return;
    if (e.type==='pointerup' && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<12) { enter(); return; }
    drag=null; card.classList.remove('tearing'); card.style.setProperty('--cut',0);
  }
  for (const event of ['pointerup','pointercancel','lostpointercapture']) card.addEventListener(event,release);
  card.addEventListener('click',e=>{ if (!e.detail) enter(); });
  C.ticket={open,enter,get blocking(){return !torn && !curtain.hidden;},get progress(){return shown;}};
})();
