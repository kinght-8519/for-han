(() => {
  'use strict';
  const C=window.CINEMA, curtain=document.getElementById('ticketCurtain'), card=document.getElementById('ticketCard');
  let torn=false, drag;
  function enter() {
    if (torn || curtain.hidden) return;
    torn=true; drag=null;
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
  card.addEventListener('pointerdown',e=>{
    if (torn || drag || e.button!==0 || !e.isPrimary) return;
    const box=card.getBoundingClientRect(), perf=document.getElementById('ticketPerf').getBoundingClientRect();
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
    if (drag?.id!==e.pointerId) return;
    if (e.type==='pointerup' && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<12) { enter(); return; }
    drag=null; card.classList.remove('tearing'); card.style.setProperty('--cut',0);
  }
  for (const event of ['pointerup','pointercancel','lostpointercapture']) card.addEventListener(event,release);
  card.addEventListener('click',e=>{ if (!e.detail) enter(); });
  C.ticket={open() { curtain.hidden=false; card.focus({preventScroll:true}); },enter};
})();
