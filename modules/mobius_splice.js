(() => {
  'use strict';

  const name='mobius_splice', M=window.__MOBIUS_ENGINE__=window.__MOBIUS_ENGINE__ || {};
  const stops={wall:.24,ribbon:.48,flow:.68,pendant:1}, duration=11.5;
  const local=location.protocol==='file:';
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const span=(a,b,t)=>clamp((t-a)/(b-a));
  const smooth=(a,b,t)=>{ const u=span(a,b,t); return u*u*(3-2*u); };
  const phaseAt=t=>t<.28?'wall':t<.54?'ribbon':t<.84?'flow':'pendant';
  const css=`
    [data-ritual="mobius_splice"] { background:#09090b; text-align:center; user-select:none; -webkit-user-select:none; }
    .ms-stage { position:absolute; inset:0; color:var(--ivory); font-family:var(--font-serif);
      background:radial-gradient(ellipse 68% 66% at 50% 39%,#252630,#16171d 45%,#0c0c10 74%,#08080a); }
    .ms-field,.ms-field canvas,.ms-veil { position:absolute; inset:0; width:100%; height:100%; display:block; }
    .ms-field { outline-offset:-5px; touch-action:none; -webkit-touch-callout:none; -webkit-tap-highlight-color:transparent; }
    .ms-field canvas,.ms-veil,.ms-poem { pointer-events:none; }
    [data-spliced="1"] .ms-field { cursor:grab; }
    [data-spliced="1"] .ms-field:active { cursor:grabbing; }
    .ms-veil { background:linear-gradient(transparent 48%,#08070847 63%,#080708df 90%,#080708f2); }
    .ms-poem { position:absolute; width:100%; padding:0 10px; left:0; font-size:clamp(13px,3.55vw,17px);
      line-height:1.94; letter-spacing:.06em; text-wrap:balance; text-shadow:0 1px 7px #08080add; }
    [data-ritual="mobius_splice"]:not([data-phase]) .ms-poem { visibility:hidden; }
    .ms-poem p { margin:0; }
    .ms-poem p:nth-child(-n+2) { text-shadow:0 1px #08080a; will-change:opacity; }
    .ms-veil { will-change:opacity; }
    .ms-poem .ms-last { color:#ecd6b1; font-size:1.13em; letter-spacing:.17em; text-indent:.17em; margin-top:.17em; }
    .ms-poem .ms-place { color:#f3d9ad; font-variant-numeric:tabular-nums; letter-spacing:.08em; }
    .ms-foot { position:absolute; bottom:env(safe-area-inset-bottom,0px); left:50%; transform:translateX(-50%);
      width:min(92%,500px); font-size:clamp(12px,3.33vw,14px); color:#bcb6ac; }
    .ms-foot button,.ms-print button { min-height:42px; letter-spacing:.09em; }
    .ms-foot button:hover,.ms-print button:hover { color:white; }
    .ms-foot nav { display:flex; align-items:center; justify-content:center; white-space:nowrap; }
    .ms-foot nav button { padding:0 clamp(8px,3.5vw,23px); }
    .ms-foot nav i { width:1px; height:10px; background:#e5d2ba3d; }
    .ms-save { color:#e6cfac; padding:0 16px; }
    .ms-save svg { width:15px; height:15px; vertical-align:-.19em; margin-right:.65em; }
    .ms-rail { width:min(100%,410px); margin:auto; height:40px; position:relative; display:flex; align-items:center; transition:opacity .6s; }
    .ms-rail button { width:38px; display:grid; place-items:center; flex-shrink:0; }
    .ms-rail button::before { content:''; width:7px; height:10px; border-inline:2px solid currentColor; }
    .ms-rail button[aria-label="接着看"]::before { border:6px solid transparent; border-left:9px solid currentColor; width:0; height:0; }
    .ms-rail::before,.ms-rail::after { content:''; position:absolute; left:38px; right:12px; height:1px; background:#fff4df45; pointer-events:none; }
    .ms-rail::after { background:#e7cda0; transform-origin:left; transform:scaleX(var(--ms-pos,0)); will-change:transform; }
    .ms-rail input { position:relative; z-index:1; width:100%; min-width:0; height:40px; appearance:none; -webkit-appearance:none; cursor:ew-resize;
      margin:0 12px 0 0; padding:0; touch-action:none; background:transparent; }
    .ms-rail input::-webkit-slider-thumb { appearance:none; width:7px; height:7px; border-radius:50%; background:#ffe5bb; }
    .ms-rail input::-moz-range-thumb { width:7px; height:7px; border:none; border-radius:50%; background:#ffe5bb; }
    .ms-rail input:focus-visible { outline:1px solid var(--gold); }
    .ms-foot .ms-tools .ms-help { display:block; line-height:26px; font-size:.92em; color:#b5b1a9; letter-spacing:.09em; }
    .ms-rest:not(:focus-within):not(:active) { opacity:.14; }
    .ms-rest button { visibility:hidden; }
    .ms-rest input::-webkit-slider-thumb { width:7px; height:3px; box-shadow:none; }
    .ms-rest:focus-within,.ms-rest:active { transition:none; }
    .ms-arrive { animation:ms-arrive .8s ease-out; }
    @keyframes ms-arrive { from { opacity:0; transform:translateY(4px) } to { opacity:1; transform:none } }
    .ms-print { position:absolute; inset:0; background:#070709f7; padding:max(12px,env(safe-area-inset-top)) 10px max(9px,env(safe-area-inset-bottom));
      display:grid; grid-template-rows:minmax(0,1fr) auto auto; justify-items:center; align-items:center; gap:8px; color:var(--ivory); }
    .ms-print img { display:block; width:auto; height:auto; max-width:100%; max-height:100%; object-fit:contain; user-select:auto; -webkit-user-select:auto; -webkit-touch-callout:default; }
    .ms-print span { font-size:13px; letter-spacing:.12em; color:var(--ash); }
    .ms-print button { font-size:14px; padding:0 2em; }
    @media (max-height:590px) {
      .ms-foot button { min-height:35px; } .ms-rail,.ms-rail input { height:35px; }
      .ms-poem { font-size:12px; line-height:1.55; } .ms-foot { font-size:12px; }
    }
    @media (max-height:490px) and (orientation:landscape) {
      .ms-foot { width:min(96%,670px); } .ms-tools { display:flex; justify-content:center; align-items:center; }
      .ms-foot .ms-tools .ms-help { display:none; } .ms-foot nav button { padding:0 11px; } .ms-save { padding:0 12px; }
    }
    @media (prefers-reduced-motion:reduce) { .ms-rail { transition:none; } .ms-arrive { animation:none; } }
  `;

  let ctx,root,current;
  function init(context) {
    ctx=context; root=ctx.ui.getOverlayRoot(name);
    root.setAttribute('aria-label','莫比乌斯环');
    root.innerHTML=`<style id="style-ritual-mobius_splice">${css}</style>
      <div class="ms-stage">
        <div class="ms-field" data-splice tabindex="0" role="group" aria-label="我和你的胶片"></div>
        <div class="ms-veil"></div>
        <div class="ms-poem" aria-live="polite">
          <p>这三年里的每一格，我都替你留着。</p>
          <p>把一条胶片拧半圈首尾接上，就没有正面反面。</p>
          <p>从第一格走到最后一格，最后又回到了你身边。</p>
          <p class="ms-last">这一圈，没有散场。</p>
          <p class="ms-place"></p>
        </div>
        <div class="ms-foot">
          <div class="ms-tools" hidden>
            <span class="ms-help">拖动转一转 · 长按银环 · 轻拨宝石</span>
            <button type="button" class="ms-save" data-save><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true"><path d="M10 1v12m-4-4 4 4 4-4M2 12v5h16v-5"/></svg>存下这枚环</button>
            <nav aria-label="放映"><button type="button" data-rewind>重看变形</button><i></i><button type="button" data-return>回到散场</button><i></i><button type="button" data-replay>从第一幕重映</button></nav>
          </div>
          <div class="ms-rail">
            <button type="button" data-play aria-label="停一会儿"></button>
            <input type="range" min="0" max="10000" step="1" value="0" aria-label="来回拖动，重温这一格">
          </div>
        </div>
      </div>
      <div class="ms-print" role="dialog" aria-label="吊坠纪念图" hidden>
        <img data-keepsake alt="致 涵 · 2026.12.27　把一条胶片拧半圈首尾接上，就没有正面反面，也没有散场。　早点睡。"><span>长按图片，存到相册</span><button type="button">收好</button>
      </div>`;
  }

  // 离轴取景，光轴随屏幕留白平移。三层及拾取共用同一套列主序矩阵。
  function camera(w,h,center,diameter) {
    const d=6, near=.1, far=40, f=d*diameter/h;
    return new Float32Array([f*h/w,0,0,0, 0,f,0,0, 0,2*center-1,(far+near)/(near-far),-1,
      0,(1-2*center)*d,(2*near*far-(far+near)*d)/(near-far),d]);
  }

  function start(opts) {
    const $=s=>root.querySelector(s), stage=$('.ms-stage'), field=$('[data-splice]'), veil=$('.ms-veil');
    const poem=$('.ms-poem'), [wallLine,ribbonLine,homeLine,lastLine,place]=poem.children;
    const foot=$('.ms-foot'), tools=$('.ms-tools'), track=$('.ms-rail'), rail=$('input'), play=$('[data-play]');
    const print=$('.ms-print'), card=$('[data-keepsake]'), save=$('[data-save]');
    const geo=M.geometry, quiet=ctx.state.reducedMotion, events=new AbortController(), {signal}=events;
    const on=(obj,event,fn)=>obj.addEventListener(event,fn,{signal});
    const fixed=Object.hasOwn(stops,opts.phase)?stops[opts.phase]:[true,1,'1'].includes(opts.spliced)||quiet?1:null;
    const sound=M.audio.createSoundscape(ctx.audio);
    let t=fixed??0, running=fixed===null, origin=0, last=0, rest=0, raf=0, frames=0, phase='', dirty=true;
    let width,height,dpr,cw,ch,center,diameter,captionY,viewProj,models,wall,silver,flow,atlas,photos=[];
    let drag=null,holdTimer=0,memories=false,glow=0,gem=-1,litAt=0,hover=-1;
    let yaw=0,pitch=0,vx=0,vy=0,tx=0,ty=0,tiltX=0,tiltY=0,ref=null,sway=0,speed=0;
    let lastState,reflection,opening,pausedByPage=false,reflected=0;
    const gems=Array.from({length:10},(_,i)=>geo.sampleGemCenter(i).pos);
    const rim=Array.from({length:96},(_,i)=>geo.sampleBandSurface(i/96,0).pos);
    const request=()=>{ dirty=true; };

    // 胶片层单独保留本地原片。任何可能带同源限制的像素都不会经过纪念图画布。
    function surface(wantGL,still=false) {
      const el=document.createElement('canvas'); el.setAttribute('aria-hidden','true');
      field.append(el);
      const gl=wantGL && el.getContext('webgl2',{alpha:true,antialias:true,depth:true,premultipliedAlpha:true});
      const g=gl||el.getContext('2d',{willReadFrequently:still});
      if (gl) on(el,'webglcontextlost',e=>{ e.preventDefault(); if (field.contains(el)) rebuild(false); });
      return {el,gl,g,clear(){
        if (gl) {
          gl.viewport(0,0,el.width,el.height); gl.depthMask(true); gl.disable(gl.SCISSOR_TEST);
          gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        } else { g.setTransform(1,0,0,1,0,0); g.clearRect(0,0,el.width,el.height); }
      }};
    }
    function drop() {
      flow?.destroy(); silver?.renderer?.destroy(); wall?.controller?.destroy();
      for (const s of [wall,silver,reflection]) if (s) {
        s.el.remove(); s.el.width=s.el.height=1;
        if (s.gl&&!s.gl.isContextLost()) s.gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      wall=silver=flow=reflection=atlas=null;
    }
    function rebuild(useGL) {
      drop();
      try {
        wall=surface(useGL&&!local); silver=surface(useGL);
        wall.controller=M.wallRibbon.createController(wall.gl||null,ctx);
        if (silver.gl) silver.renderer=M.pbr.createRenderer(silver.gl,models);
        if (!silver.gl||local) reflection=surface(false);
        root.dataset.backend=silver.gl?'webgl2':'canvas2d';
        root.dataset.wallBackend=wall.gl?'webgl2':'canvas2d';
        resize(); if (photos.length) expose(photos);
      } catch (error) {
        if (!useGL) throw error;
        rebuild(false);
      }
    }
    function expose(list) {
      if (signal.aborted||!list.length) return;
      photos=list; wall.controller.setPhotos(photos);
      // 单格亮相时不把同一张原片重复印入十六格倒影。
      if (list.length>1 || t>=.315) reflect();
      request();
    }
    function reflect() {
      const next=wall.controller.buildAtlasCanvas();
      if (atlas===next && reflected===next.revision) return;
      if (atlas!==next) { flow?.destroy(); flow=null; atlas=next; }
      reflected=next.revision;
      silver.renderer?.setReflectionAtlas?.(atlas,!local && atlas?.safeToRead===true);
    }
    function prepare() {
      models=geo.buildPendantMeshes(); rebuild(true);
      // 随放映机一起编译凝银程序，避开卷曲中的同步链接；预载色板在真实底片到齐后原位更新。
      if (fixed===null && silver.gl) {
        atlas=wall.controller.buildAtlasCanvas();
        flow=M.opticalFlow.createController(silver.gl,geo,atlas);
      }
    }
    function releaseOpening() {
      if (!opening) return;
      opening.remove(); opening.width=opening.height=1; opening=null;
    }
    async function loadPhotos() {
      const scenes=ctx.data.scenes;
      const compact=src=>src.replace(/\.(png|jpg)$/i,'.webp');
      const paths=scenes.map(s=>compact(s.id==='S04'?s.rawAlt:s.raw));
      const rest=scenes.flatMap(s=>[s.art,s.rawAlt,s.raw]).filter(Boolean).map(compact);
      const dark=window.__DARKROOM_48_DATA__, rows=dark?.items||dark||[];
      const thumbs=rows.filter((_,i)=>!(i%2)).map(row=>`./assets/darkroom/thumbs/${row.webp||row.file}`);
      const copies=[];
      signal.addEventListener('abort',()=>{ for (const image of copies) image.close(); },{once:true});
      // 首格保留原片。其余底片最终只印在 256×256 的格内，提前单独缩放，避免同时重采样整批大图。
      async function decoded(img) {
        // 提前让浏览器异步解码，避免缩放时在主线程逐张解压原片。
        try { await img?.decode?.(); } catch { /* 仍可用已载入的原片。 */ }
        return img;
      }
      function keep(image,src) {
        if (signal.aborted) { image.close(); return null; }
        copies.push(image);
        return Object.assign(image,{src,naturalWidth:image.width,naturalHeight:image.height});
      }
      async function negative(src) {
        // 从同源压缩数据直接异步解码，绕开部分浏览器把整张图片读回主线程再缩放的开销。
        if (!local && window.createImageBitmap) {
          try {
            const response=await fetch(src,{signal,mode:'same-origin'});
            if (response.ok) {
              const image=await createImageBitmap(await response.blob(),{resizeWidth:432,resizeQuality:'medium'});
              return keep(image,response.url);
            }
          } catch { /* 不支持此解码方式时沿用页面的图片加载器。 */ }
        }
        if (signal.aborted) return null;
        const {img}=await ctx.shaders.loadImageSafe(src);
        if (!img||signal.aborted) return null;
        if (fixed!==null && fixed!==1) return img;
        await decoded(img);
        if (signal.aborted||!window.createImageBitmap) return img;
        const k=288/Math.min(img.naturalWidth,img.naturalHeight);
        if (k>=1) return img;
        try {
          const image=await createImageBitmap(img,{resizeWidth:Math.round(img.naturalWidth*k),
            resizeHeight:Math.round(img.naturalHeight*k),resizeQuality:'medium'});
          return keep(image,img.currentSrc||img.src);
        } catch { return img; }
      }
      // 原片和首幕成图分开就绪。起片只等原片，复用相同地址的浏览器请求；动画再等底层场景挂载。
      const openingScene=ctx.scene?.id==='S01A';
      const mounted=openingScene ? ctx.media || ctx.nav.prefetch(0) : null;
      const media=fixed===null ? openingScene && ctx.media : await mounted;
      if (signal.aborted) return;
      const first=media?.rawImg || (await ctx.shaders.loadImageSafe(openingScene ? scenes[0].raw : paths[0])).img;
      if (signal.aborted) return;
      if (fixed===null) {
        // 先把真正的起片交给合成器，再建三维场。静态片沿用零点构图，不启动计时与声景。
        if (first && t===0) {
          resize();
          const {el,g}=surface(false,true), still=M.wallRibbon.createController(null,ctx);
          opening=el; el.width=width; el.height=height;
          still.setPhotos([first]);
          still.render(g,{width,height,time:0,wallProgress:0,ribbonProgress:0,prewarm:true});
          still.destroy(); el.dataset.firstPhoto='S01A';
          await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
        }
        await mounted;
        if (signal.aborted) return;
        prepare();
        if (first) expose([first]);
        if (running) sound.startSequence(t);
        tick(performance.now());
      }
      // 正片与暗房分批就绪，保留原片顺序。限制同时解码的照片数，给每轮缩放之间留出绘制机会。
      const seen=new Set([paths[0]]), ready=first?[first]:[];
      const instant=fixed!==null && fixed!==1, step=instant ? Infinity : local ? 2 : 6;
      for (const group of [[...paths,...rest],thumbs]) {
        const batch=[...new Set(group)].filter(src=>!seen.has(src));
        for (let i=0;i<batch.length;i+=step) {
          if (!instant) await new Promise(requestAnimationFrame);
          if (signal.aborted) return;
          const chunk=batch.slice(i,i+step);
          chunk.forEach(src=>seen.add(src));
          const images=await Promise.all(chunk.map(negative));
          if (signal.aborted) return;
          ready.push(...images.filter(Boolean));
        }
        if (!instant) expose(ready.slice());
      }
      // 直达有胶片的锚点从第一帧就用完整底片，不经过播放时的分片队列。
      if (instant) { expose(ready); tick(performance.now()); }
    }
    function resize() {
      if (signal.aborted) return;
      cw=field.clientWidth||1; ch=field.clientHeight||1;
      dpr=clamp(Math.min(devicePixelRatio||1,Math.sqrt(2400000/(cw*ch))),1,2);
      width=Math.round(cw*dpr); height=Math.round(ch*dpr);
      const compact=ch<=490&&cw>ch;
      // 给两句题字、底栏与系统手势区各留一段。以开演时的字号预留，收尾不挪镜头。
      const lineHeight=parseFloat(getComputedStyle(poem).lineHeight);
      const reserved=parseFloat(getComputedStyle(foot).bottom)+(compact?70:ch<=590?131:158)+lineHeight*2.24+12;
      const base=Math.min(.674*ch,ch-reserved);
      diameter=Math.min(cw*.68,ch*.407,Math.max(90,base*.65));
      center=Math.min(.436,(base-diameter*.56-10)/ch);
      captionY=Math.min(base,ch*(center+.047)+diameter*.51);
      viewProj=camera(width,height,center,diameter*dpr);
      for (const s of [wall,silver,reflection]) if (s) {
        if (s.el.width!==width) s.el.width=width;
        if (s.el.height!==height) s.el.height=height;
      }
      request();
    }

    function frameState() {
      const solidify=smooth(.565,.818,t), time=t*duration+rest;
      const modelMat=geo.mat4Mul(geo.mat4RotateX(pitch+tiltY),geo.mat4RotateY(yaw+tiltX));
      return {width,height,time,dpr,viewProj,modelMat,camPos:[0,0,6],meshes:models,
        timelineT:t,wallProgress:span(0,.28,t),ribbonProgress:span(.28,.54,t),twistProgress:span(.32,.51,t),
        flowProgress:span(.54,.84,t),solidifyProgress:solidify,solidify,
        gemLit:clamp((t*duration-7.74)/.09+.5,0,10),activeGem:gem,memoryGlow:glow,
        swayX:sway+(quiet?0:.013*Math.sin(1.84*time)),swayY:.035*vy+tiltY*.17};
    }
    function drawSilver(state) {
      silver.clear();
      if (silver.renderer) silver.renderer.render(state);
      else M.pbr.renderCanvas2DFallback(silver.g,state);
    }
    // 本地双击打开时用独立画布映入真实十三幕。沿银带切线摆放，越靠侧缘越窄。
    function mirror(project) {
      if (!reflection) return;
      reflection.el.hidden=glow<.005||!photos.length;
      if (reflection.el.hidden) return;
      reflection.clear();
      const g=reflection.g;
      for (let i=0;i<13;i++) {
        const u=(i+.5)/13, img=photos[i%photos.length];
        const a=project(geo.sampleBandSurface(u-.023,0).pos), b=project(geo.sampleBandSurface(u+.023,0).pos);
        const c=project(geo.sampleBandSurface(u,-.78).pos), d=project(geo.sampleBandSurface(u,.78).pos);
        const w=Math.hypot(b.x-a.x,b.y-a.y), h=Math.min(w*.57,Math.hypot(c.x-d.x,c.y-d.y)*.74);
        if (h<2) continue;
        g.save(); g.scale(dpr,dpr); g.translate((a.x+b.x)/2,(a.y+b.y)/2); g.rotate(Math.atan2(b.y-a.y,b.x-a.x));
        g.beginPath(); g.ellipse(0,0,w*.54,h*.5,0,0,Math.PI*2); g.clip();
        g.globalAlpha=.25*glow; const k=Math.max(w*1.1/img.naturalWidth,h/img.naturalHeight);
        const iw=img.naturalWidth*k, ih=img.naturalHeight*k; g.drawImage(img,-iw/2,-ih/2,iw,ih); g.restore();
      }
      // 斜看时轮廓可能窄于倒影，沿同帧实体透明度再次裁切。
      g.save(); g.globalCompositeOperation='destination-in'; g.drawImage(silver.el,0,0); g.restore();
    }
    function draw(now) {
      const state=lastState=frameState();
      const fade=1-smooth(.545,.737,t);
      wall.el.hidden=!fade; silver.el.hidden=t<=.54;
      if (fade) {
        wall.el.style.opacity=String(fade); wall.clear();
        wall.controller.render(wall.g,{...state,opacity:1,prewarm:running});
      }
      // 拖动和直达时按需补建，图集版本改变会触发重新取色。
      if (t>=.315&&!atlas) reflect();
      if (t>=.315&&t<.84&&!flow) flow=M.opticalFlow.createController(silver.gl||null,geo,atlas);
      if (t>.54) {
        if (state.solidify>0) drawSilver(state); else silver.clear();
        if (t<.84) flow.render(silver.g,state);
      }
      if (t>=.84) {
        const matrix=geo.mat4Mul(viewProj,state.modelMat);
        const project=p=>geo.projectPoint(p,matrix,cw,ch);
        root.__qaPoints={silver:project(rim[60]),gems:gems.map(project)};
        mirror(project);
      } else {
        delete root.__qaPoints;
        if (reflection) reflection.el.hidden=true;
      }
      releaseOpening();
      lettering(now);
      root.dataset.frame=String(++frames); root.dataset.memoryGlow=glow.toFixed(3);
      root.dataset.activeGem=String(gem); root.dataset.timelineT=t.toFixed(5);
      dirty=false;
    }
    function lettering(now) {
      const next=phaseAt(t), ready=next==='pendant', ended=t===1;
      if (next!==phase) {
        phase=root.dataset.phase=next; root.dataset.spliced=ready?'1':'0';
        field.setAttribute('aria-label',ready?'拖动转一转，长按银环，轻拨宝石':'我和你的胶片');
        wallLine.hidden=next!=='wall'; ribbonLine.hidden=next!=='ribbon'; homeLine.hidden=lastLine.hidden=!ready;
        place.hidden=true;
      }
      veil.style.opacity=String(1-smooth(.28,.41,t));
      poem.style.top=`${ready?captionY:Math.min(ch*.78,ch-123)}px`;
      wallLine.style.opacity=String(smooth(.012,.09,t)*(1-smooth(.25,.28,t)));
      ribbonLine.style.opacity=String(smooth(.28,.338,t)*(1-smooth(.49,.54,t)));
      const spark=gem<0?0:1-smooth(2050,2700,now-litAt);
      homeLine.hidden=!ready||spark>.01; place.hidden=!ready||spark<=.01;
      homeLine.style.opacity=String(smooth(.84,.922,t)); place.style.opacity=String(spark);
      lastLine.style.opacity=String(smooth(.903,.992,t)*(1-spark*.75));
      if (tools.hidden&&ended) tools.classList.toggle('ms-arrive',frames>0&&origin>0);
      tools.hidden=!ended; track.classList.toggle('ms-rest',ended);
      rail.value=String(Math.round(t*10000));
      track.style.setProperty('--ms-pos',String(t));
      play.setAttribute('aria-label',running?'停一会儿':'接着看');
    }
    function tick(now) {
      if (signal.aborted) return;
      raf=requestAnimationFrame(tick);
      const dt=last?clamp((now-last)*.001,0,.08):0; last=now;
      if (!print.hidden||document.hidden) return;
      if (running) {
        if (!origin) origin=now-1000*duration*t;
        t=clamp((now-origin)/(duration*1000)); sound.updateSequence(t);
        running=t<1; dirty=true;
      }
      if (t>=.84) {
        if (!quiet && t===1) { rest+=dt; dirty=true; }
        if (gem>=0) { if (now-litAt>2700) gem=-1; dirty=true; }
        if (!drag&&!quiet) {
          yaw+=vx*dt; pitch=clamp(pitch+vy*dt,-.53,.53);
          vx*=Math.exp(-4.7*dt); vy*=Math.exp(-6.8*dt);
        }
        const f=quiet?1:1-Math.exp(-8*dt);
        tiltX+=(tx-tiltX)*f; tiltY+=(ty-tiltY)*f;
        speed+=(-45*sway-6.1*speed)*dt; sway=clamp(sway+speed*dt,-.17,.17);
        const target=memories?1:0;
        if (glow!==target) {
          glow+=(target-glow)*(quiet?1:1-Math.exp(-dt*(target?4.2:6.2)));
          if (Math.abs(glow-target)<.003) glow=target;
          dirty=true;
        }
        if (!quiet&&(drag||t<1&&Math.abs(vx)+Math.abs(vy)+Math.abs(speed)>.001)) dirty=true;
      }
      if (dirty) draw(now);
    }

    function orient(e) {
      if (quiet||t<.84||e.beta==null||e.gamma==null) return;
      if (!ref) ref=[e.gamma,e.beta];
      const a=(screen.orientation?.angle||0)*Math.PI/180;
      const x=e.gamma-ref[0],y=e.beta-ref[1];
      tx=clamp((x*Math.cos(a)+y*Math.sin(a))*.004,-.105,.105);
      ty=clamp((y*Math.cos(a)-x*Math.sin(a))*.004,-.085,.085);
    }
    function permit() {
      const api=window.DeviceOrientationEvent;
      if (quiet||!api) return;
      if (typeof api.requestPermission==='function') {
        api.requestPermission().then(result=>{
          if (result==='granted'&&!signal.aborted) on(window,'deviceorientation',orient);
        }).catch(()=>{ /* 手指依然可以自由转动。 */ });
      } else on(window,'deviceorientation',orient);
    }
    function stopHold() { clearTimeout(holdTimer); memories=false; }
    function cancelDrag() { stopHold(); drag=null; hover=-1; }
    function reset() {
      cancelDrag(); ref=null; rest=glow=yaw=pitch=vx=vy=tx=ty=tiltX=tiltY=sway=speed=0; gem=-1;
    }
    function playFrom(value) {
      if (value===0) reset();
      sound.stopSequence(); sound.startSequence(value);
      origin=0; running=true; t=value; request();
    }
    function pause() { sound.stopSequence(); running=false; request(); }
    function seek() {
      if (running) pause();
      reset(); t=clamp(rail.valueAsNumber/10000); request();
      if (t===1) rail.blur();
    }
    function ringHit(x,y) {
      const mat=geo.mat4Mul(viewProj,lastState.modelMat), limit=Math.max(19,.087*diameter);
      return rim.some(p=>{
        const q=geo.projectPoint(p,mat,cw,ch); return Math.hypot(x-q.x,y-q.y)<limit;
      });
    }
    function gemHit(x,y,touch) {
      // 转到排镶管的背面时，藏在银框后的石头不再拦住旋转手势。
      if (lastState.modelMat[10]<.036) return -1;
      const points=root.__qaPoints?.gems;
      let nearest=-1,dist=touch?19:Math.max(11,.042*diameter);
      points?.forEach((p,i)=>{
        const d=Math.hypot(p.x-x,p.y-y);
        if (d<dist) { dist=d; nearest=i; }
      });
      return nearest;
    }
    function pluck(i) {
      if (i===hover) return;
      hover=i;
      if (i<0) return;
      gem=i; litAt=performance.now(); sound.playGemNote(i);
      place.textContent=ctx.data.mobiusGems[i]; request();
    }
    function down(e) {
      if (t<.84||drag||e.button!==0||!e.isPrimary) return;
      const {clientX:x,clientY:y,pointerId:id}=e;
      field.setPointerCapture(id); vx=vy=0; hover=-1;
      const i=gemHit(x,y,e.pointerType!=='mouse');
      drag={x,y,id,ox:x,oy:y,at:e.timeStamp,stones:i>=0,moved:false};
      if (i>=0) pluck(i);
      else if (ringHit(x,y)) holdTimer=setTimeout(()=>{
        memories=true; sound.playSilverShimmer(); request();
      },450);
    }
    function move(e) {
      if (t<.84||!e.isPrimary) return;
      const {clientX:x,clientY:y}=e, touch=e.pointerType!=='mouse';
      if (!drag) { if (!touch&&!e.buttons) pluck(gemHit(x,y,false)); return; }
      if (drag.id!==e.pointerId) return;
      const dx=x-drag.x, dy=y-drag.y, dt=Math.max(.009,(e.timeStamp-drag.at)/1000);
      if (!drag.stones&&!drag.moved&&gemHit(x,y,touch)>=0) { stopHold(); drag.stones=true; }
      if (drag.stones) {
        // 快划也沿投影扣逐颗走过，避免跳过两次指针事件之间的石头。
        const n=clamp(Math.ceil(Math.hypot(dx,dy)/3),1,80);
        for (let j=1;j<=n;j++) pluck(gemHit(drag.x+dx*j/n,drag.y+dy*j/n,touch));
      } else {
        if (!drag.moved&&Math.hypot(x-drag.ox,y-drag.oy)<6) return;
        drag.moved=true; stopHold();
        const k=3.6/diameter;
        yaw+=dx*k; pitch=clamp(pitch+dy*k*.62,-.53,.53);
        vx=.43*vx+.57*clamp(dx*k/dt,-8,8); vy=.48*vy+.52*clamp(dy*k*.62/dt,-3,3);
        if (!quiet) speed=clamp(speed+dx*.006,-1.1,1.1);
        request();
      }
      Object.assign(drag,{x,y,at:e.timeStamp});
    }
    function release(e) {
      if (drag?.id!==e.pointerId) return;
      if (e.timeStamp-drag.at>85||quiet||e.type!=='pointerup') vx=vy=0;
      cancelDrag();
    }

    // 在同一渲染器按当前姿态重新曝光，再同步合成。无须保留每一帧的绘图缓冲。
    function remember() {
      if (!lastState||t<.84) return;
      const sheet=document.createElement('canvas'), w=sheet.width=1080, h=sheet.height=1920;
      const g=sheet.getContext('2d'), light=g.createRadialGradient(498,680,0,540,752,1140);
      light.addColorStop(0,'#292c38'); light.addColorStop(.5,'#161820'); light.addColorStop(1,'#090a0e');
      g.fillStyle=light; g.fillRect(0,0,w,h);
      const shot={...lastState,width:w,height:h,dpr:3,viewProj:camera(w,h,.393,723)};
      // 双链收在银线内缘，外圈留一圈完整的暗色卡纸。
      g.save(); g.beginPath(); g.rect(48,48,w-96,h-96); g.clip();
      silver.el.width=w; silver.el.height=h;
      try {
        drawSilver(shot); g.drawImage(silver.el,0,0);
      } finally {
        silver.el.width=width; silver.el.height=height; drawSilver(lastState);
      }
      g.restore();
      const silverLine=g.createLinearGradient(0,0,w,h);
      silverLine.addColorStop(0,'#eaf0f7a8'); silverLine.addColorStop(.38,'#b1bed252');
      silverLine.addColorStop(.72,'#eef2fa87'); silverLine.addColorStop(1,'#b2b9c768');
      g.strokeStyle=silverLine; g.lineWidth=1; g.strokeRect(47.5,47.5,w-95,h-95);
      const family=getComputedStyle(stage).fontFamily;
      // 逐字实测，兼容不支持画布字距的手机；句末标点向右悬出少许，字面居中。
      function type(text,y,size,tracking,color) {
        g.font=`${size}px ${family}`; g.fillStyle=color; g.textBaseline='middle';
        const chars=Array.from(text), advances=chars.map(c=>g.measureText(c).width+tracking);
        const hang=/[，。]$/.test(text) ? size*.45 : 0;
        let x=(w-advances.reduce((a,b)=>a+b,0)+tracking+hang)/2;
        chars.forEach((c,i)=>{ g.fillText(c,x,y); x+=advances[i]; });
      }
      type('把一条胶片拧半圈首尾接上，',1298,36,5,'#d9dbe2');
      type('就没有正面反面，也没有散场。',1374,36,5,'#d9dbe2');
      type('早点睡。',1524,57,12,'#f1dfc5');
      const rule=g.createLinearGradient(388,0,692,0);
      rule.addColorStop(0,'#dbe1ef00'); rule.addColorStop(.5,'#dbe1efab'); rule.addColorStop(1,'#dbe1ef00');
      g.fillStyle=rule; g.fillRect(388,1630,304,1);
      type('致 涵 · 2026.12.27',1730,33,5,'#c3c6cf');
      card.src=sheet.toDataURL('image/png'); sheet.width=sheet.height=1;
      stage.inert=true; print.hidden=false; print.querySelector('button').focus({preventScroll:true});
    }
    function dismiss() {
      print.hidden=true; stage.inert=false; card.removeAttribute('src'); request(); save.focus({preventScroll:true});
    }
    function back() {
      ctx.nav.closeRitual(name);
      const house=ctx.ui.getOverlayRoot('ending_trilogy');
      if (house.hidden||house.dataset.stage!=='4') ctx.nav.openRitual('ending_trilogy',{stage:4});
      else house.querySelector('[data-exit="mobius_splice"]')?.focus({preventScroll:true});
    }
    on(root,'keydown',e=>{
      if (e.key==='Escape') { e.preventDefault(); if (print.hidden) back(); else dismiss(); return; }
      if (e.target!==field) return;
      if (t<.84) {
        if (e.key===' ') { e.preventDefault(); if (running) pause(); else playFrom(t); }
        return;
      }
      if (/^[0-9]$/.test(e.key)) { hover=-1; pluck((Number(e.key)+9)%10); }
      if (e.key==='ArrowLeft'||e.key==='ArrowRight') { yaw+=e.key==='ArrowLeft'?-.15:.15; request(); }
      if (e.key===' '&&!e.repeat) { e.preventDefault(); memories=true; sound.playSilverShimmer(); }
    });
    on(root,'keyup',e=>{ if (e.key===' ') stopHold(); });
    on(field,'blur',cancelDrag); on(field,'pointerdown',down); on(field,'pointermove',move);
    on(field,'pointerleave',()=>{ if (!drag) hover=-1; });
    for (const key of ['pointerup','pointercancel','lostpointercapture']) on(field,key,release);
    on(field,'contextmenu',e=>e.preventDefault());
    on(rail,'pointerdown',pause); on(rail,'input',seek);
    on(play,'click',()=>{ if (running) pause(); else playFrom(t); });
    on($('[data-rewind]'),'click',()=>{ playFrom(0); field.focus({preventScroll:true}); });
    on($('[data-return]'),'click',back);
    on($('[data-replay]'),'click',()=>ctx.nav.goToScene('S01A',{reveal:0,pauseAuto:true}));
    on(save,'click',remember); on(print,'click',e=>{ if (e.target===print||e.target.closest('button')) dismiss(); });
    on(document,'visibilitychange',()=>{
      if (document.hidden) { pausedByPage=running; if (running) pause(); cancelDrag(); }
      else if (pausedByPage) { pausedByPage=false; playFrom(t); }
    });
    on(window,'orientationchange',()=>{ ref=null; tx=ty=0; });
    if (typeof window.DeviceOrientationEvent?.requestPermission==='function') {
      field.addEventListener('pointerup',permit,{once:true,signal});
    } else permit();
    const observer=new ResizeObserver(resize); observer.observe(field);
    if (fixed!==null) prepare();
    else { resize(); lettering(performance.now()); }
    // 终态吊坠不依赖照片墙；银面完整绘制后，在后台准备长按倒影。
    if (fixed===1) tick(performance.now());
    loadPhotos();
    return ()=>{
      events.abort(); observer.disconnect(); cancelAnimationFrame(raf); cancelDrag(); sound.destroy();
      releaseOpening(); drop(); photos=[]; card.removeAttribute('src'); print.hidden=true; stage.inert=false;
      delete root.__qaPoints;
      for (const k of ['frame','phase','spliced','memoryGlow','activeGem','backend','wallBackend','timelineT']) delete root.dataset[k];
    };
  }
  function open(opts={}) { current?.(); root.hidden=false; current=start(opts); }
  function close() { current?.(); current=null; root.hidden=true; }
  window.CINEMA.registerRitual(name,{init,open,close,isOpen:()=>!!root&&!root.hidden});
})();
