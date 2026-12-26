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
  // 一次入场只保存一次放映厅状态；切片、重试、换解码器都共用同一块银幕。
  let screening=null;
  const hasFilm=url=>!Array.isArray(window.__AVAILABLE_MEDIA__) || window.__AVAILABLE_MEDIA__.includes(url);
  function filmStatus(phase) {
    const layer=$('filmLayer'), video=$('film'), buffer=$('filmBuffer');
    const busy=phase==='loading' || phase==='waiting';
    layer.dataset.state=phase;
    video.hidden=phase==='error';
    $('filmMessage').hidden=phase!=='error';
    $('filmNext').hidden=phase!=='ended' || layer.dataset.film!=='main';
    buffer.hidden=!busy;
    if (!busy) return;
    // 只显示播放头所在区间还能看多久，拖动后的断段不计入缓冲。
    const ranges=video.buffered, t=video.currentTime;
    let ahead=0;
    for (let i=0;i<ranges.length;i++) {
      if (ranges.start(i)<=t && t<ranges.end(i)) { ahead=Math.floor(ranges.end(i)-t); break; }
    }
    const text=(phase==='loading'?'正在调焦入画…':'正在缓冲…')+(ahead?` · 已缓冲 ${ahead} 秒`:'');
    if (buffer.textContent!==text) buffer.textContent=text;
  }
  function releaseFilm() {
    const video=$('film');
    screening?.source?.abort();
    video.pause(); video.preload='none';
    if (video.hasAttribute('src')) { video.removeAttribute('src'); video.load(); }
  }
  function closeFilm() {
    if (!screening) return;
    const {mode,trigger}=screening, layer=$('filmLayer');
    releaseFilm(); screening=null;
    layer.hidden=true; filmStatus('closed');
    delete layer.dataset.film; delete layer.dataset.codec;
    // 触屏首次按下尚未授予有声播放权限，在收起按钮的点击手势中再次唤醒时钟。
    if (navigator.userActivation?.isActive) C.audio.unlock();
    C.audio.setMode(mode); syncLayers();
    const parent=stack.length ? getOverlayRoot(stack.at(-1)) : $('galleryMain');
    const fallback=stack.length ? parent : $('filmOpenBtn');
    (parent.contains(trigger)?trigger:fallback).focus({preventScroll:true});
  }
  function loadFilm(which,codec,resume=0) {
    const layer=$('filmLayer'), video=$('film'), film=data.films[which];
    releaseFilm();
    layer.dataset.codec=codec;
    if (!hasFilm(film[codec])) { filmStatus('error'); return; }
    screening.source=new AbortController();
    const {signal}=screening.source;
    const on=(name,fn)=>video.addEventListener(name,fn,{signal});
    const fail=()=>{
      if (signal.aborted) return;
      // 个别设备声明支持高效编码，真正解码时才失败。只回退一次，沿用播放位置和静音选择。
      if (codec==='hevc') { loadFilm(which,'h264',video.currentTime || resume); return; }
      releaseFilm(); filmStatus('error');
    };
    on('error',fail);
    on('loadstart',()=>filmStatus('loading'));
    on('progress',()=>{
      const phase=layer.dataset.state;
      if (phase==='waiting' || phase==='loading') filmStatus(phase);
    });
    if (resume>0) on('loadedmetadata',()=>{ video.currentTime=Math.min(resume,video.duration); });
    on('waiting',()=>filmStatus('waiting'));
    on('canplay',()=>filmStatus('ready'));
    on('playing',()=>filmStatus('playing'));
    on('pause',()=>{ if (!video.ended && !video.error) filmStatus('paused'); });
    on('seeking',()=>{ if (layer.dataset.state==='ended') filmStatus('ready'); });
    on('ended',()=>filmStatus('ended'));
    async function play() {
      try { await video.play(); }
      catch (err) {
        if (signal.aborted || err.name==='AbortError') return;
        if (err.name!=='NotAllowedError') { fail(); return; }
        // 直达链接没有点击手势，先静音重试；仍受限时保留可点击的原生控制条。
        if (!video.muted) { video.muted=true; return play(); }
        video.preload='metadata'; filmStatus('paused');
      }
    }
    filmStatus('loading');
    video.src=data.mediaURL(film[codec]);
    play();
  }
  function openMicrofilm(which='main') {
    if (which!=='main' && which!=='pendant') return;
    const layer=$('filmLayer'), video=$('film'), film=data.films[which];
    if (!screening) {
      C.nav.stopAutoCinema();
      if (stack.length && !['ending_trilogy','darkroom_135'].includes(stack.at(-1))) closeRitual();
      if (C.scene.id==='S02' && C.instance?.getState?.().phase==='charging') C.instance.triggerAction('cancelCharge');
      screening={mode:C.audio.getMode(),trigger:document.activeElement};
      C.audio.setMode('silent');
      video.muted=!C.audio.isEnabled();
      layer.hidden=false; syncLayers(); $('closeFilm').focus({preventScroll:true});
    } else if (layer.dataset.film===which && layer.dataset.state!=='error' && !video.ended) {
      if (video.paused) video.play().catch(()=>{});
      return;
    }
    layer.dataset.film=which;
    video.setAttribute('aria-label',film.title);
    $('filmMainBtn').setAttribute('aria-pressed',String(which==='main'));
    $('filmPendantBtn').setAttribute('aria-pressed',String(which==='pendant'));
    if (document.activeElement===$('filmNext')) $('filmPendantBtn').focus({preventScroll:true});
    const hevc=hasFilm(film.hevc) && (video.canPlayType('video/mp4; codecs="hvc1.1.6.L123.90"') ||
      video.canPlayType('video/mp4; codecs="hvc1.1.6.L120.90"'));
    loadFilm(which,hevc?'hevc':'h264');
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
      if (screening) $('film').muted=!on;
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
    // 兼容浏览器缓存的旧票幕脚本：场外预热若写入片源，在浏览器发起请求前撤销。
    new MutationObserver(()=>{
      if (!screening && $('film').hasAttribute('src')) releaseFilm();
    }).observe($('film'),{attributes:true,attributeFilter:['src']});
    $('filmOpenBtn').onclick=$('filmMainBtn').onclick=()=>openMicrofilm();
    $('filmNext').onclick=$('filmPendantBtn').onclick=()=>openMicrofilm('pendant');
    $('closeFilm').onclick=closeFilm;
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
    const cinema=params.get('cinema'), film=cinema==='1'?'main':cinema==='pendant'?'pendant':null;
    const direct=!forcedTicket && (film || dragon || auto || requested || ritual);
    $('ticketCurtain').hidden=!!direct;
    if (!direct) C.ticket.open();
    else if (!film && dragon) C.dragon.open(true);
    if (direct && film) {
      openMicrofilm(film);
      goToScene(requested?.id || data.defaultSceneId);
    } else if (auto && direct && !dragon) C.nav.startAutoCinema();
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
