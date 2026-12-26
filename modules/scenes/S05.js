(() => {
  'use strict';
  // 以成图归一化坐标为唯一基准，像素比只参与线宽，不参与斜轴插值。
  const A = 0.0818, B = 0.9191;
  const axis = y => A + (B - A) * y;
  const clamp = n => Math.max(0, Math.min(1, n));
  const ease = n => (n = clamp(n), n*n*(3-2*n));
  const random = i => { const a = 31261 * Math.sin(i*43.7); return a - Math.floor(a); };
  // 两张原片与合成图共用这组保护区。前两区（右上人物与原片胸字）同步过片。
  // 每组为中心、半径、整区显影的光缝半宽；外圈在墙面上羽化。
  const protectedAreas = [
    [.566,.313,.114,.127,.226], [.542,.439,.091,.047,.226],
    [.381,.620,.073,.062,.226], [.321,.726,.072,.038,.362]
  ];
  const fragment = noise => `#version 300 es
    precision highp float;
    ${noise}
    uniform sampler2D firstFrame, secondFrame, pairFrame;
    uniform vec2 uSize, fit;
    uniform float aperture, dim, progress, clockTime;
    uniform bool second;
    out vec4 color;
    void protect(vec2 uv,vec4 ellipse,float at,inout float dist,inout float guard){
      float m=1.-smoothstep(.89,1.42,length((uv-ellipse.xy)/ellipse.zw));
      dist=mix(dist,at,m); guard=max(guard,m);
    }
    void main(){
      vec2 uv=vec2(gl_FragCoord.x/uSize.x,1.-gl_FragCoord.y/uSize.y);
      vec2 pos=(uv-.5)/fit+.5;
      vec3 raw=second ? texture(secondFrame,pos).rgb : texture(firstFrame,pos).rgb;
      if(any(greaterThan(abs(pos-.5),vec2(.5))))raw=vec3(.043,.043,.051);
      color=vec4(raw,1.);
      if(progress<=0.)return;
      float d=uv.x-mix(${A},${B},uv.y);
      float dist=abs(d), guard=0.;
      ${protectedAreas.map(([x,y,rx,ry,at])=>`protect(uv,vec4(${x},${y},${rx},${ry}),${at},dist,guard);`).join('\n')}
      float delta=dist-aperture, softness=.002+.013*guard;
      vec3 side=d<0.?vec3(.23,.141,.09):vec3(.044,.071,.135);
      vec3 glass=mix(raw,side,dim);
      vec3 pair=texture(pairFrame,uv).rgb;
      // 星空局限于柱间的城市倒影；黄昏只点亮左侧外景。
      if(uv.x<.22 && d<0.) {
        float sun=length((uv-vec2(.062,.576))*vec2(1.,1.5));
        pair+=vec3(.093,.049,.014)*exp(-sun*16.)*(.89+.11*sin(clockTime));
      }
      if(d>.004 && uv.x<.45+.15*uv.y && uv.y<.5){
        float night=(1.-smoothstep(.395,.45,uv.x-.15*uv.y))*(1.-smoothstep(.17,.44,uv.y));
        pair=mix(pair,pair*vec3(.69,.86,1.18)+vec3(.002,.018,.046),night*.58);
      }
      vec3 edge=d<0.?vec3(.96,.61,.25):vec3(.72,.82,1.);
      glass+=edge*exp(-abs(delta)*49.)*.085*dim*(1.-guard);
      color=vec4(mix(glass,pair,1.-smoothstep(-softness,softness,delta)),1.);
    }`;
  function mount(container, ctx) {
    const { media, shaders:S, ui } = ctx;
    const first = media.rawImg || media.rawAltImg, second = media.rawAltImg || first;
    const art = media.artImg || first;
    const stage = S.createStagePair(container);
    const {glCanvas:base, fxCanvas:canvas, glowCanvas} = stage;
    const c = canvas.getContext('2d'), reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let gpu=null, dead=false, alt=false, p=0, time=0, energy=0, report=0, anim=false;
    let w=1, h=1, drag=null, id=null, focus=.5;
    let mask, pixels, distances, weights, lastAperture=-1;
    function fallback() {
      gpu?.destroy(); gpu=null; base.style.display='none';
      stage.enableProceduralGlow(true);
      glowCanvas.style.maskImage='radial-gradient(ellipse 22% 35% at 5% 56%,black,transparent)';
      // 只缓存几何遮罩，照片始终以原尺寸采样；离线无像素回读。
      mask=document.createElement('canvas'); mask.width=384; mask.height=576;
      pixels=mask.getContext('2d').createImageData(mask.width,mask.height);
      distances=new Float32Array(mask.width*mask.height); weights=new Float32Array(distances.length);
      for (let i=0;i<distances.length;i++) {
        const x=(i%mask.width+.5)/mask.width, y=(Math.floor(i/mask.width)+.5)/mask.height;
        let d=Math.abs(x-axis(y)), guard=0;
        for (const [cx,cy,rx,ry,at] of protectedAreas) {
          const m=1-ease((Math.hypot((x-cx)/rx,(y-cy)/ry)-.89)/.53);
          d+=(at-d)*m; guard=Math.max(guard,m);
        }
        distances[i]=d; weights[i]=1/(.004+.026*guard);
      }
    }
    if (location.protocol!=='file:' && media.canUseWebGLTextures && first && art) {
      try {
        gpu=S.initQuadGL(base,fragment(S.GLSL_NOISE));
        if (gpu && [first,second,art].some((img,i)=>gpu.uploadTex(img,i)===false)) {
          gpu.destroy(); gpu=null;
        }
      } catch { gpu?.destroy(); gpu=null; }
    }
    if (!gpu) fallback();
    function resize(width,height,dpr=1) {
      if (dead) return;
      for (const el of [base,canvas]) {
        el.width=w=Math.max(1,Math.round(width*dpr));
        el.height=h=Math.max(1,Math.round(height*dpr));
      }
    }
    function wedge(a,b) {
      c.beginPath(); c.moveTo((A+a)*w,0); c.lineTo((A+b)*w,0);
      c.lineTo((B+b)*w,h); c.lineTo((B+a)*w,h); c.closePath();
    }
    function paper(t,frame,fx,fy,aperture,dim) {
      c.clearRect(0,0,w,h); glowCanvas.style.opacity=p ? '1':'0';
      if (!p || !art) {
        c.fillStyle='#0b0b0d'; c.fillRect(0,0,w,h);
        if (frame) c.drawImage(frame,(1-fx)*w/2,(1-fy)*h/2,fx*w,fy*h);
        return;
      }
      stage.renderProceduralGlow(t,.15*p,.062,.576,[1,.78,.48],[1,.9,.68]);
      c.save(); c.drawImage(art,0,0,w,h);
      c.beginPath(); c.moveTo(A*w,0); c.lineTo(.444*w,0); c.lineTo(.514*w,.5*h);
      c.lineTo(axis(.5)*w,.5*h); c.closePath(); c.clip();
      const night=c.createLinearGradient(0,0,0,h*.43);
      night.addColorStop(0,'rgba(11,39,86,.24)'); night.addColorStop(1,'rgba(11,39,86,0)');
      c.fillStyle=night; c.fillRect(0,0,w,h*.47); c.restore();
      if (aperture>.923) return;
      if (lastAperture!==aperture) {
        for (let i=0;i<distances.length;i++) pixels.data[4*i+3]=255*ease(.5+(aperture-distances[i])*weights[i]);
        mask.getContext('2d').putImageData(pixels,0,0); lastAperture=aperture;
      }
      c.save(); c.globalCompositeOperation='destination-in'; c.drawImage(mask,0,0,w,h);
      c.globalCompositeOperation='destination-over';
      if (dim>0) {
        c.globalAlpha=dim; c.fillStyle='#3b2417'; wedge(-1,0); c.fill();
        c.fillStyle='#0b1222'; wedge(0,1); c.fill(); c.globalAlpha=1;
      }
      if (frame) c.drawImage(frame,(1-fx)*w/2,(1-fy)*h/2,fx*w,fy*h);
      c.fillStyle='#0b0b0d'; c.fillRect(0,0,w,h); c.restore();
    }
    function filament(t,aperture) {
      const fade=ease(p/.075), strength=reduced.matches ? 0 : energy;
      c.save(); c.globalCompositeOperation='screen';
      // 银盐细点只在倒影内发亮；人像与卫衣的印字不叠任何粒子。
      // 原片胸字与斜轴下沿靠得很近，整区切换完成后才允许光线经过。
      for (const [x,y,rx,ry,at] of protectedAreas) {
        if (y===.439 && aperture>=at+.015) continue;
        c.beginPath(); c.rect(0,0,w,h);
        c.ellipse(x*w,y*h,rx*w*1.09,ry*h*1.09,0,0,2*Math.PI); c.clip('evenodd');
      }
      c.fillStyle='#d4e6ff';
      for (let i=0;i<62;i++) {
        const y=.008+.329*random(i+103), x=axis(y)+.012+random(i+204)*(.401+.125*y-axis(y));
        if (x-axis(y)>aperture || x>.41) continue;
        c.globalAlpha=fade*(.16+.35*Math.pow(.5+.5*Math.sin(t*.73+13*i),3));
        c.beginPath(); c.arc(x*w,y*h,Math.max(.42,(.00046+.00083*random(i+68))*w),0,2*Math.PI); c.fill();
      }
      // 局部横轴是斜缝法线，纵轴从 A 走到 B。两面反光始终等宽，正中线不随手指偏移。
      const len=Math.hypot((B-A)*w,h), nx=h/len, ny=-(B-A)*w/len;
      c.transform(nx,ny,-ny,nx,A*w,0);
      const spread=Math.max(5,w*(.022+.009*strength));
      const halo=c.createLinearGradient(-spread,0,spread,0);
      halo.addColorStop(0,'#f8aa4700'); halo.addColorStop(.36,'#ffb95375');
      halo.addColorStop(.45,'#ffc46b'); halo.addColorStop(.5,'#fff5d7');
      halo.addColorStop(.55,'#c4dcff'); halo.addColorStop(.64,'#82affb85'); halo.addColorStop(1,'#8bb5ff00');
      c.globalAlpha=fade*(.19+.13*strength); c.fillStyle=halo;
      c.fillRect(-spread,-spread,spread*2,len+spread*2);
      // 相差八十一秒；把那段时间缩到十分之一，两束光反向掠过，在交点合白。
      const hot=drag ? focus : .5-.46*Math.cos(p*Math.PI+t*2*Math.PI/8.1);
      const join=1-ease(Math.abs(2*hot-1)/.24);
      for (const side of [-1,1]) {
        const y=len*(side<0 ? hot : 1-hot), r=len*(.162+.047*strength);
        const glint=c.createLinearGradient(0,y-r,0,y+r);
        glint.addColorStop(0,'#ffffff00'); glint.addColorStop(.42,side<0?'#ffbb52':'#aaccff');
        glint.addColorStop(.5,side<0?'#fff3c7':'#f0fbff'); glint.addColorStop(.58,side<0?'#ffbb52':'#aaccff');
        glint.addColorStop(1,'#ffffff00');
        c.fillStyle=glint; c.globalAlpha=fade*(.27+.13*strength);
        c.fillRect(0,y-r,side*spread*.135,2*r);
        c.globalAlpha=fade*(.095+.08*join);
        c.beginPath(); c.ellipse(0,y,spread*(.46+.29*join),r,0,0,Math.PI*2); c.fill();
      }
      const shine=c.createLinearGradient(0,0,0,len);
      shine.addColorStop(0,'#d4e6ff'); shine.addColorStop(.5,'#fffceb'); shine.addColorStop(1,'#ffda99');
      c.globalAlpha=fade*(.59+.26*strength+.1*join); c.lineWidth=Math.max(.84,w*.0017); c.strokeStyle=shine;
      c.beginPath(); c.moveTo(0,0); c.lineTo(0,len); c.stroke();
      c.restore();
    }
    function render() {
      if (dead) return;
      const t=reduced.matches ? 0 : time;
      const frame=alt ? second : first, aspect=frame ? frame.width/frame.height : .75;
      const fx=Math.min(1,aspect*h/w), fy=Math.min(1,w/h/aspect);
      const aperture=.934*p*(1.46-.46*p), dim=.69*ease(p/.24)*(1-ease((p-.66)/.34));
      if (gpu && gpu.gl.isContextLost()) fallback();
      if (gpu) {
        c.clearRect(0,0,w,h);
        const {gl,prog,u}=gpu;
        gl.viewport(0,0,w,h); gl.useProgram(prog);
        gl.uniform1i(u('firstFrame'),0); gl.uniform1i(u('secondFrame'),1); gl.uniform1i(u('pairFrame'),2);
        gl.uniform1i(u('second'),alt ? 1 : 0); gl.uniform2f(u('uSize'),w,h); gl.uniform2f(u('fit'),fx,fy);
        gl.uniform1f(u('progress'),p); gl.uniform1f(u('aperture'),aperture); gl.uniform1f(u('dim'),dim);
        gl.uniform1f(u('clockTime'),t); gpu.draw();
      } else paper(t,frame,fx,fy,aperture,dim);
      if (p>0) filament(t,aperture);
    }
    const getState=()=>({progress:p,energy,phase:p ? 'parallel' : alt ? 'P139' : 'P138',renderBackend:gpu?'webgl2':'canvas2d'});
    function setProgress(v) { if (!dead && Number.isFinite(v)) { p=clamp(v); anim=false; } }
    function triggerAction(name) {
      if (name==='reset') { alt=false; setProgress(0); energy=0; }
      if (name==='toggleRawAlt') { alt=!!media.rawAltImg && !alt; setProgress(0); energy=0; }
      if (name==='reveal') { if (reduced.matches) setProgress(1); else anim=true; }
      if (name==='burst') energy=1;
      report=0;
    }
    function setPointer(x,y,down) {
      if (dead) return;
      focus=clamp(y);
      if (down && !drag) { drag={x,y,start:p,moved:false}; anim=false; }
      if (!drag) return;
      const dx=x-drag.x, dy=y-drag.y;
      if (Math.hypot(dx,dy)>.017) drag.moved=true;
      if (drag.moved) {
        const distance=Math.hypot(dx,dy);
        // 斜向拖动经过 45 度时也保留首段的开合方向，回到起点即回到原进度。
        if (!drag.dir) drag.dir=drag.start===0 ? 1 : (Math.abs(dx)>Math.abs(dy) ? Math.sign(dx) : Math.sign(dy));
        const next=clamp(drag.start+drag.dir*distance*1.57);
        energy=clamp(energy+Math.abs(next-p)*6); setProgress(next);
      }
      if (!down) {
        if (!drag.moved) triggerAction('toggleRawAlt');
        drag=null; report=0;
      }
    }
    function pointer(e) {
      if (e.type==='pointerdown' && id===null && e.button===0) { id=e.pointerId; if (e.isTrusted) canvas.setPointerCapture?.(id); }
      if (id!==e.pointerId) return;
      if (e.type==='pointercancel' || e.type==='lostpointercapture') { id=null; drag=null; return; }
      ui.reportUserActivity();
      const r=canvas.getBoundingClientRect(), down=e.type!=='pointerup';
      setPointer(clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height),down);
      if (!down) id=null;
    }
    const events=['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'];
    canvas.style.touchAction='none'; events.forEach(k=>canvas.addEventListener(k,pointer));
    resize(container.clientWidth,container.clientHeight,Math.min(2,window.devicePixelRatio||1)); render();
    return { resize, setProgress, setPointer, triggerAction, render, getState,
      update(dt) {
        if (dead) return;
        time+=dt; energy*=Math.exp(-dt*2.7);
        if (anim) { p=Math.min(1,p+dt*.9); if (p===1) anim=false; }
        if ((report-=dt)<=0) { report=.08; ui.reportProgress(p,getState()); }
      },
      destroy() {
        if (dead) return;
        dead=true; events.forEach(k=>canvas.removeEventListener(k,pointer)); gpu?.destroy(); stage.destroy();
        if (mask) mask.width=mask.height=1;
        pixels=weights=distances=null;
      }
    };
  }
  window.__CINEMA_V3__.registerScene('S05',{mount});
})();
