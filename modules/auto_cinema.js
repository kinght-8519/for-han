(() => {
  'use strict';
  const C=window.CINEMA, {state,nav,audio}=C;
  // 切点用母带秒数，静音或未解锁时以单调时钟代走。
  const cuts=Object.freeze([0,11,19,31,39,49,57,67,76,99,114,129,149,175]);
  const cinema=C.data.scenes.findIndex(s=>s.id==='S02'), end=cuts.at(-1);
  const chargeAt=83.5, dark=85, fire=87.2;
  let clock=0, stamp=0, paused=false, warmed=-1, phase='', fading=false;
  function announce(running) {
    state.isAutoPlaying=running;
    state.emit('auto:change',{isAutoPlaying:running,paused});
  }
  function start() {
    if (state.isAutoPlaying) return;
    nav.closeAllRituals();
    stamp=performance.now();
    if (paused) {
      paused=false; announce(true);
      audio.seekMain(clock); audio.pauseMain(false);
      return;
    }
    clock=0; warmed=-1; phase=''; fading=false;
    audio.setMode('main'); audio.seekMain(0);
    announce(true);
    nav.goToScene(0,{pauseAuto:false});
  }
  function pause() {
    if (!state.isAutoPlaying) return;
    paused=true; announce(false); audio.pauseMain(true);
    if (fading) { fading=false; audio.fadeToVacuum(null); }
  }
  function stop() {
    if (!state.isAutoPlaying && !paused) return;
    if (phase==='charge' || phase==='dark') C.instance?.triggerAction?.('cancelCharge');
    if (fading) audio.fadeToVacuum(null);
    if (audio.getMode()==='vacuum') audio.setMode('main');
    phase=''; fading=false; paused=false; announce(false); audio.pauseMain(false);
  }
  function cinemaFrame(scene) {
    const next=clock<chargeAt?'explore':clock<dark?'charge':clock<fire?'dark':'fire';
    // 先收声，85 秒切断尾音；复光后保留 87.28 秒起的高音区。
    const fade=clock>=dark-.25 && clock<dark;
    if (fade!==fading) {
      fading=fade;
      if (fade || next!=='dark') audio.fadeToVacuum(fade ? dark-clock : null);
    }
    if (next==='dark') audio.setMode('vacuum');
    else if (audio.getMode()==='vacuum') audio.setMode('main');
    if (!scene) return;
    if (phase!==next) {
      // 跳转或倒带后从当前区间重新建立状态，不补播错过的动作。
      if (phase==='fire' || (phase==='dark' && next!=='fire') || next==='explore') scene.triggerAction?.('resetCinema');
      if (next==='charge') scene.triggerAction?.('startCharge');
      if (next==='dark') scene.triggerAction?.('startVacuum');
      if (next==='fire') scene.triggerAction?.('triggerBurn');
      phase=next;
    }
    if (next==='explore') {
      const p=(clock-cuts[cinema])/(chargeAt-cuts[cinema]);
      scene.setPointer?.(.24+.52*p,.45+.09*Math.sin(p*Math.PI*2),false);
    }
  }
  function tick(now) {
    if (!state.isAutoPlaying) return;
    const dt=Math.max(0,(now-stamp)/1000); stamp=now;
    const music=audio.getMainTime();
    if (audio.hasMainClock()) clock=music;
    else clock+=dt;
    if (clock>=end) {
      clock=end; C.instance?.setProgress?.(1); stop();
      nav.openRitual('ending_trilogy',{fromAutoCinema:true}); return;
    }
    const i=cuts.findIndex(cut=>cut>clock)-1;
    if (i!==state.activeIndex) {
      if (fading) audio.fadeToVacuum(null);
      if (audio.getMode()==='vacuum') audio.setMode('main');
      phase=''; fading=false;
      nav.goToScene(i,{pauseAuto:false});
    }
    if (cuts[i+1]-clock<3.5 && warmed!==i) { warmed=i; nav.prefetch(i+1); }
    if (i===cinema) cinemaFrame(C.instance);
    else {
      const fraction=(clock-cuts[i])/(cuts[i+1]-cuts[i]);
      C.instance?.setProgress?.(C.shaders.smoothstep(.09,.8,fraction));
    }
  }
  C.autoCinema={start,pause,stop,tick,cuts,chargeAt,dark,fire,get paused(){return paused;},get time(){return clock;}};
})();
