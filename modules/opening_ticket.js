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

  // 与散场银印共用 240×194 母版。环心 (116,116)，从斜扣下端向上排十颗。
  const band=document.createElement('canvas'), ink=band.getContext('2d');
  const gemCenters=Array.from({length:10},(_,i)=>[139+3*i,77-56*i/9]);
  function space(c) {
    const k=c.canvas.height/202;
    c.setTransform(k,0,0,k,c.canvas.width/2-116*k,4*k);
  }
  // 银带的镜面暗线、磨砂和扣眼只在尺寸变化时重印，慢网等待期间纹理不闪动。
  function prepare() {
    const size=Math.ceil(canvas.clientWidth*Math.min(3,window.devicePixelRatio||1));
    if (!size || (size===band.width && band.height===Math.round(size*.72))) return;
    canvas.width=band.width=size; canvas.height=band.height=Math.round(size*.72);
    space(ink);
    const m=C.data.mobiusMark;
    function silver(x,y,u,v,colors) {
      const g=ink.createLinearGradient(x,y,u,v);
      colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
      return g;
    }
    function print(d,fill,stroke,width=1) {
      const path=new Path2D(d);
      if (fill) { ink.fillStyle=fill; ink.fill(path); }
      if (stroke) { ink.strokeStyle=stroke; ink.lineWidth=width; ink.stroke(path); }
      return path;
    }
    ink.lineJoin='round'; ink.lineCap='round';
    const satin=silver(61,58,162,176,['#a1a2ae','#eaecf1','#c3cad4','#f8f6fc','#a9adb6']);
    const matte=print(m.left,satin,'#fbf8ed',.85);
    matte.addPath(print(m.right,silver(153,65,175,175,['#c4c7d2','#efeef6','#bcc1ca','#fcfbfe','#9699a5']),'#f4f6ff',.85));
    ink.save(); ink.clip(matte);
    let seed=1227;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for (let i=0;i<3500;i++) {
      const angle=tau*random(), r=49+24*random(), d=.35+.85*random();
      ink.fillStyle=i%3?'#fff9':'#4d53665c';
      ink.fillRect(116+r*Math.cos(angle),116+r*Math.sin(angle),d,d);
    }
    // 以实拍左侧和下弧的两道弯曲暗反光为界，把镜面掀过磨砂面。
    print('M57 161 C42 109 74 50 144 61 C92 26 16 101 57 161Z',
      silver(45,105,73,112,['#878393','#fff','#f6f5fb','#52505c','#ececf3','#fff']));
    print('M72 145 C102 195 168 166 176 141 C173 181 99 219 72 145Z',
      silver(116,163,126,190,['#878698','#fff','#f7f7fb','#b7bec9','#fbfaff','#9fa3b0']));
    print(m.bevel,silver(45,110,187,139,['#403f4d','#faf8ff','#9397a0','#fff','#51515c']));
    print('M81 67 Q56 77 56 94 C59 98 58 107 54 131 Q63 100 61 93 Q53 85 81 67Z M118 172 Q130 185 155 163 Q136 176 118 172Z M177 121 Q184 78 140 55 Q181 82 177 121Z','#282836');
    print(m.rim,null,'#ffffffe0',1.2);
    ink.restore();
    const frame=silver(133,67,150,75.2,['#666978','#f9fbff','#a1a6b5','#59586b','#f4f6ff','#999ba5']);
    print(m.clasp,frame,'#e9eefa',1.05);
    for (const [x,y] of gemCenters) {
      const stone=silver(x-2,y-2,x+2,y+2,['#fff','#a6b7d1','#fff','#eceaff','#818ba6']);
      ink.beginPath(); ink.arc(x,y,2.89,0,tau);
      ink.fillStyle=stone; ink.fill(); ink.strokeStyle='#575765'; ink.lineWidth=.72; ink.stroke();
      ink.fillStyle='#fff'; ink.fillRect(x-1.5,y-1.85,1.8,1.8);
    }
  }
  function gleam(x,y,intensity,radius) {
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
    const flash=closed && age<1.16 && !C.reducedMotion ? Math.sin(Math.PI*age/1.16) : 0;
    ctx.resetTransform(); ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.save();
    if (shown<1) {
      ctx.globalAlpha=.32; ctx.drawImage(band,0,0); ctx.globalAlpha=1;
      space(ctx); ctx.beginPath(); ctx.moveTo(116,116);
      ctx.arc(116,116,150,-Math.PI/2,t-Math.PI/2); ctx.closePath(); ctx.clip();
      ctx.resetTransform();
    }
    ctx.drawImage(band,0,0);
    ctx.restore(); space(ctx);
    const pulse=C.reducedMotion ? .75 : .68+.18*Math.cos(now*.0021);
    if (!closed) gleam(116+61*Math.sin(t),116-61*Math.cos(t),pulse,14);
    gleam(...gemCenters[7],pulse*(closed?1:.52),16+flash*13);
    if (flash>0) {
      const a=tau*age/1.16+.45;
      gleam(116+61*Math.sin(a),116-61*Math.cos(a),flash*.85,25);
    }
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
    // 在首帧印银和测量票面之前，同步发起主轨预解。
    preload().catch(()=>{ /* 未解码的文件不放行；信号弱时仍可手动入场。 */ });
    animate(started);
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
  C.ticket={open,enter,gemCenters,get blocking(){return !torn && !curtain.hidden;},get progress(){return shown;}};
})();
