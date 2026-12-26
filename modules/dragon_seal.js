(() => {
  'use strict';
  const C=window.CINEMA, layer=document.getElementById('dragonSeal');
  const skip=document.getElementById('skipDragon'), permit=layer.querySelector('.permit'), counter=document.getElementById('countdown');
  const stamp=permit.querySelector('#stamp'), timers=[];
  let weave, pulse;

  // 把缺墨的针孔固定在字和双边框上，胶片移动时颗粒跟着印面走。
  function ink() {
    if (!stamp || stamp.style.maskImage || stamp.style.webkitMaskImage) return;
    const tile=document.createElement('canvas');
    tile.width=320; tile.height=160;
    const g=tile.getContext('2d');
    if (!g) return;
    let seed=1227;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    g.fillRect(0,0,tile.width,tile.height);
    g.globalCompositeOperation='destination-out';
    for (let i=0;i<3600;i++) {
      g.globalAlpha=.12+.72*random();
      const r=.28+random()**4*1.26;
      g.beginPath(); g.ellipse(random()*320,random()*160,r*1.32,r,.3,0,Math.PI*2); g.fill();
    }
    const mask=`url("${tile.toDataURL()}") center / 100% 100% no-repeat`;
    stamp.style.webkitMask=mask; stamp.style.mask=mask;
    // 样式中的第 70% 帧是章面触纸的一刻，和 210 毫秒的落章声对齐。
    stamp.style.animationDuration='300ms';
  }
  function clear() {
    timers.splice(0).forEach(clearTimeout);
    weave?.cancel(); pulse?.cancel();
  }
  function finish() {
    clear();
    layer.hidden=true; C.ui.syncLayers();
  }
  function open(force=false) {
    if (!force && C.state.isRevisit) { finish(); return; }
    clear(); ink();
    layer.hidden=false; layer.classList.remove('away'); counter.hidden=true; permit.hidden=false;
    C.ui.syncLayers(); skip.focus({preventScroll:true});
    const cue=(ms,fn)=>timers.push(setTimeout(fn,ms));
    const lead=1250, beat=500;
    if (!C.reducedMotion) {
      const offsets=[[0,0],[.18,.72],[-.12,-.22],[.05,.12],[.24,-.18],[-.12,.16],[.05,.26],[-.14,-.09],[0,0]];
      weave=permit.animate?.(offsets.map(([x,y])=>({transform:`translate(${x}px,${y}px)`,easing:'ease-in-out'})),{delay:210,duration:lead-210});
    }
    cue(210,()=>C.audio.playFoley('dragon_stamp'));
    ['3','2','1'].forEach((n,i)=>cue(lead+i*beat,()=>{
      permit.hidden=true; counter.hidden=false; counter.textContent=n;
      C.audio.playFoley('countdown_beep');
      if (!C.reducedMotion) pulse=counter.animate?.([{opacity:.48,transform:'scale(1.04)'},{opacity:1,transform:'scale(1)'}],{duration:240,easing:'cubic-bezier(.2,.72,.25,1)'});
    }));
    if (!C.reducedMotion) cue(lead+3*beat,()=>layer.classList.add('away'));
    cue(lead+3*beat+450,finish);
  }
  skip.onclick=finish;
  document.addEventListener('keydown',e=>{ if (!layer.hidden && e.key==='Escape') finish(); });
  C.dragon={open,skip:finish};
})();
