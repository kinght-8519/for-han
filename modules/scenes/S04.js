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
      // 沿湿版的真实法线折光，手指转弯时高光换边。
      vec2 px=1./vec2(textureSize(uMask,0));
      vec2 slope=vec2(texture(uMask,uv+vec2(px.x,0.)).a-texture(uMask,uv-vec2(px.x,0.)).a,
                      texture(uMask,uv+vec2(0.,px.y)).a-texture(uMask,uv-vec2(0.,px.y)).a);
      uv+=film*(vec2(.005*n,.004*n)+clamp(slope*vec2(.034,.051),-.009,.009));
    }
    vec2 q=coverUV(uv,1.5,1.5);
    vec3 day=texture(uDay,q).rgb, night=texture(uStar,q).rgb;
    vec3 c=mix(day,night,m);
    c+=vec3(.71,.91,1.)*film*(.036+.052*n);
    if(uv.x>.7 && uP>0. && uMotion>0.){
      float v=uv.y-.145;
      float path=uv.x-.79-v*(.33-.22*v);
      float cascade=(1.-smoothstep(.035,.108,abs(path)))*smoothstep(0.,.055,v)*(1.-smoothstep(.44,.62,v));
      float sheen=vnoise(vec2(path*146.,v*9.-uTime*1.55));
      vec2 sky=vec2(.87+path*.68+.013*sheen,.07-.043*v+.016*(sheen-.5));
      vec3 silver=texture(uStar,sky).rgb*vec3(.61,.8,.96)+vec3(.17,.28,.31);
      c+=silver*cascade*sheen*sheen*(.10*m+.17*film)*clearFace;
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
    // 用同一湿版冲掉薄雾，擦过的区域在离线端也能看见积水的亮边。
    const veil=document.createElement('canvas'); veil.width=mask.width; veil.height=mask.height;
    const vc=veil.getContext('2d');
    function condense() {
      const {width:w,height:h}=veil;
      vc.clearRect(0,0,w,h);
      if (!p || p===1 || reduced.matches) return;
      vc.save();
      const haze=vc.createRadialGradient(w*.93,h*.35,0,w*.93,h*.35,w*.97);
      haze.addColorStop(0,'#e7f7ff26'); haze.addColorStop(1,'#cedeec08');
      vc.fillStyle=haze; vc.fillRect(0,0,w,h);
      vc.globalAlpha=.36; vc.drawImage(mask,1,2);
      vc.globalAlpha=1; vc.globalCompositeOperation='destination-out'; vc.drawImage(mask,0,0);
      vc.globalCompositeOperation='source-in'; vc.fillStyle='#d3edff'; vc.fillRect(0,0,w,h); vc.restore();
    }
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
      condense();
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
      if (!p || p===1 || reduced.matches) return;
      const fog=ease(p/.065)*(1-ease((p-.8)/.2));
      fx.globalAlpha=fog; fx.drawImage(veil,0,0,1536,1024);
      // 指腹推开的水沿轨迹两侧聚成小珠，短暂停驻后沿重力方向下移。
      for (const d of trail) {
        const life=sat((age-d.t)/1.15), slip=sat((life-.18)/.82);
        const u=d.x*1536+d.nx, v=d.y*1024+d.ny+slip*slip*(24+d.r*11);
        const a=fog*safe(u/1536,v/1024)*(1-ease((life-.42)/.58))*ease(life*12);
        if (a<.01) continue;
        fx.save(); fx.translate(u,v); fx.globalAlpha=a;
        fx.lineWidth=d.r*.68; fx.strokeStyle='#e6f8ff45';
        fx.beginPath(); fx.moveTo(0,0); fx.quadraticCurveTo(-1,-5*slip,0,-30*slip*slip); fx.stroke();
        fx.scale(d.r,d.r*(1+.56*slip)); fx.beginPath(); fx.arc(0,0,1,0,TAU);
        fx.fillStyle='#23445a54'; fx.fill(); fx.lineWidth=.29;
        fx.beginPath(); fx.arc(0,0,.84,.49,2.76); fx.strokeStyle='#cff4ffcd'; fx.stroke();
        fx.fillStyle='#fff'; fx.beginPath(); fx.ellipse(-.28,-.43,.31,.17,-.62,0,TAU); fx.fill(); fx.restore();
      }
      for (const d of drops) {
        const t=reduced.matches?0:age;
        // 达到临界滴重后先拉长，脱钉、加速，最后只留水迹。拖擦可提前触发。
        const held=age-d.start, cycle=(t+d.offset)%d.period;
        const elapsed=reduced.matches?5:held<3.1?held:d.r>5.1?cycle:5;
        const slip=sat(elapsed/1.42), fall=slip*slip*(.22+.78*slip);
        const y=(d.y+d.v*t*(d.r>5?.51:.04))%1+(slip<1?.104*fall:0);
        const x=d.x+.0022*Math.sin(14*y+d.theta)+.002*fall*Math.cos(23*y), r=d.r;
        const a=fog*safe(x,y)*(1-wet(x,y))*ease((1-y)*18)*ease(y*32)
          *(slip<1?1-ease((slip-.46)/.54):ease((elapsed-1.42)/1.65));
        if (a<.01) continue;
        const u=x*1536,v=y*1024;
        fx.save(); fx.translate(u,v); fx.globalAlpha=a;
        if (slip<1) {
          const length=2+fall*68, film=fx.createLinearGradient(0,-length,0,0);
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
      // 银蓝倒影沿右侧瀑帘弧线下行，底部入水时收窄淡出。
      fx.globalCompositeOperation='screen';
      for (let i=0;i<9;i++) {
        const s=sparks[i], x=1168+141*(s.x-.724)/.261, y=130+(x-1168)*.44;
        const z=(age*s.v*.57+s.y)%1;
        const a=wet((x+126*z)/1536,(y+537*z)/1024)*Math.sin(Math.PI*z);
        if (a<.01) continue;
        const cy=y+z*537, glint=fx.createLinearGradient(0,cy-141,0,cy+141);
        glint.addColorStop(0,'#619fff00'); glint.addColorStop(.55,'#bce5ff'); glint.addColorStop(1,'#accdff00');
        fx.beginPath(); fx.moveTo(x,y); fx.bezierCurveTo(x+53,y+98,x+117,y+248,x+128,y+531);
        fx.strokeStyle=glint; fx.globalAlpha=.095*a; fx.lineWidth=12+s.h*.33; fx.stroke();
        fx.globalAlpha=.27*a; fx.lineWidth=2.5; fx.stroke();
      }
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
      if (dead || (!dirty && (!p || reduced.matches))) return;
      if (dirty) makeMask();
      if (gpu) { if (dirty || p>0) drawGL(); } else if (dirty) drawCanvas();
      fx.clearRect(0,0,1536,1024);
      if (p && pair) { fx.save(); fx.clip(outside); humidity(); waterfall(); fx.restore(); }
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
        // 快速划动时补齐相邻湿印，固定上限以免高采样率触屏积压笔触。
        const vx=(x-drag.px)*1536,vy=(y-drag.py)*1024,len=Math.hypot(vx,vy);
        const steps=Math.ceil(len/49);
        for (let i=1;i<=steps;i++) {
          const tx=drag.px+(x-drag.px)*i/steps, ty=drag.py+(y-drag.py)*i/steps;
          const seed=S.hash1(Math.floor(1536*tx)+Math.floor(1024*ty)*19);
          const offset=(seed<.5?-1:1)*(69+38*S.hash1(41+seed));
          if (trail.length>=28) trail.shift();
          trail.push({x:tx,y:ty,t:age,nx:-vy/len*offset,ny:vx/len*offset,r:2.2+3.2*seed});
        }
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
      gpu?.destroy(); stage.destroy(); shield.width=shield.height=mask.width=mask.height=veil.width=veil.height=1; trail.length=0; animation=drag=null;
    }
    resize(container.clientWidth,container.clientHeight); render();
    return {setProgress,setPointer,triggerAction,resize,update,render,getState,destroy};
  }
  window.__CINEMA_V3__.registerScene('S04',{mount});
})();
