(() => {
  'use strict';
  const C=window.CINEMA, layer=document.getElementById('dragonSeal');
  const skip=document.getElementById('skipDragon'), permit=layer.querySelector('.permit'), counter=document.getElementById('countdown');
  const timers=[];
  function finish() {
    timers.splice(0).forEach(clearTimeout);
    layer.hidden=true; C.ui.syncLayers();
  }
  function open(force=false) {
    if (!force && C.state.isRevisit) { finish(); return; }
    timers.splice(0).forEach(clearTimeout);
    layer.hidden=false; layer.classList.remove('away'); counter.hidden=true; permit.hidden=false;
    C.ui.syncLayers(); skip.focus({preventScroll:true});
    const cue=(ms,fn)=>timers.push(setTimeout(fn,ms));
    cue(210,()=>C.audio.playFoley('dragon_stamp'));
    const lead=1760, beat=625;
    ['3','2','1'].forEach((n,i)=>cue(lead+i*beat,()=>{
      permit.hidden=true; counter.hidden=false; counter.textContent=n;
      C.audio.playFoley('countdown_beep');
      if (!C.reducedMotion) counter.animate?.([{opacity:.48,transform:'scale(1.04)'},{opacity:1,transform:'scale(1)'}],{duration:240,easing:'cubic-bezier(.2,.72,.25,1)'});
    }));
    cue(lead+3*beat,()=>layer.classList.add('away'));
    cue(lead+3*beat+(C.reducedMotion?0:450),finish);
  }
  skip.onclick=finish;
  document.addEventListener('keydown',e=>{ if (!layer.hidden && e.key==='Escape') finish(); });
  C.dragon={open,skip:finish};
})();
