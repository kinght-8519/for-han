(() => {
  'use strict';
  const C=window.CINEMA;
  const list=window.__AVAILABLE_MEDIA__;
  const exists=src=>!Array.isArray(list) || list.includes(src);
  const effects=['ticket_tear','dragon_stamp','countdown_beep','projector_24fps_loop','slate_clap','red_pencil_strike','house_lights_click'];
  const local=location.protocol==='file:';
  let enabled=true, mode='main', unlocked=false, breath=false, duckGain=1, pendingSeek=0, atEnd=false;
  let ac, fxBus, mainBus, darkBus, breatheBus, pianoTimer, pulseTimer, directFrame, step=0;
  let held=false, preMute=false;
  const ease=p=>(1-Math.cos(Math.PI*p))*.5;
  const tracks=new Map(), missing=new Set();
  const available=()=>enabled && unlocked;
  const active=()=>available() && mode!=='silent' && mode!=='vacuum';
  const projector=effects[3], pencil='red_pencil_strike';
  const strokes=[0,.33,.60,1.10];
  let nextStroke=0;
  const sources={
    main:['./assets/audio/for_han_ost_final.mp3','./assets/audio/for_han_ost_master.mp3'].filter(exists),
    darkroom:['./assets/audio/darkroom_solo_c5.mp3'].filter(exists)
  };
  // 同一份预热结果交给播放端。媒体地址只在这一页内存活，交由浏览器随文档回收。
  const warm=new Map();
  const requestURL=(key,path)=>key==='main' && path ? C.data.mediaURL(path) : path;
  // 弱网提前入场时，播放端会取走候选首项。预热和缓存登记仍使用同一个原始地址。
  const original={main:sources.main[0],darkroom:sources.darkroom[0]};
  const pathFor=key=>sources[key] ? requestURL(key,original[key]) : `./assets/foley/${key==='projectorOnce'?projector:key}.mp3`;
  async function streamAudio(url,report) {
    const response=await fetch(url);
    if (!response.ok || response.status===206) throw new Error('声音未收齐');
    // 浏览器先解开传输压缩；只有未压缩的长度能和流中累计的字节数直接比较。
    const encoding=response.headers.get('content-encoding');
    const length=Number(response.headers.get('content-length'));
    const total=(!encoding || encoding==='identity') && Number.isSafeInteger(length) && length>0 ? length : 0;
    if (!response.body?.getReader) return response.blob();
    const reader=response.body.getReader(), parts=[];
    let bytes=0;
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      parts.push(value); bytes+=value.byteLength;
      report(bytes,total);
    }
    if (total && bytes!==total) throw new Error('声音未收齐');
    return new Blob(parts,{type:'audio/mpeg'});
  }
  async function warmAudio(key,report=()=>{}) {
    const url=pathFor(key);
    if (!url || (!sources[key] && !exists(url))) throw new Error('没有找到这一轨');
    const blob=local ? null : await streamAudio(url,report);
    if (blob && !blob.size) throw new Error('这一轨还没有声音');
    const el=new Audio();
    el.preload='auto'; el.src=blob?URL.createObjectURL(blob):url;
    const item={el};
    // 允许弱网放行后直接复用正在缓冲的媒体，不中途替换已起播的时钟。
    warm.set(key,item);
    if (local) el.load();
    else {
      report(blob.size,blob.size);
      if (!ac) graph();
    }
    const playable=()=>new Promise((resolve,reject)=>{
      const finish=()=>{
        el.removeEventListener('canplay',finish); el.removeEventListener('error',finish);
        if (el.error) reject(el.error); else resolve();
      };
      if (el.readyState>=3 || el.error) { finish(); return; }
      el.addEventListener('canplay',finish); el.addEventListener('error',finish);
    });
    if (local || !ac || (key!=='main' && !effects.slice(0,3).includes(key))) return playable();
    // 二刷时整轨已收进内存，首帧可播就放行。若手机限制媒体预热，仍等完整解码。
    if (key==='main' && C.state.isRevisit) {
      const ready=await Promise.race([playable().then(()=>true,()=>false),new Promise(resolve=>setTimeout(resolve,180,false))]);
      if (ready) return;
    }
    try {
      const bytes=await blob.arrayBuffer();
      item.buffer=await new Promise((resolve,reject)=>ac.decodeAudioData(bytes,resolve,reject));
    } catch { return playable(); }
  }
  // 预解码音轨与媒体元素共用播放、淡化、暂停和自动放映逻辑。只有换位或重播才重建声源。
  function bufferTrack(key,buffer,trim) {
    const output=bus(group(key)), duration=buffer.duration;
    let node=null, offset=key==='main'?pendingSeek:0, start=0, loop=false;
    const clock={
      duration, readyState:4,
      get paused() { return !node; },
      get ended() { return !node && offset>=duration; },
      get loop() { return loop; },
      set loop(value) { loop=value; if (node) node.loop=loop; },
      get currentTime() {
        const t=offset+(node?ac.currentTime-start:0);
        return loop?t%duration:Math.min(duration,t);
      },
      set currentTime(t) {
        const running=!!node;
        this.pause(); offset=Math.min(t,duration);
        if (running) this.play();
      },
      set volume(value) { output.gain.value=value; },
      pause() {
        if (!node) return;
        offset=this.currentTime; node.onended=null; node.stop(); node.disconnect(); node=null;
      },
      play() {
        if (!node) {
          if (offset>=duration) offset=0;
          node=ac.createBufferSource(); node.buffer=buffer; node.loop=loop; node.connect(output);
          node.onended=()=>{ node.disconnect(); node=null; offset=duration; };
          start=ac.currentTime; node.start(0,offset);
        }
        return Promise.resolve();
      }
    };
    return {el:clock,source:output,trim};
  }
  function bus(parent) {
    const gain=ac.createGain(); gain.gain.value=0; gain.connect(parent||ac.destination); return gain;
  }
  function ramp(node,to,sec) {
    if (!node) return;
    const now=ac.currentTime, g=node.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now);
    else { const v=g.value; g.cancelScheduledValues(now); g.setValueAtTime(v,now); }
    if (sec<=0) { g.setValueAtTime(to,now); return; }
    const from=g.value;
    // 分段逼近半余弦，任一时刻反向推子都能接续当前电平。
    for (let i=1;i<=16;i++) g.linearRampToValueAtTime(from+(to-from)*ease(i/16),now+sec*i/16);
  }
  function graph() {
    try {
      const Context=window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      ac=new Context();
      fxBus=bus(); mainBus=bus(); darkBus=bus(); breatheBus=bus();
    } catch { ac=null; }
  }
  function group(key) {
    return key==='main'?mainBus:key==='darkroom'?darkBus:key===projector?breatheBus:fxBus;
  }
  function gainFor(key) {
    if (!active()) return 0;
    if (key==='main' && (atEnd || held || preMute)) return 0;
    if (key==='main' || key==='darkroom') return mode===key ? duckGain : 0;
    if (key===projector) return mode==='main' && breath ? .15*duckGain : 0;
    return 1;
  }
  // 本地双击时媒体元素直接出声；不向跨源保护的音频节点传入文件。
  function directFade(now) {
    directFrame=0;
    for (const track of tracks.values()) {
      if (!track.fade) continue;
      const {from,to,at,ms}=track.fade, p=Math.min(1,Math.max(0,(now-at)/ms));
      const value=from+(to-from)*ease(p);
      track.el.volume=Math.min(1,Math.max(0,value));
      track.el.muted=value===0;
      if (p===1) track.fade=null;
      else if (!directFrame) directFrame=requestAnimationFrame(directFade);
    }
  }
  function mix(sec=.35,onlyBreath=false) {
    if (!onlyBreath) {
      ramp(mainBus,gainFor('main'),sec); ramp(darkBus,gainFor('darkroom'),sec);
      ramp(fxBus,gainFor('fx'),Math.min(.25,sec));
    }
    ramp(breatheBus,gainFor(projector),sec);
    for (const [key,t] of tracks) {
      if (onlyBreath && key!==projector) continue;
      const to=gainFor(key)*t.trim;
      if (!t.source) {
        if (sec<=0) { t.fade=null; t.el.volume=to; t.el.muted=!to; }
        else {
          t.fade={from:t.el.muted?0:t.el.volume,to,at:performance.now(),ms:sec*1000};
          if (!directFrame) directFrame=requestAnimationFrame(directFade);
        }
      }
      clearTimeout(t.sleep);
      // 影片自带声轨。先同步停表，再把播放权交给视频，避免缓存命中时两轨同响。
      if (mode==='silent') t.el.pause();
      else if (!to) t.sleep=setTimeout(()=>{
        if (gainFor(key)!==0) return;
        if (key==='main' && (mode==='vacuum' || preMute || C.state.isAutoPlaying)) return;
        t.el.pause();
      },sec*1000+30);
    }
  }
  function tone(dest,hz,amp,duration,offset=0) {
    if (!dest || !ac || !active()) return;
    const osc=ac.createOscillator(), env=ac.createGain(), t=ac.currentTime+offset;
    osc.frequency.value=hz; osc.type='sine';
    env.gain.setValueAtTime(.00001,t); env.gain.exponentialRampToValueAtTime(amp,t+.009);
    env.gain.exponentialRampToValueAtTime(.00001,t+duration);
    osc.connect(env).connect(dest); osc.start(t); osc.stop(t+duration+.02);
  }
  function felt() {
    if (!active() || !missing.has(mode) || !gainFor(mode)) return;
    const dark=mode==='darkroom', key=dark?523.251:[146.83,220,329.63,369.99,440,329.63,293.66,220][step++%8];
    const dest=group(mode);
    tone(dest,key,.065,3.8); tone(dest,key*2.002,.013,1.4); tone(dest,key*3.003,.004,.45);
    if (!dark && step%4===1) tone(dest,73.42,.043,4.5,.05);
    pianoTimer=setTimeout(felt,dark?4900:960);
  }
  function noise(duration,volume,cutoff,rate=0,dest=fxBus) {
    if (!ac || !active()) return;
    const audio=ac.createBuffer(1,Math.ceil(ac.sampleRate*duration),ac.sampleRate), a=audio.getChannelData(0);
    for (let i=0;i<a.length;i++) {
      const t=i/ac.sampleRate;
      a[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/a.length)**.45*(rate?Math.exp(-5*((t*rate)%1)):1);
    }
    const source=ac.createBufferSource(), filter=ac.createBiquadFilter(), gain=ac.createGain();
    source.buffer=audio; filter.type='lowpass'; filter.frequency.value=cutoff; gain.gain.value=volume;
    source.connect(filter).connect(gain).connect(dest); source.start();
  }
  function pulse() {
    clearTimeout(pulseTimer);
    if (breath && active() && mode==='main') { noise(1,.23,1650,24,breatheBus); pulseTimer=setTimeout(pulse,995); }
  }
  function synth(key) {
    if (!active()) return;
    if (sources[key]) { if (mode===key) { clearTimeout(pianoTimer); felt(); } return; }
    switch (key) {
      case projector: pulse(); break;
      case 'projectorOnce': noise(.85,.05,1650,24); break;
      case 'dragon_stamp': tone(fxBus,92,.23,.38); noise(.105,.24,900); break;
      case 'countdown_beep': tone(fxBus,1000,.065,.18); break;
      case 'ticket_tear': noise(.39,.18,3700,39); break;
      case 'slate_clap': noise(.09,.24,4800); tone(fxBus,320,.08,.16); break;
      case 'red_pencil_strike': noise(.35,.083,6200); break;
      case 'house_lights_click': noise(.046,.2,2800); tone(fxBus,190,.06,.11,.04); break;
    }
  }
  function play(key,trim=1,loop=false,fadeIn=0,stroke=0) {
    if (!available()) return;
    if (missing.has(key)) { synth(key); return; }
    let track=tracks.get(key);
    const prepared=warm.get(key);
    if (!track && prepared?.buffer && ac) {
      track=bufferTrack(key,prepared.buffer,trim);
      tracks.set(key,track);
    }
    if (!track) {
      const src=sources[key] ? sources[key].shift() : `./assets/foley/${key==='projectorOnce'?projector:key}.mp3`;
      if (!src || !exists(src)) { missing.add(key); synth(key); return; }
      const el=prepared?.el || new Audio(); track={el,trim}; tracks.set(key,track);
      if (ac && !local) {
        try { track.source=ac.createMediaElementSource(el); track.source.connect(group(key)); } catch { track.source=null; }
      }
      const fail=()=>{
        if (tracks.get(key)!==track) return;
        tracks.delete(key); warm.delete(key); el.pause(); track.source?.disconnect();
        if (!sources[key]?.length) missing.add(key);
        if (!sources[key] || mode===key) play(key,trim,loop);
      };
      track.fail=fail; el.onerror=fail;
      if (key==='main') el.onloadedmetadata=()=>{
        if (pendingSeek>0) el.currentTime=Math.min(pendingSeek,el.duration || 175);
      };
      if (!prepared) { el.preload='auto'; el.src=requestURL(key,src); }
      else if (key==='main' && el.readyState>=1) el.onloadedmetadata();
    }
    const {el}=track;
    if (loop && !el.paused) return;
    track.trim=trim; track.fade=null;
    el.loop=loop && !(key==='main' && C.state.isAutoPlaying);
    const level=trim*(track.source?1:gainFor(key));
    el.volume=level; el.muted=level===0;
    if (!track.source && fadeIn>0) {
      track.fade={from:0,to:el.volume,at:performance.now(),ms:fadeIn*1000};
      el.volume=0;
      if (!directFrame) directFrame=requestAnimationFrame(directFade);
    }
    if (!loop) { el.pause(); el.currentTime=key===pencil ? strokes[stroke] : 0; }
    if (key===pencil) {
      // 一条母带含三笔。以媒体时钟截停，首播缓冲、暂停、重开均不串入下一笔。
      clearTimeout(track.cutTimer);
      const end=strokes[stroke+1];
      const cut=()=>{
        if (el.paused || el.ended) return;
        const left=(end-el.currentTime)*1000;
        if (left<=4) el.pause();
        else track.cutTimer=setTimeout(cut,Math.min(80,left));
      };
      track.cutTimer=setTimeout(cut,80);
    }
    el.play().catch(err=>{
      if (err.name==='NotAllowedError') { unlocked=false; return; }
      if (err.name!=='AbortError') track.fail();
    });
  }
  function music(sec) {
    clearTimeout(pianoTimer);
    mix(sec);
    if (active()) {
      if (gainFor(mode)) play(mode,1,true,sec);
      if (mode==='main' && breath) play(projector,1,true,sec);
    }
  }
  function unlock() {
    // 全局按下和键盘事件也会调用这里；票幕内只允许真正撕开后起播。
    if (!enabled || C.ticket?.blocking) return;
    if (!ac && !unlocked) graph();
    if (ac && ac.state!=='running') ac.resume().catch(()=>{});
    if (unlocked) return;
    unlocked=true;
    if (C.state.isAutoPlaying) seekMain(C.autoCinema.time);
    music(0);
  }
  function notify() { C.state.emit('audio:change',{enabled,mode}); }
  function setEnabled(on) {
    enabled=!!on;
    if (enabled && C.state.isAutoPlaying && !hasMainClock()) seekMain(C.autoCinema.time);
    if (enabled && !unlocked) unlock(); else music(.2);
    notify();
  }
  function setMode(next) {
    if (!['main','darkroom','vacuum','silent'].includes(next) || mode===next) return;
    const prev=mode, prepared=preMute; mode=next;
    if (next==='vacuum') preMute=false;
    if (prev==='vacuum' && C.state.isAutoPlaying && !hasMainClock()) seekMain(C.autoCinema.time);
    music(next==='silent' ? 0 : next==='vacuum' ? (C.state.isAutoPlaying || prepared ? 0 : .25) : prev==='vacuum' ? .08 : .85);
    notify();
  }
  function fadeToVacuum(remaining) {
    preMute=remaining!=null;
    music(preMute ? remaining : .15);
  }
  function pauseMain(on) {
    if (held===on) return;
    held=on;
    if (held) tracks.get('main')?.el.pause();
    music(held?0:.12);
    // 静默中按下继续，零电平运行母带，让点火仍跟随媒体时钟。
    if (!held && mode==='vacuum' && C.state.isAutoPlaying && tracks.has('main')) play('main',1,true);
  }
  function setProjectorBreath(on) {
    if (breath===!!on) return;
    breath=!!on; clearTimeout(pulseTimer);
    if (breath && active() && mode==='main') play(projector,1,true,.48);
    mix(.48,true);
  }
  function playFoley(name,opts={}) {
    try {
      if (!effects.includes(name)) return;
      if (name===projector && (opts.loop!=null || opts.stop)) { setProjectorBreath(!opts.stop && opts.loop); return; }
      if (!active()) return;
      const trim=Math.max(0,Math.min(1,opts.volume??1));
      if (name===pencil) {
        const stroke=[0,1,2].includes(opts.stroke) ? opts.stroke : nextStroke;
        nextStroke=(stroke+1)%3;
        play(name,trim,false,0,stroke);
      } else play(name===projector?'projectorOnce':name,trim);
    } catch { /* 缺少媒体设备时仍可继续看画面 */ }
  }
  function duck(db,sec=.26) {
    duckGain=Math.min(1,Math.pow(10,(Number(db)||0)/20)); mix(sec);
  }
  function playMusicBoxNote(idx) {
    if (!active()) return;
    const notes=[587.33,659.26,739.99,880,987.77,1174.66,987.77,880,739.99,659.26];
    const f=notes[Math.abs(Math.trunc(idx)||0)%notes.length];
    tone(fxBus,f,.065,1.45); tone(fxBus,f*2.01,.016,.49); tone(fxBus,f*3,.005,.2);
  }
  function seekMain(sec) {
    pendingSeek=Math.max(0,Math.min(getMainDuration(),Number(sec)||0));
    const el=tracks.get('main')?.el;
    if (el) { try { el.currentTime=pendingSeek; } catch { /* 等待时长可读 */ } }
  }
  function getMainTime() { return tracks.get('main')?.el.currentTime ?? pendingSeek; }
  function getMainDuration() { const d=tracks.get('main')?.el.duration; return Number.isFinite(d) && d>0?d:175; }
  function hasMainClock() { const el=tracks.get('main')?.el; return !!(el && !el.paused && el.readyState>=1); }
  // 手动长按的末 250 毫秒先收声；半途松开或切幕时按当前响度回推。
  C.state.on('scene:progress',({id,phase,charge})=>{
    if (C.state.isAutoPlaying || C.autoCinema.paused || mode!=='main') return;
    const left=1.5*(1-charge);
    if (id==='S02' && phase==='charging' && left<=.25) {
      if (!preMute) fadeToVacuum(Math.max(0,left));
    } else if (preMute) fadeToVacuum(null);
  });
  C.state.on('auto:change',({isAutoPlaying,paused})=>{
    if (isAutoPlaying && preMute) fadeToVacuum(null);
    const el=tracks.get('main')?.el;
    if (el) el.loop=!(isAutoPlaying || paused || el.ended);
  });
  // 自动散场时只收掉循环母带，给片尾的铅笔和灯掣留下独立声道。
  C.state.on('ritual:open',({name,opts})=>{
    if (name==='ending_trilogy' && opts?.fromAutoCinema) { atEnd=true; music(.15); }
  });
  C.state.on('ritual:close',({name})=>{
    if (name!=='ending_trilogy') return;
    nextStroke=0;
    tracks.get(pencil)?.el.pause();
    if (atEnd) { atEnd=false; seekMain(0); music(.65); }
  });
  C.audio={unlock,warmAudio,pathFor,effects:[...effects],isEnabled:()=>enabled,setEnabled,setMode,getMode:()=>mode,playFoley,setProjectorBreath,duck,playMusicBoxNote,getMainTime,seekMain,getMainDuration,hasMainClock,pauseMain,fadeToVacuum};
})();
