(() => {
  'use strict';
  const sat = x => Math.min(1,Math.max(0,x));
  const ease = x => (x=sat(x),x*x*(3-2*x));
  const TAU = Math.PI*2;
  const valid = img => (img?.naturalWidth ?? img?.width)>0;
  // 两张瀑布共用眼位。只在脸外扰动采样，擦痕、雾珠和瀑布水丝另用同一套安全区。
  // 母版两副镜框分别为 x=393..945/y=312..503 与 x=888..1260/y=498..630。
  const faces = [[.422,.401,.216,.372],[.698,.554,.145,.257]];
  const safe = (x,y) => {
    let a=1;
    for (const [cx,cy,rx,ry] of faces) {
      const d=((x-cx)/rx)**2+((y-cy)/ry)**2;
      a=Math.min(a,ease((d-1)/.38));
    }
    return a;
  };
  const fragment = helpers => `#version 300 es
  precision highp float;
  uniform sampler2D uDay, uStar, uMask;
  uniform vec2 uSize;
  uniform float uP,uTime,uMotion;
  out vec4 color;
  ${helpers}
  float guard(vec2 uv,vec4 f){
    vec2 d=(uv-f.xy)/f.zw;
    return smoothstep(1.,1.38,dot(d,d));
  }
  void main(){
    vec2 uv=gl_FragCoord.xy/uSize; uv.y=1.-uv.y;
    float m=texture(uMask,uv).a;
    float clearFace=min(guard(uv,vec4(${faces[0]})),guard(uv,vec4(${faces[1]})));
    float film=4.*m*(1.-m)*clearFace*uMotion;
    float n=0.;
    if(film>.001){
      n=vnoise(uv*vec2(61.,21.)-vec2(0.,uTime*2.9))-.5;
      uv+=film*vec2(.006*n,.004*n);
    }
    vec2 q=coverUV(uv,1.5,1.5);
    vec3 day=texture(uDay,q).rgb, night=texture(uStar,q).rgb;
    vec3 c=mix(day,night,m);
    c+=vec3(.71,.91,1.)*film*(.036+.052*n);
    if(uv.x>.7 && uP>0. && uMotion>0.){
      float cascade=smoothstep(.71,.93,uv.x)*(1.-smoothstep(.54,.81,uv.y));
      float sheen=vnoise(vec2(uv.x*121.-uv.y*27.,uv.y*9.-uTime*1.3));
      c+=vec3(.58,.8,1.)*cascade*sheen*sheen*.078*m*clearFace;
    }
    color=vec4(c,1.);
  }`;
  function mount(container,ctx) {
    const {shaders:S,media,ui}=ctx;
    // 原照只作缺图兜底，不能拿来与星瀑做插值。
    const day=media.rawImg, night=media.artImg;
    const pair=valid(day)&&valid(night);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const mask=document.createElement('canvas'); mask.width=384; mask.height=256;
    const mc=mask.getContext('2d'); mc.scale(384,256);
    let stage=S.createStagePair(container), gpu=null;
    if (location.protocol!=='file:' && media.canUseWebGLTextures && pair) {
      try {
        gpu=S.initQuadGL(stage.glCanvas,fragment(S.GLSL_NOISE));
        if (!gpu || [day,night,mask].some((img,i)=>gpu.uploadTex(img,i)===false)) throw Error();
        const {gl}=gpu;
        for (let unit=0;unit<2;unit++) {
          gl.activeTexture(gl.TEXTURE0+unit); gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        }
      } catch {
        gpu?.destroy(); gpu=null; stage.destroy(); stage=S.createStagePair(container);
      }
    }
    const {glCanvas:base,fxCanvas:surface,glowCanvas}=stage;
    const c=gpu?null:base.getContext('2d'), fx=surface.getContext('2d');
    if (!gpu) {
      stage.enableProceduralGlow(true);
      glowCanvas.style.clipPath='polygon(71% 0,100% 0,100% 81%,87% 74%,87% 37%,79% 23%,71% 20%)';
      glowCanvas.style.maskImage='radial-gradient(ellipse 19% 37% at 97% 31%,black,transparent)';
    }
    let p=0,energy=0,age=0,timer=0,dead=false,dirty=true,animation=null,drag=null,pointer=null;
    const trail=[];
    const drops=Array.from({length:164},(_,i)=>({
      x:S.hash1(i+17), y:S.hash1(i+701), r:1.3+6.7*S.hash1(i+121)**3,
      theta:TAU*S.hash1(i+1317), v:.007+.023*S.hash1(i+801), start:-5,
      period:5.4+3.7*S.hash1(i+401), offset:3.7*S.hash1(i+517)
    })).filter(d=>safe(d.x,d.y)>.05);
    const sparks=Array.from({length:56},(_,i)=>({
      x:.724+S.hash1(613+i)*.261, y:S.hash1(23+i), v:.13+.24*S.hash1(234+i),
      h:12+S.hash1(i+17)*51, warm:i%5===0, t:TAU*S.hash1(i+199)
    }));
    // 用非零绕组的反向内轮廓切掉双人连在一起的保护区；即便粒子越界，端点也画不到镜片上。
    const outside=new Path2D('M0 0 H1536 V1024 H0 Z M275 396 Q280 672 540 798 Q742 860 850 727 Q973 880 1158 830 Q1330 762 1322 532 Q1318 247 975 245 Q950 0 639 -24 Q290 -23 275 396 Z');
    // 镜片与五官所在的整块乳剂一起显色。保护印版只绘一次，两种后端共用同一张湿版。
    const shield=document.createElement('canvas'); shield.width=mask.width; shield.height=mask.height;
    const sc=shield.getContext('2d'); sc.scale(mask.width,mask.height);
    for (const [x,y,rx,ry] of faces) {
      sc.save(); sc.translate(x,y); sc.scale(rx,ry);
      const g=sc.createRadialGradient(0,0,1,0,0,1.3);
      g.addColorStop(0,'#fff'); g.addColorStop(1,'#fff0'); sc.fillStyle=g;
      sc.fillRect(-1.31,-1.31,2.62,2.62); sc.restore();
    }
    const wet=(x,y)=>ease((x-1.02+1.32*p+.12*(y-.5))/.28);
    // 统一擦拭蒙版：背景是有柔边的湿弧，手指留下的透明区逐渐并入主水线。
    function makeMask() {
      mc.clearRect(0,0,1,1);
      if (p>=1) { mc.fillStyle='#fff'; mc.fillRect(0,0,1,1); }
      else if (p>0) {
        const edge=1.16-1.32*p;
        const g=mc.createLinearGradient(edge-.14,.5,edge+.14,.533);
        for (let i=0;i<=8;i++) g.addColorStop(i/8,`rgba(255,255,255,${ease(i/8)})`);
        mc.fillStyle=g; mc.fillRect(0,0,1,1);
        if (trail.length) {
          mc.save(); mc.scale(1/1536,1/1024); mc.clip(outside);
          for (const dot of trail) {
            const life=1-(age-dot.t)/1.15;
            const a=safe(dot.x,dot.y)*ease(life)*ease(p/.075);
            if (a<.01) continue;
            const x=dot.x*1536, y=(dot.y+.055*(1-life)**2)*1024, r=94+36*life;
            const brush=mc.createRadialGradient(x,y,0,x,y,r);
            brush.addColorStop(0,'#fff'); brush.addColorStop(.46,'#ffffffcb'); brush.addColorStop(1,'#ffffff00');
            mc.globalAlpha=a; mc.fillStyle=brush; mc.fillRect(x-r,y-r,r*2,r*2);
          }
          mc.restore();
        }
        mc.save(); mc.globalCompositeOperation='destination-out'; mc.drawImage(shield,0,0,1,1);
        mc.globalCompositeOperation='lighter'; mc.globalAlpha=ease((p-.245)/.47);
        mc.drawImage(shield,0,0,1,1); mc.restore();
      }
      if (gpu) {
        const gl=gpu.gl;
        gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,mask);
      }
    }
    function drawGL() {
      const {gl,prog,u}=gpu;
      gl.useProgram(prog); gl.uniform2f(u('uSize'),base.width,base.height);
      gl.uniform1i(u('uDay'),0); gl.uniform1i(u('uStar'),1); gl.uniform1i(u('uMask'),2);
      gl.uniform1f(u('uTime'),age); gl.uniform1f(u('uP'),p); gl.uniform1f(u('uMotion'),reduced.matches?0:1);
      gpu.draw();
    }
    function drawCanvas() {
      c.clearRect(0,0,1536,1024);
      if (!valid(day)) {
        c.fillStyle='#151418'; c.fillRect(0,0,1536,1024);
        const alternate=media.rawAltImg;
        if (valid(alternate)) {
          const scale=Math.min(1536/alternate.naturalWidth,1024/alternate.naturalHeight);
          const w=alternate.naturalWidth*scale,h=alternate.naturalHeight*scale;
          c.drawImage(alternate,(1536-w)/2,(1024-h)/2,w,h);
        }
        return;
      }
      if (pair && p>0) {
        c.drawImage(night,0,0,1536,1024);
        if (p===1) return;
        c.globalCompositeOperation='destination-in'; c.drawImage(mask,0,0,1536,1024);
        c.globalCompositeOperation='destination-over';
      }
      c.drawImage(day,0,0,1536,1024); c.globalCompositeOperation='source-over';
    }
    function humidity() {
      if (p===1) return;
      // 透明镜面上的薄雾与水珠：下缘折光、上缘高光、滑落时留下渐隐细尾。
      const fog=fx.createRadialGradient(1526,402,0,1526,402,538);
      fog.addColorStop(0,'#ecfaff28'); fog.addColorStop(1,'#ecfaff00');
      fx.globalAlpha=(1-p)**2; fx.fillStyle=fog; fx.fillRect(965,0,571,965);
      for (const d of drops) {
        const t=reduced.matches?0:age;
        // 达到临界滴重后先拉长，脱钉、加速，最后只留水迹。拖擦可提前触发。
        const held=age-d.start, cycle=(t+d.offset)%d.period;
        const elapsed=reduced.matches?5:held<3.1?held:d.r>5.1?cycle:5;
        const slip=sat(elapsed/1.42), fall=slip*slip*(.22+.78*slip);
        const y=(d.y+d.v*t*(d.r>5?.51:.04))%1+(slip<1?.235*fall:0);
        const x=d.x+.0022*Math.sin(14*y+d.theta)+.002*fall*Math.cos(23*y), r=d.r;
        const a=safe(x,y)*(1-wet(x,y))*ease((1-y)*18)*ease(y*32)
          *(slip<1?1-ease((slip-.46)/.54):ease((elapsed-1.42)/1.65));
        if (a<.01) continue;
        const u=x*1536,v=y*1024;
        fx.save(); fx.translate(u,v); fx.globalAlpha=a;
        if (slip<1) {
          const length=2+fall*115, film=fx.createLinearGradient(0,-length,0,0);
          film.addColorStop(0,'#deefff00'); film.addColorStop(1,'#f2fbff62');
          fx.fillStyle=film; fx.beginPath(); fx.moveTo(-.42*r,0);
          fx.quadraticCurveTo(-2,-.4*length,1,-length); fx.quadraticCurveTo(1,-.4*length,.45*r,0); fx.fill();
        }
        fx.scale(r,r*(1.03+.1*Math.cos(d.theta)+(slip<1?.55*slip:0)));
        fx.beginPath(); fx.arc(0,0,1,0,TAU);
        if (r>4 && valid(day) && location.protocol!=='file:') {
          fx.save(); fx.clip(); fx.scale(-1,-1); fx.globalAlpha=a*.47;
          const w=r*3.4, sx=(u-w/2)*day.naturalWidth/1536, sy=(v-w/2)*day.naturalHeight/1024;
          fx.drawImage(day,sx,sy,w*day.naturalWidth/1536,w*day.naturalHeight/1024,-1,-1,2,2); fx.restore();
        } else if (r>4) {
          // 离线不把跨源原图写入透明特效层，按木墙和白瀑两侧的环境色模拟倒像。
          const lens=fx.createLinearGradient(0,-1,0,1);
          lens.addColorStop(0,'#17202f4e'); lens.addColorStop(.53,'#fff0');
          lens.addColorStop(1,x<.5?'#ffe4b8bb':'#d8faffbb'); fx.fillStyle=lens; fx.fill();
        }
        fx.fillStyle='#45617a18'; fx.fill();
        fx.lineWidth=.17; fx.strokeStyle='#283e5038'; fx.stroke();
        fx.beginPath(); fx.arc(0,0,.79,.42,2.48); fx.strokeStyle='#f5ffffa3'; fx.stroke();
        fx.fillStyle='#ffffffe6'; fx.beginPath(); fx.ellipse(-.3,-.4,.24,.14,-.58,0,TAU); fx.fill(); fx.restore();
      }
    }
    function waterfall() {
      if (!pair || p<=0 || reduced.matches) return;
      fx.globalCompositeOperation='lighter';
      for (const s of sparks) {
        const t=(s.y+age*s.v)%1, y=.135+.621*t;
        const x=s.x+.144*t-.055*t*t+.004*Math.sin(t*7+s.t);
        const fade=wet(x,y)*safe(x,y)*Math.sin(t*Math.PI);
        if (fade<=.01 || x>1.01) continue;
        const u=x*1536,v=y*1024;
        fx.globalAlpha=fade*(.27+.17*Math.cos(age*3+s.t)); fx.lineWidth=1.45;
        fx.strokeStyle=fx.fillStyle=s.warm?'#ffdb96':'#a9e5ff';
        const len=s.h*(.44+.8*t), tilt=.34-.25*t;
        fx.beginPath(); fx.moveTo(u-tilt*len,v-len); fx.quadraticCurveTo(u-.31*tilt*len,v-len*.43,u,v); fx.stroke();
        fx.beginPath(); fx.arc(u,v,s.warm?2:1.4,0,TAU); fx.fill();
      }
    }
    function render() {
      if (dead || (!dirty && reduced.matches)) return;
      if (dirty) makeMask();
      if (gpu) { if (dirty || p>0) drawGL(); } else if (dirty) drawCanvas();
      fx.clearRect(0,0,1536,1024); fx.save(); fx.clip(outside); humidity(); waterfall(); fx.restore();
      if (!gpu) {
        const a=pair&&!reduced.matches?.48*ease(p/.38):0;
        glowCanvas.style.visibility=a?'visible':'hidden';
        if (a) stage.renderProceduralGlow(age,a,.94,.39,[.72,.88,1],[.99,.87,.64]);
      }
      dirty=false;
    }
    function resize(w,h,dpr=window.devicePixelRatio) {
      const scale=Math.min(2,Math.max(1,dpr||1));
      for (const el of [base,surface]) {
        el.width=Math.max(1,Math.round(w*scale)); el.height=Math.max(1,Math.round(h*scale));
      }
      for (const layer of [fx,c]) layer?.setTransform(base.width/1536,0,0,base.height/1024,0,0);
      dirty=true;
    }
    function getState() { return {progress:p,energy,phase:p===1?'星瀑':p?'拭雾':'激流',renderBackend:gpu?'webgl2':'canvas2d'}; }
    function commit(v) {
      if (v===p) return;
      energy=sat(energy+Math.abs(v-p)*8); p=v; dirty=true;
    }
    function setProgress(v) {
      if (!Number.isFinite(v)) return;
      animation=null;
      if (trail.length) { trail.length=0; dirty=true; }
      commit(sat(v));
    }
    function triggerAction(name) {
      if (name==='reset') { setProgress(0); for (const d of drops) d.start=-5; return; }
      const reveal=['starfall','fullWipe','reveal','burst'].includes(name);
      if (!reveal && name!=='rapids' && name!=='reFog') return;
      const to=+reveal;
      if (to===p || reduced.matches) { setProgress(to); return; }
      animation={from:p,to,t:0,duration:.38+Math.abs(to-p)*(name==='fullWipe'||name==='burst'?.57:1.72)};
    }
    function setPointer(x,y,pressed) {
      if (!pressed) { drag=null; return; }
      ui.reportUserActivity(); animation=null;
      x=sat(x); y=sat(y);
      if (!drag) { drag={x,y,px:x,py:y,p,dx:0,dy:0}; return; }
      const dx=x-drag.x,dy=(y-drag.y)/1.5, dist=Math.hypot(dx,dy);
      if (!(drag.dx || drag.dy)) {
        if (dist<.008) return;
        // 起手可向任一方向擦，回划沿原路退回；已展开时从星瀑擦回白天。
        const sign=drag.p>.97?-1:1;
        drag.dx=sign*dx/dist; drag.dy=sign*dy/dist;
      }
      commit(sat(drag.p+1.68*(dx*drag.dx+dy*drag.dy)));
      if (!reduced.matches && Math.hypot(x-drag.px,y-drag.py)>.014) {
        if (trail.length>=22) trail.shift(); trail.push({x,y,t:age});
        drag.px=x; drag.py=y; dirty=true;
        for (const d of drops) {
          const v=(d.y+d.v*age*(d.r>5?.51:.04))%1;
          if ((1.5*(x-d.x))**2+(v-y)**2<.014 && age-d.start>1.4) d.start=age;
        }
      }
    }
    const events=new AbortController(), opts={signal:events.signal};
    function move(e) {
      if (pointer!==e.pointerId) return;
      const r=surface.getBoundingClientRect();
      setPointer((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height,true);
    }
    surface.addEventListener('pointerdown',e=>{
      if (pointer!==null || e.button!==0) return;
      pointer=e.pointerId; if (e.isTrusted) surface.setPointerCapture(pointer); move(e);
    },opts);
    surface.addEventListener('pointermove',move,opts);
    for (const type of ['pointerup','pointercancel','lostpointercapture']) surface.addEventListener(type,e=>{
      if (pointer===e.pointerId) {pointer=null; drag=null;}
    },opts);
    function update(dt) {
      if (dead) return;
      if (!reduced.matches) age+=dt;
      energy*=Math.exp(-7*dt);
      if (animation) {
        const a=animation,t=(a.t+=dt)/a.duration;
        commit(t>=1?a.to:a.from+(a.to-a.from)*ease(t)); if (t>=1) animation=null;
      }
      if (trail.length) {
        if (reduced.matches) trail.length=0;
        dirty=true;
        while (trail.length && age-trail[0].t>1.15) trail.shift();
      }
      if ((timer-=dt)<=0) {ui.reportProgress(p,getState()); timer=.08;}
    }
    function destroy() {
      if (dead) return;
      dead=true; events.abort();
      if (pointer!==null && surface.hasPointerCapture(pointer)) surface.releasePointerCapture(pointer);
      gpu?.destroy(); stage.destroy(); shield.width=shield.height=mask.width=mask.height=1; trail.length=0; animation=drag=null;
    }
    resize(container.clientWidth,container.clientHeight); render();
    return {setProgress,setPointer,triggerAction,resize,update,render,getState,destroy};
  }
  window.__CINEMA_V3__.registerScene('S04',{mount});
})();
