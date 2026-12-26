(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const data = window.__CINEMA_DATA__, { scenes } = data;
  const events = new Map(), plugins = new Map(), rituals = new Map(), roots = new Map();
  const stack = [], returnFocus = new Map();
  const unit = p => Math.max(0, Math.min(1, Number(p) || 0));
  const prefersQuiet = matchMedia('(prefers-reduced-motion: reduce)');
  function visit() {
    const n = Number(params.get('visit'));
    if (Number.isSafeInteger(n) && n > 0) return n;
    try {
      const key = 'cinema.v3.visits';
      const count = Math.max(0, parseInt(localStorage.getItem(key), 10) || 0) + 1;
      localStorage.setItem(key, String(count)); return count;
    } catch { return 1; }
  }
  const state = {
    visitCount: visit(), get isRevisit() { return this.visitCount >= 2; },
    activeIndex: 0, activeSceneId: data.defaultSceneId, progress: 0, isAutoPlaying: false,
    get reducedMotion() { return prefersQuiet.matches; },
    isRoll14Developed: () => ['1','2027-12-27'].includes(params.get('develop')) || Date.now() >= Date.parse('2027-12-27T00:00:00+08:00'),
    get: key => state[key], set(key, val) { state[key] = val; return val; },
    on(event, fn) {
      if (!events.has(event)) events.set(event, new Set());
      events.get(event).add(fn); return () => state.off(event, fn);
    },
    off: (event, fn) => events.get(event)?.delete(fn),
    emit(event, payload) {
      for (const fn of [...(events.get(event) || [])]) {
        try { fn(payload); } catch (err) { console.warn('放映通知未送达', event, err); }
      }
    }
  };
  const C = window.__CINEMA_V3__ = window.CINEMA = {
    state, data, scene: scenes[0], media: null, instance: null, boot,
    registerScene(id, plugin) { if (scenes.some(s => s.id === id)) plugins.set(id, plugin); },
    registerRitual(name, module) { rituals.set(name, module); },
    get reducedMotion() { return state.reducedMotion; }
  };
  let started=false, epoch=0, idleTimer, pending, elapsed=0, lastFrame=0;
  const curtain = () => !$('ticketCurtain').hidden || !$('dragonSeal').hidden;
  const occluded = () => curtain() || stack.length > 0 || !$('filmLayer').hidden;
  function idle() {
    clearTimeout(idleTimer); C.audio.setProjectorBreath(false);
    const resting=()=>!occluded() && !document.hidden && !state.isAutoPlaying && !C.autoCinema.paused && C.audio.getMode()==='main';
    if (!resting()) return;
    idleTimer=setTimeout(() => {
      if (resting() && !(state.activeSceneId==='S02' && C.instance?.getState?.().phase==='charging')) C.audio.setProjectorBreath(true);
    }, 1500);
  }
  function reportUserActivity() {
    if (state.isAutoPlaying || C.autoCinema.paused) C.nav.stopAutoCinema();
    idle();
  }
  function typeset(caption, text) {
    // 优先在句号停顿；只有一句时取最靠近行中的逗号，两个行盒不插入字符。
    const period=text.indexOf('。')+1;
    const commas=Array.from(text.matchAll(/，/g),m=>m.index+1);
    const split=period && period<text.length ? period : commas.sort((a,b)=>Math.abs(2*a-text.length)-Math.abs(2*b-text.length))[0];
    if (!split) { caption.textContent=text; return; }
    for (const line of [text.slice(0,split),text.slice(split)]) {
      const span=document.createElement('span'); span.textContent=line; caption.append(span);
    }
  }
  function reportProgress(value, extra={}) {
    const progress=state.progress=unit(value);
    const caption=$('sceneCaption'), visible=progress>.25;
    if (!visible && !progress && caption.textContent) caption.textContent='';
    if (visible && !caption.textContent) typeset(caption,C.scene.caption);
    if (caption.classList.contains('shown')!==visible) {
      caption.classList.toggle('shown',visible);
      caption.setAttribute('aria-hidden',String(!visible));
    }
    if ($('btnShowRaw').getAttribute('aria-pressed')!==String(progress<.5)) {
      $('btnShowRaw').setAttribute('aria-pressed',String(progress<.5));
      $('btnShowMemory').setAttribute('aria-pressed',String(progress>=.5));
    }
    if (state.activeSceneId==='S02') {
      const done=progress>=.98;
      $('cinemaHoldBtn').style.setProperty('--charge',unit(extra.charge));
      $('cinemaHoldBtn').hidden=done; $('cinemaResetBtn').hidden=!done;
    }
    state.emit('scene:progress',{...extra,id:state.activeSceneId,sceneId:state.activeSceneId,progress});
  }
  function getOverlayRoot(name) {
    if (!roots.has(name)) {
      const el=document.createElement('section');
      el.className='ritual-layer'; el.dataset.ritual=name; el.hidden=true;
      el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true'); el.tabIndex=-1;
      $('ritual-roots').append(el); roots.set(name,el);
    }
    return roots.get(name);
  }
  async function loadJsonAsset(url,globalKey) {
    if (location.protocol!=='file:') {
      try { const r=await fetch(url); if (r.ok) return await r.json(); } catch { /* 离线读内嵌副本 */ }
    }
    return window[globalKey] ?? null;
  }
  function syncLayers() {
    $('galleryMain').inert=occluded();
    for (const name of stack) getOverlayRoot(name).inert=name!==stack.at(-1) || !$('filmLayer').hidden;
    idle();
  }
  C.ui={getOverlayRoot,getCrankCanvas:()=>$('brassCrankCanvas'),loadJsonAsset,reportProgress,reportUserActivity,syncLayers};

  function closeRitual(name=stack.at(-1)) {
    const i=stack.indexOf(name);
    if (i<0) return;
    const wasTop=i===stack.length-1;
    stack.splice(i,1);
    const root=getOverlayRoot(name), trigger=returnFocus.get(name);
    returnFocus.delete(name);
    try { rituals.get(name)?.close?.(); } finally {
      root.hidden=true; root.inert=false; syncLayers();
      // 先解开下层的交互锁，再把焦点交还入口。保留散场原节点与放映结束时的静音状态。
      if (wasTop && $('filmLayer').hidden) {
        const parent=stack.length ? getOverlayRoot(stack.at(-1)) : $('galleryMain');
        if (trigger && parent.contains(trigger)) trigger.focus({preventScroll:true});
        if (stack.length && !parent.contains(document.activeElement)) parent.focus({preventScroll:true});
      }
      state.emit('ritual:close',{name});
    }
  }
  function closeAllRituals() { [...stack].reverse().forEach(closeRitual); }
  function openRitual(name,opts={}) {
    const module=rituals.get(name);
    if (!module) return false;
    C.nav.stopAutoCinema();
    if (C.scene.id==='S02') C.instance?.triggerAction?.('cancelCharge');
    if (!$('filmLayer').hidden) closeFilm();
    // 从吊坠直接请求回到第四幕时，只退上层，避免再次亮灯、重播音效。
    if (name==='ending_trilogy' && Number(opts.stage)===4 && stack.includes(name) && getOverlayRoot(name).dataset.stage==='4') {
      while (stack.at(-1)!==name && stack.length) closeRitual();
      return true;
    }
    for (const prev of [...stack].reverse()) {
      if (prev!=='ending_trilogy' || name===prev) closeRitual(prev);
    }
    const root=getOverlayRoot(name);
    returnFocus.set(name,document.activeElement);
    stack.push(name);
    root.style.zIndex=String(100+stack.length); root.hidden=false;
    const args={activeSceneId:state.activeSceneId,...opts};
    syncLayers();
    try {
      module.open(args);
      if (!root.contains(document.activeElement)) root.focus({preventScroll:true});
      state.emit('ritual:open',{name,opts:args}); return true;
    } catch (err) { closeRitual(name); console.warn('这一页暂时无法打开',name,err); return false; }
  }
  function closeFilm() {
    const video=$('film'); $('filmLayer').hidden=true;
    video.pause(); video.removeAttribute('src'); video.load();
    C.audio.setMode('main'); syncLayers();
  }
  function openMicrofilm() {
    C.nav.stopAutoCinema();
    if (stack.at(-1) && stack.at(-1)!=='ending_trilogy') closeRitual();
    C.audio.setMode('silent'); $('filmLayer').hidden=false; syncLayers();
    const video=$('film'), url='./assets/video/for_han_film_720p_web.mp4';
    $('closeFilm').focus();
    const absent=Array.isArray(window.__AVAILABLE_MEDIA__) && !window.__AVAILABLE_MEDIA__.includes(url);
    video.hidden=absent; $('filmMessage').hidden=!absent;
    if (absent) return;
    video.muted=!C.audio.isEnabled(); video.src=url;
    video.play().catch(()=>{ /* 浏览器要求再点一次时保留原生控制条 */ });
  }
  function prefetch(index) {
    const s=scenes[index]; if (!s) return;
    if (pending?.scene!==s) pending={scene:s,media:C.shaders.loadSceneMedia(s)};
    return pending.media;
  }
  function fallback(container,ctx) {
    const {rawImg,artImg}=ctx.media;
    const layers=[rawImg,artImg].filter(Boolean);
    for (const img of layers) { img.className='still'; img.alt=''; container.append(img); }
    if (!layers.length) {
      const card=document.createElement('canvas'); card.className='still'; container.append(card);
      C.shaders.drawPlaceholder(card.getContext('2d'),300,150,ctx.scene);
    }
    let p=0, active=false, origin=0, start=0;
    function setProgress(v) {
      p=unit(v); if (artImg && rawImg) artImg.style.opacity=String(p);
      reportProgress(p,{energy:0,renderBackend:'canvas2d'});
    }
    const events=new AbortController();
    const bind=(name,fn)=>container.addEventListener(name,fn,{signal:events.signal});
    bind('pointerdown',e=>{ active=true; origin=e.clientX; start=p; container.setPointerCapture(e.pointerId); });
    bind('pointermove',e=>{ if (active) { reportUserActivity(); setProgress(start+(e.clientX-origin)/container.clientWidth); } });
    bind('pointerup',e=>{ if (active && Math.abs(origin-e.clientX)<5) setProgress(start<.5?1:0); active=false; });
    bind('pointercancel',()=>{active=false;});
    setProgress(0);
    return {setProgress,triggerAction:name=>setProgress(['reset','resetCinema','rapids','cancelCharge'].includes(name)?0:1),getState:()=>({progress:p,energy:0,renderBackend:'canvas2d'}),destroy:()=>events.abort()};
  }
  function setChrome(scene,i) {
    $('sceneMeta').textContent=scene.indexLabel;
    $('stageZone').parentElement.classList.toggle('wide',scene.aspect>1);
    $('sceneHint').textContent=scene.hint;
    $('sceneCaption').textContent=''; $('pagerCurrent').textContent=scene.code;
    [...$('pagerDots').children].forEach((el,k)=>el.classList.toggle('current',i===k));
    $('prevSceneBtn').disabled=i===0;
    $('nextSceneBtn').setAttribute('aria-label',i===scenes.length-1?data.ui.entryLabel:data.ui.nextScene);
    $('wind').hidden=i!==0; $('pair').hidden=i===0 || scene.id==='S02';
    $('cinemaHoldBtn').hidden=scene.id!=='S02'; $('cinemaResetBtn').hidden=true;
    reportProgress(0);
  }
  async function goToScene(idOrIndex,opts={}) {
    const index=typeof idOrIndex==='number'?idOrIndex:scenes.findIndex(s=>s.id===idOrIndex);
    const scene=scenes[index]; if (!scene) return false;
    if (opts.pauseAuto!==false) C.nav.stopAutoCinema();
    if (stack.length) closeAllRituals();
    const token=++epoch, mount=$('engineMount');
    // 从当前幕重新放映时同步复用已解码的底片，避免首帧先清空再等待图片。
    const reuse=C.scene===scene && C.media?.rawOk && C.media.artOk ? C.media : null;
    C.instance?.destroy?.(); C.instance=null; C.media=null; mount.replaceChildren();
    state.activeIndex=index; state.activeSceneId=scene.id; C.scene=scene;
    setChrome(scene,index); C.viewport.resize(); idle();
    const media=reuse || await prefetch(index);
    if (token!==epoch) return false;
    if (pending?.scene===scene) pending=null;
    C.media=media;
    const ctx=Object.assign(Object.create(C),{scene,media});
    const plugin=plugins.get(scene.id);
    try {
      if (plugin && (media.rawOk || media.artOk)) C.instance=plugin.mount(mount,ctx) || plugin;
      else C.instance=fallback(mount,ctx);
      if (scene.id==='S01A') C.instance.mountCrankCanvas?.(C.ui.getCrankCanvas());
      C.viewport.resize();
      if (opts.reveal!=null) C.instance.setProgress?.(unit(opts.reveal));
      C.instance.render?.();
    } catch (err) {
      console.warn('改用原片放映',scene.id,err);
      C.instance?.destroy?.(); mount.replaceChildren(); C.instance=fallback(mount,ctx);
      C.instance.setProgress(unit(opts.reveal));
    }
    if (!reuse && !state.reducedMotion) mount.animate?.([{opacity:.08},{opacity:1}],{duration:440,easing:'cubic-bezier(.22,.68,.25,1)'});
    state.emit('scene:change',{id:scene.id,sceneId:scene.id,index,scene});
    return true;
  }
  C.nav={goToScene,openRitual,closeRitual,closeAllRituals,openMicrofilm,closeMicrofilm:closeFilm,
    nextScene:()=>state.activeIndex===scenes.length-1?openRitual('ending_trilogy'):goToScene(state.activeIndex+1),
    prevScene:()=>goToScene(state.activeIndex-1),
    startAutoCinema:()=>C.autoCinema.start(), stopAutoCinema:()=>C.autoCinema.stop(), prefetch};

  function wire() {
    for (const s of scenes) $('pagerDots').append(document.createElement('i'));
    const unlock=()=>C.audio.unlock();
    document.addEventListener('pointerdown',unlock,true);
    document.addEventListener('keydown',unlock,true);
    $('galleryMain').addEventListener('pointerdown',e=>{
      if (!e.target.closest('.top-bar')) reportUserActivity();
      else idle();
    },true);
    $('galleryMain').addEventListener('pointerup',idle,true);
    $('autoPlayBtn').onclick=()=>state.isAutoPlaying?C.autoCinema.pause():C.nav.startAutoCinema();
    $('companionOpenBtn').onclick=()=>openRitual('companion_voices');
    $('audioToggleBtn').onclick=()=>C.audio.setEnabled(!C.audio.isEnabled());
    state.on('audio:change',({mode})=>{
      document.body.classList.toggle('vacuum',mode==='vacuum');
      idle();
      const on=C.audio.isEnabled(); $('audioToggleBtn').textContent=on?'声音开':'声音关';
      $('audioToggleBtn').setAttribute('aria-pressed',String(on));
    });
    state.on('auto:change',({paused})=>{
      document.body.classList.toggle('paused',paused);
      $('autoPlayBtn').textContent=state.isAutoPlaying?data.ui.autoCinemaPause:paused?data.ui.autoCinemaResume:data.ui.autoCinemaStart;
      $('autoPlayBtn').setAttribute('aria-pressed',String(state.isAutoPlaying)); idle();
    });
    $('prevSceneBtn').onclick=C.nav.prevScene; $('nextSceneBtn').onclick=C.nav.nextScene;
    const action=name=>C.instance?.triggerAction?.(name);
    $('btnShowRaw').onclick=()=>action(C.scene.id==='S04'?'rapids':'reset');
    $('btnShowMemory').onclick=()=>action(C.scene.id==='S04'?'starfall':'reveal');
    $('wind').onclick=e=>{ if (e.detail===0) C.instance?.setProgress?.(unit(state.progress+.125)); };
    $('cinemaResetBtn').onclick=()=>action('resetCinema');
    const hold=$('cinemaHoldBtn');
    hold.onpointerdown=e=>{ hold.setPointerCapture(e.pointerId); action('startCharge'); };
    hold.onpointercancel=()=>action('cancelCharge');
    hold.onpointerup=()=>{ if (C.instance?.getState?.().phase==='charging') action('cancelCharge'); };
    hold.onclick=e=>{ if (e.detail===0) action('triggerBurn'); };
    $('closeFilm').onclick=closeFilm;
    $('film').onerror=()=>{ if (!$('filmLayer').hidden) { $('film').hidden=true; $('filmMessage').hidden=false; } };
    document.addEventListener('visibilitychange',()=>{lastFrame=0; idle();});
    document.addEventListener('keydown',e=>{
      if (e.defaultPrevented || curtain()) return;
      if (e.key==='Escape') {
        if (!$('filmLayer').hidden) closeFilm();
        else if (stack.length && getOverlayRoot(stack.at(-1)).dataset.locked!=='true') closeRitual();
        else if (state.isAutoPlaying || C.autoCinema.paused) C.nav.stopAutoCinema();
        return;
      }
      if (occluded()) return;
      if (e.key==='ArrowRight') C.nav.nextScene();
      if (e.key==='ArrowLeft') C.nav.prevScene();
    });
  }
  function frame(now) {
    const dt=lastFrame?Math.min(.06,(now-lastFrame)/1000):0; lastFrame=now;
    if (!occluded() && !C.autoCinema.paused) {
      elapsed+=dt;
      if (state.isAutoPlaying) C.autoCinema.tick(now);
      C.instance?.update?.(dt,elapsed); C.instance?.render?.();
    }
    requestAnimationFrame(frame);
  }
  function boot() {
    if (started) return; started=true;
    wire(); C.viewport.init();
    for (const [name,m] of rituals) {
      try { m.init?.(C); } catch (err) { console.warn('这一页未就绪',name,err); }
    }
    const forcedTicket=params.get('preload')==='1' || params.get('ticket')==='1';
    const dragon=params.get('dragon')==='1';
    const spliced=params.get('spliced')==='1';
    const auto=params.get('autoplay')==='1', ritual=params.get('ritual') || (spliced?'mobius_splice':null);
    const requested=scenes.find(s=>s.id===params.get('scene'));
    const direct=!forcedTicket && (dragon || auto || requested || ritual);
    $('ticketCurtain').hidden=!!direct;
    if (!direct) C.ticket.open();
    else if (dragon) C.dragon.open(true);
    if (auto && direct && !dragon) C.nav.startAutoCinema();
    else {
      const target=direct && !dragon && requested;
      goToScene(target?.id || data.defaultSceneId,target && params.has('reveal')?{reveal:params.get('reveal')}:{});
      if (direct && !dragon && ritual) {
        const stage=Number(params.get('stage'));
        const opts=[1,2,3,4].includes(stage)?{stage}:{};
        // 定格只作用于首次直达；重映和片尾再次进入时，恢复完整放映。
        if (ritual==='mobius_splice') {
          const phase=params.get('phase');
          if (['wall','ribbon','flow','pendant'].includes(phase)) opts.phase=phase;
          opts.spliced=spliced;
        }
        openRitual(ritual,opts);
      }
    }
    syncLayers(); requestAnimationFrame(frame);
  }
  document.addEventListener('DOMContentLoaded',boot,{once:true});
})();
