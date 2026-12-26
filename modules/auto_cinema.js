(() => {
  'use strict';
  const C=window.CINEMA, {state,nav,audio}=C;
  // 切点用母带秒数，静音或未解锁时以单调时钟代走。
  const cuts=Object.freeze([0,11,19,31,39,49,57,67,76,99,114,129,149,175]);
  const cinema=C.data.scenes.findIndex(s=>s.id==='S02'), end=cuts.at(-1);
  const chargeAt=83.5, dark=85, fire=87.2, fadeAt=dark-.25;
  let clock=0, stamp=0, paused=false, warmed=-1, phase='', fading=false;
  function announce(running) {
    state.isAutoPlaying=running;
    state.emit('auto:change',{isAutoPlaying:running,paused});
  }
  function start() {
    if (state.isAutoPlaying) return;
    nav.closeAllRituals();
    if (paused) {
      paused=false; announce(true);
      audio.seekMain(clock); audio.pauseMain(false);
      stamp=performance.now();
      if (state.activeIndex===cinema) cinemaFrame(C.instance);
      return;
    }
    clock=0; warmed=-1; phase=''; fading=false;
    // 先解除循环，再从零点启动已解码的声源。首帧直接读母带，无额外装片延时。
    announce(true);
    audio.setMode('main'); audio.seekMain(0);
    stamp=performance.now();
    nav.goToScene(0,{pauseAuto:false});
  }
  function pause() {
    if (!state.isAutoPlaying) return;
    // 按键可能落在两次绘制之间。记住声源停下的位置，避免续播时回跳一帧。
    const running=audio.hasMainClock();
    audio.pauseMain(true);
    if (running) clock=audio.getMainTime();
    if (clock>=end) { finish(); return; }
    paused=true; announce(false);
    if (fading) { fading=false; audio.fadeToVacuum(null); }
  }
  function stop(ending=false) {
    if (!state.isAutoPlaying && !paused) return;
    if (phase==='charge' || phase==='dark') C.instance?.triggerAction?.('cancelCharge');
    if (fading) audio.fadeToVacuum(null);
    if (audio.getMode()==='vacuum') audio.setMode('main');
    phase=''; fading=false; paused=false; announce(false);
    if (!ending) audio.pauseMain(false);
  }
  function cinemaFrame(scene) {
    const next=clock<chargeAt?'explore':clock<dark?'charge':clock<fire?'dark':'fire';
    // 先收声，85 秒切断尾音；复光后保留 87.28 秒起的高音区。
    const fade=clock>=fadeAt && clock<dark;
    if (fade!==fading) {
      fading=fade;
      if (fade || next!=='dark') audio.fadeToVacuum(fade ? dark-clock : null);
    }
    const mode=next==='dark'?'vacuum':'main';
    if (audio.getMode()!==mode) audio.setMode(mode);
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
  function finish() {
    clock=end;
    C.instance?.setProgress?.(1);
    // 本地媒体到达尾点时，结束事件可能晚一帧。先停表，防止退出自动放映时重新循环片头。
    audio.pauseMain(true);
    stop(true);
    const opened=nav.openRitual('ending_trilogy',{fromAutoCinema:true});
    audio.pauseMain(false);
    // 片尾接管配乐和独立拟音；画面从最后一格叠入，不另排延时切幕。
    if (opened && !C.reducedMotion) {
      C.ui.getOverlayRoot('ending_trilogy').animate?.([{opacity:0},{opacity:1}],{duration:620,easing:'ease-in-out'});
    }
  }
  function tick(now) {
    if (!state.isAutoPlaying) return;
    const dt=Math.max(0,(now-stamp)/1000); stamp=now;
    // 真空时母带仍以零音量向前跑。声源自然结束时已处于暂停态，仍可读到尾点。
    const music=audio.getMainTime();
    clock=audio.hasMainClock() || music>=end ? music : clock+dt;
    if (clock>=end) { finish(); return; }
    const i=cuts.findIndex(cut=>cut>clock)-1;
    if (i!==state.activeIndex) {
      if (fading) audio.fadeToVacuum(null);
      if (audio.getMode()==='vacuum') audio.setMode('main');
      phase=''; fading=false;
      nav.goToScene(i,{pauseAuto:false});
    }
    if (i+1<C.data.scenes.length && cuts[i+1]-clock<3.5 && warmed!==i) { warmed=i; nav.prefetch(i+1); }
    if (i===cinema) cinemaFrame(C.instance);
    else {
      const fraction=(clock-cuts[i])/(cuts[i+1]-cuts[i]);
      C.instance?.setProgress?.(C.shaders.smoothstep(.09,.8,fraction));
    }
  }
  C.autoCinema={start,pause,stop,tick,cuts,chargeAt,dark,fire,get paused(){return paused;},get time(){return clock;}};
})();
