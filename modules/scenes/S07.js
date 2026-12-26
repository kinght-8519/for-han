(() => {
  'use strict';
  const clamp = n => Math.min(1,Math.max(0,n));
  const ease = n => (n=clamp(n),n*n*(3-2*n));
  const rand = i => { const k=Math.sin(i*78.19+5.72)*43123; return k-Math.floor(k); };
  // 逐格沿 1536×1024 画稿中的窗框描点，保留栏杆、窗楣与两张旧合照。
  // 每行依次为亮灯时刻、已有灯光、顺时针四角。
  const panes=[
    [.08,1, 47,858, 62,859, 61,918, 44,917],
    [.17,1, 69,862, 90,865, 85,921, 66,920],
    [.23,0, 114,870, 143,873, 140,921, 112,920],
    [.38,1, 44,931, 60,931, 54,1011, 37,1013],
    [.45,1, 67,932, 82,932, 77,1015, 62,1014],
    [.28,1, 163,103, 190,111, 179,181, 151,174],
    [.52,0, 205,110, 231,118, 221,191, 194,184],
    [.66,1, 552,244, 579,252, 577,298, 549,291],
    [.43,1, 815,204, 834,210, 835,242, 816,236],
    [.59,1, 841,212, 861,219, 863,249, 841,243],
    [.71,1, 816,247, 835,253, 837,272, 817,266],
    [.65,1, 842,255, 862,261, 864,281, 843,274],
    [.74,1, 818,278, 837,284, 838,318, 819,312],
    [.79,1, 844,287, 865,294, 866,325, 845,320],
    [.56,1, 946,211, 963,217, 965,246, 947,240],
    [.68,1, 970,219, 987,226, 988,254, 970,248],
    [.82,0, 696,210, 711,215, 711,273, 696,268],
    [.87,0, 716,215, 730,219, 731,277, 716,273],
    [.42,1, 1494,564, 1507,560, 1510,590, 1498,595]
  ];
  // 同房间共用底光，每扇玻璃的帘影、透光偏色和滞后分别取样；左上远窗单独一户。
  const lights=panes.map((pane,i)=>{
    const room=i<5?0:i<7?1:i===7?2:i<14?3:i<16?4:i<18?5:6;
    return {room,lag:rand(i+18)*.68,phase:rand(i+54)*Math.PI*2,
      speed:.54+.32*rand(i+91),warm:rand(i+79)>.44};
  });
  // 飘尘只放在底层外墙、两窗之间的暗墙和楼顶夜空里，避开三组人像。
  const dust=Array.from({length:96},(_,i)=>{
    const a=rand(i+44), b=rand(i+163), z=rand(i+351);
    const [left,bottom,width,height]=i<60?[43,871,494,202]:i<82?[626,319,118,253]:[1048,165,340,165];
    return {a,z,x:left+b*width,bottom,height,speed:(.012+.023*z)*(i<60?1:1.3),
      warmth:i<60?.27+.34*b:i<82?.32:.17};
  });
  // 沿原画那条金色灯丝，从窗台走到两人外套边缘。
  const trail=[[703,321],[688,343],[649,365],[643,381],[660,411],[662,439],[650,459],[623,478],[548,512],[537,531],[576,573],[631,589],[651,609],[654,628],[640,657],[616,672],[572,690],[466,719],[424,736],[404,756],[401,778],[410,795],[438,812],[487,824],[555,827],[605,834],[645,848],[685,873],[713,903]];
  const fragment = noise => `#version 300 es
    precision highp float;
    ${noise}
    uniform sampler2D photo, night;
    uniform vec2 uSize;
    uniform vec4 box;
    uniform float progress, radius, opacity, clockTime;
    out vec4 color;
    void main(){
      vec2 uv=vec2(gl_FragCoord.x/uSize.x,1.-gl_FragCoord.y/uSize.y);
      vec2 q=(uv-box.xy)/box.zw;
      bool inside=all(lessThanEqual(abs(q-.5),vec2(.5)));
      vec3 src=texture(photo,q).rgb;
      vec3 matte=vec3(.043,.043,.051);
      if(progress<=0.) { color=vec4(inside ? src : matte,1.); return; }
      vec3 art=texture(night,coverUV(uv,uSize.x/uSize.y,1.5)).rgb;
      float r=length((q-vec2(.53,.43))*vec2(1.,.85));
      float grain=.018*(vnoise(uv*vec2(45.,33.))-.5);
      float mask=inside ? (1.-smoothstep(radius-.15,radius,r+grain))*opacity : 0.;
      // 一束空气里的散射光沿墙面升起，不穿过三组人像。
      if(uv.x<.4 && uv.y>.61){
        float g=length((uv-vec2(.255,.755))*vec2(1.4,1.));
        float haze=vnoise(uv*vec2(6.,9.)+vec2(0.,clockTime*.064));
        art+=vec3(.18,.08,.028)*exp(-g*12.)*haze*smoothstep(.25,.95,progress);
      }
      color=vec4(mix(mix(matte,art,smoothstep(0.,.14,progress)),src,mask),1.);
    }`;
  function mount(container,ctx) {
    const {media,shaders:S,ui}=ctx;
    const raw=media.rawImg, art=media.artImg || raw;
    const stage=S.createStagePair(container);
    const {glCanvas:base,fxCanvas:canvas,glowCanvas}=stage;
    const c=canvas.getContext('2d'), reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    let w=1,h=1,fitX=1,fitY=1,dead=false,gpu=null;
    let p=0,time=0,energy=0,report=0,drag=null,id=null,anim=false;
    function fallback() {
      gpu?.destroy(); gpu=null; base.style.display='none';
      stage.enableProceduralGlow(true);
      glowCanvas.style.maskImage='radial-gradient(ellipse 26% 17% at 19% 78%,black,transparent)';
    }
    if (location.protocol!=='file:' && media.canUseWebGLTextures && raw && art) {
      try {
        gpu=S.initQuadGL(base,fragment(S.GLSL_NOISE));
        if (gpu && (gpu.uploadTex(raw,0)===false || gpu.uploadTex(art,1)===false)) { gpu.destroy(); gpu=null; }
      } catch { gpu?.destroy(); gpu=null; }
    }
    if (!gpu) fallback();
    function resize(width,height,dpr=1) {
      if (dead) return;
      for (const el of [base,canvas]) {
        el.width=w=Math.max(1,Math.round(width*dpr)); el.height=h=Math.max(1,Math.round(height*dpr));
      }
      const a=raw ? raw.width/raw.height : 4/3;
      fitX=Math.min(1,a*h/w); fitY=Math.min(1,w/h/a);
    }
    // 原片眼睛中心先向画稿配准，再让夜色从墙角向中间显影，避免两副眼镜重影。
    function paper(t,x,y,sx,sy,r,alpha) {
      glowCanvas.style.opacity=p ? '1':'0';
      c.save();
      if (raw && alpha>0) {
        c.globalAlpha=alpha; c.drawImage(raw,x*w,y*h,sx*w,sy*h);
        if (p>0) {
          c.save(); c.globalAlpha=1; c.globalCompositeOperation='destination-in';
          c.translate((x+.53*sx)*w,(y+.43*sy)*h); c.scale(sx*w,sy*h/.85);
          const mask=c.createRadialGradient(0,0,r-.15,0,0,r);
          mask.addColorStop(0,'black'); mask.addColorStop(1,'transparent');
          c.fillStyle=mask; c.fillRect(-2,-2,4,4); c.restore();
        }
      }
      c.globalCompositeOperation='destination-over';
      if (p && art) { c.globalAlpha=ease(p/.14); c.drawImage(art,0,0,w,h); }
      c.globalAlpha=1; c.fillStyle='#0b0b0d'; c.fillRect(0,0,w,h); c.restore();
      if (p>0) stage.renderProceduralGlow(t,.14*p,.255,.755,[1,.57,.16],[1,.8,.44]);
    }
    function windows(t) {
      c.save(); c.scale(w/1536,h/1024);
      const visible=ease(p/.21);
      for (let i=0;i<panes.length;i++) {
        const [delay,lit,x1,y1,x2,y2,x3,y3,x4,y4]=panes[i];
        const x=(x1+x3)*.5, y=(y1+y3)*.5;
        const {room,lag,phase,speed,warm}=lights[i], local=t-lag;
        const house=local*(.5+.3*rand(room+72))+room*2.41;
        const curtainPhase=local*speed+phase+.38*Math.sin(.33*local+room);
        const pulse=.793+.114*Math.sin(house)+.064*Math.cos(curtainPhase)+.028*Math.sin(phase+local*.23);
        const light=ease((p-delay)/.13)*pulse;
        const show=visible*(x>490 && x<1030 ? ease((p-.32)/.25) : 1);
        if (!show) continue;
        c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2); c.lineTo(x3,y3); c.lineTo(x4,y4); c.closePath();
        if (lit && light<1) {
          c.globalCompositeOperation='source-over'; c.fillStyle='#241e26'; c.globalAlpha=.76*show*(1-light); c.fill();
        }
        if (light<=0) continue;
        c.globalCompositeOperation='screen'; c.globalAlpha=show*light*(lit ? .38 : .67);
        const curtain=c.createLinearGradient(x1,y1,x4,y4);
        curtain.addColorStop(0,warm?'#ae5117':'#b46e36');
        curtain.addColorStop(.63+.095*Math.cos(curtainPhase),lit ? (warm?'#ffc061':'#ffda95') : '#ffb653');
        curtain.addColorStop(1,'#764126'); c.fillStyle=curtain; c.fill();
        // 帘褶掠过下窗台，暗纹和细亮边均裁在原窗框内。
        const fold=.5+.24*Math.sin(curtainPhase*.72);
        const shade=c.createLinearGradient(x1,y1,x2,y2);
        shade.addColorStop(fold-.22,'#4c251000'); shade.addColorStop(fold,'#4c2510'); shade.addColorStop(fold+.16,'#4c251000');
        c.globalCompositeOperation='source-over'; c.fillStyle=shade; c.globalAlpha=show*light*.15; c.fill();
        c.globalCompositeOperation='screen'; c.strokeStyle='#ffe5a0'; c.lineWidth=1.25; c.globalAlpha=show*light*.29;
        c.beginPath(); c.moveTo(x4,y4-1); c.lineTo(x3,y3-1); c.stroke();
        const size=Math.min(62,(x2-x1)*(2.17+.32*pulse));
        const halo=c.createRadialGradient(x,y,0,x,y,size);
        halo.addColorStop(0,'#ffb74d'); halo.addColorStop(1,'rgba(247,119,21,0)');
        c.globalAlpha=show*light*.26; c.fillStyle=halo; c.fillRect(x-size,y-size,2*size,2*size);
      }
      c.globalCompositeOperation='screen';
      // 窗帘反光止于两组小合照外侧，第二扇窗略迟于第一扇。
      for (const [x,y,rx,ry,start] of [[313,122,32,61,.49],[509,181,23,66,.52],[213,419,73,98,.31],[537,489,47,82,.34]]) {
        c.save(); c.translate(x,y); c.scale(rx,ry);
        const lamp=c.createRadialGradient(0,0,0,0,0,1);
        lamp.addColorStop(0,'#ffd998'); lamp.addColorStop(.46,'#ff962f90'); lamp.addColorStop(1,'#f8911700');
        const breath=.5-.5*Math.cos(t*(y<200?.68:.81)+.004*x+.26*Math.sin(.37*t+y));
        c.globalAlpha=ease((p-start)/.32)*(.096+.18*breath); c.fillStyle=lamp; c.fillRect(-1,-1,2,2); c.restore();
      }
      const head=(t*.097+ease(p)*.82)%1;
      for (let j=0;j<9;j++) {
        const u=head-.006*j;
        if (u<=0 || u>=1) continue;
        const f=u*(trail.length-1), k=Math.floor(f), [x,y]=trail[k], [xx,yy]=trail[k+1];
        const a=x+(xx-x)*(f-k), b=y+(yy-y)*(f-k), r=4+9*(1-j/9);
        const flare=c.createRadialGradient(a,b,0,a,b,r);
        flare.addColorStop(0,'#fff9d8'); flare.addColorStop(.19,'#ffcd6e94'); flare.addColorStop(1,'#ff801000');
        c.globalAlpha=ease((p-.62)/.34)*Math.sin(Math.PI*u)*(1-j/9)*.8;
        c.fillStyle=flare; c.fillRect(a-r,b-r,2*r,2*r);
      }
      const air=ease((p-.32)/.49)*(1+.16*energy);
      c.fillStyle='#ffdb99';
      for (const mote of dust) {
        const {a,z,bottom,height,speed,warmth}=mote, age=(a+t*speed)%1;
        const wind=Math.sin(a*32+t*.29)+.42*Math.sin(z*7+t*.61);
        const x=mote.x+wind*(6+7*z)+age*8;
        const y=bottom-age*height+8*Math.cos(t*.22+a*67);
        const alpha=air*warmth*Math.sin(age*Math.PI)**2*(.48+.31*z+.21*Math.cos(wind*3));
        if (alpha<.012) continue;
        const radius=.73+1.27*z;
        if (z>.76) {
          c.globalAlpha=alpha*.13; c.beginPath(); c.arc(x,y,radius*2.45,0,2*Math.PI); c.fill();
        }
        c.globalAlpha=alpha; c.beginPath(); c.arc(x,y,radius,0,2*Math.PI); c.fill();
      }
      c.restore();
    }
    function render() {
      if (dead) return;
      const t=reduced.matches ? 0 : time;
      const drift=ease((p-.05)/.36), sx=fitX*(1-.098*drift), sy=fitY*(1-.098*drift);
      const x=(1-sx)*.5+.131*drift, y=(1-sy)*.5+.129*drift;
      const r=.9-.568*ease(p/.42), alpha=1-ease((p-.54)/.16);
      if (gpu && gpu.gl.isContextLost()) fallback();
      c.clearRect(0,0,w,h);
      if (gpu) {
        const {gl,prog,u}=gpu;
        gl.viewport(0,0,w,h); gl.useProgram(prog);
        gl.uniform1i(u('photo'),0); gl.uniform1i(u('night'),1);
        gl.uniform2f(u('uSize'),w,h); gl.uniform4f(u('box'),x,y,sx,sy);
        gl.uniform1f(u('progress'),p); gl.uniform1f(u('radius'),r); gl.uniform1f(u('opacity'),alpha);
        gl.uniform1f(u('clockTime'),t); gpu.draw();
      } else paper(t,x,y,sx,sy,r,alpha);
      if (p>0) windows(t);
    }
    const getState=()=>({progress:p,energy,phase:p ? 'windows':'raw',renderBackend:gpu?'webgl2':'canvas2d'});
    function setProgress(v) { if (!dead && Number.isFinite(v)) { p=clamp(v); anim=false; } }
    function triggerAction(name) {
      if (name==='reset') { setProgress(0); energy=0; }
      if (name==='reveal') { if (reduced.matches) setProgress(1); else anim=true; }
      if (name==='burst') energy=1;
      report=0;
    }
    function setPointer(x,y,down) {
      if (dead) return;
      if (down && !drag) { drag={x,y,start:p,moved:false}; anim=false; }
      if (!drag) return;
      const dx=x-drag.x,dy=y-drag.y;
      if (Math.hypot(dx,dy)>.018) drag.moved=true;
      if (drag.moved) {
        const d=drag.start===0 ? Math.hypot(dx,dy) : dx-.54*dy;
        const next=clamp(drag.start+1.48*d);
        energy=clamp(energy+Math.abs(next-p)*4); setProgress(next);
      }
      if (!down) {
        if (!drag.moved) triggerAction(p<1?'reveal':'burst');
        drag=null; report=0;
      }
    }
    function pointer(e) {
      if (e.type==='pointerdown' && id===null && e.button===0) { id=e.pointerId; if (e.isTrusted) canvas.setPointerCapture?.(id); }
      if (id!==e.pointerId) return;
      if (e.type==='pointercancel'||e.type==='lostpointercapture') { id=null; drag=null; return; }
      ui.reportUserActivity();
      const b=canvas.getBoundingClientRect(), down=e.type!=='pointerup';
      setPointer(clamp((e.clientX-b.left)/b.width),clamp((e.clientY-b.top)/b.height),down);
      if (!down) id=null;
    }
    const events=['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'];
    canvas.style.touchAction='none'; events.forEach(k=>canvas.addEventListener(k,pointer));
    resize(container.clientWidth,container.clientHeight,Math.min(2,window.devicePixelRatio||1)); render();
    return {resize,render,getState,setProgress,setPointer,triggerAction,
      update(dt) {
        if (dead) return;
        time+=dt; energy*=Math.exp(-dt*2);
        if (anim) { p=Math.min(1,p+dt*.58); if (p===1) anim=false; }
        if ((report-=dt)<=0) { report=.08; ui.reportProgress(p,getState()); }
      },
      destroy() {
        if (dead) return;
        dead=true; events.forEach(k=>canvas.removeEventListener(k,pointer)); gpu?.destroy(); stage.destroy();
      }
    };
  }
  window.__CINEMA_V3__.registerScene('S07',{mount});
})();
