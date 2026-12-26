(() => {
  'use strict';
  const TAU = 2*Math.PI;
  const clamp = n => Math.max(0,Math.min(1,+n||0));
  const smooth = n => (n=clamp(n),n*n*(3-2*n));
  // 肩带在成图里由 (590,735) 延伸到 (917,1536)，斜切沿同一方向。
  const slope = .61;
  // 背带左边沿着肩头稍微弯曲；扣环比织带再宽一点。
  function strap(y) {
    const d=Math.max(0,1536*y-753);
    return y<.49 ? .539+slope*(y-.49) : (552+.414*d-.00012*d*d-11*Math.exp(-((d-180)**2)/2200))/1024;
  }
  const fragment = noise => `#version 300 es
    precision highp float;
    uniform sampler2D uRaw, uArt;
    uniform vec2 uSize;
    uniform float uAspect, uTime, uP, uWind;
    out vec4 fragColor;
    ${noise}
    void main() {
      vec2 uv=vec2(gl_FragCoord.x/uSize.x,1.-gl_FragCoord.y/uSize.y);
      vec2 st=coverUV(uv,uSize.x/uSize.y,uAspect);
      vec3 raw=texture(uRaw,st).rgb;
      if(uP<=0.) {fragColor=vec4(raw,1.);return;}
      float y=uv.y;
      float wind=sin(y*13.+uTime*1.8)+.35*sin(y*27.-uTime*2.1);
      // 披在左肩的格纹下摆随风浮起，眼镜、手部和肩带锚定。
      float cloth=(1.-smoothstep(.03,.405,uv.x))*smoothstep(.47,.62,y)*(1.-smoothstep(.78,.955,y));
      vec2 fold=vec2(.0024*sin(uv.x*11.+uTime*2.),.0039*wind)*cloth*uWind;
      vec3 art=texture(uArt,st+fold).rgb;
      if(uP>=1.) {fragColor=vec4(art,1.);return;}
      float cut=1.67*uP-.64;
      float d=uv.x-.61*y-cut-.009*uWind*wind;
      float girl=1.-smoothstep(.90,1.22,length((uv-vec2(.458,.38))/vec2(.214,.151)));
      float boy=1.-smoothstep(.87,1.33,length((uv-vec2(.954,.37))/vec2(.238,.232)));
      d=mix(d,.204-cut,girl); d=mix(d,.746-cut,boy);
      float face=max(girl,boy);
      float width=.0028+.067*face;
      vec3 col=mix(art,raw,smoothstep(-width,width,d));
      float light=(1.-face)*smoothstep(0.,.095,uP)*(1.-smoothstep(.9,1.,uP));
      col*=1.-.19*light*exp(-abs(d-.008)*70.);
      col+=vec3(1.,.61,.258)*light*(.46*exp(-abs(d)*286.)+.16*exp(-abs(d+.015)*27.));
      fragColor=vec4(col,1.);
    }`;

  function mount(container,ctx) {
    const {shaders:S,media,ui} = ctx;
    const stage = S.createStagePair(container);
    const {glCanvas:base,fxCanvas:canvas,glowCanvas:glow} = stage;
    const c = canvas.getContext('2d'), raw = document.createElement('canvas');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const img = media.rawImg, art = media.artImg?.naturalWidth ? media.artImg : raw;
    raw.width = art.naturalWidth || 1024; raw.height = art.naturalHeight || 1536;
    const back = raw.getContext('2d'), iw = raw.width, ih = raw.height;
    back.fillStyle = '#211a12'; back.fillRect(0,0,iw,ih);
    if (img?.naturalWidth) {
      const k = Math.min(iw/img.naturalWidth,ih/img.naturalHeight);
      back.save(); back.filter = 'blur(32px)'; back.globalAlpha = .55;
      S.drawCover(back,img,iw,ih,1.13); back.restore();
      back.drawImage(img,(iw-k*img.naturalWidth)/2,(ih-k*img.naturalHeight)/2,k*img.naturalWidth,k*img.naturalHeight);
    }
    const leaves = Array.from({length:8},(_,i)=>[S.hash1(i+8),S.hash1(i+20),S.hash1(i+160)]);
    const flecks = Array.from({length:19},(_,i)=>[S.hash1(i+110),S.hash1(i+184),S.hash1(i+202)]);
    const lights = Array.from({length:24},(_,i)=>[S.hash1(i+41),S.hash1(i+75),S.hash1(i+109)]);
    let w = 1, h = 1, p = 0, target = 0, gust = 0, clock = 0, reportAt = 0, travel = 0;
    let dead = false, gpu = null, active = null, startX = 0, startY = 0, dragged = false, pressed = false;
    let matte, field, softness, pixels;
    function fallback() {
      gpu?.destroy(); gpu = null; base.style.display = 'none';
      stage.enableProceduralGlow(true);
      if (glow) glow.style.maskImage = 'linear-gradient(105deg,#000 12%,transparent 34%,transparent)';
      matte = document.createElement('canvas'); matte.width = 324; matte.height = 486;
      pixels = matte.getContext('2d').createImageData(matte.width,matte.height);
      const n = matte.width*matte.height;
      field = new Float32Array(n); softness = new Float32Array(n);
      // 预计算面部软遮罩，斜切经过眼睛时整张脸一起换光。
      for (let i=0;i<n;i++) {
        const x = (i%matte.width+.5)/matte.width, y = (Math.floor(i/matte.width)+.5)/matte.height;
        const girl = 1-smooth((Math.hypot((x-.458)/.214,(y-.38)/.151)-.90)/.32);
        const boy = 1-smooth((Math.hypot((x-.954)/.238,(y-.37)/.232)-.87)/.46);
        const d = (x-slope*y)*(1-girl)+girl*.204;
        field[i] = d*(1-boy)+boy*.746; softness[i] = 1/(.0056+.134*Math.max(girl,boy));
      }
    }
    if (location.protocol!=='file:' && media.canUseWebGLTextures && art!==raw && img?.naturalWidth) {
      try {
        gpu = S.initQuadGL(base,fragment(S.GLSL_NOISE));
        if (gpu && (!gpu.uploadTex(raw,0) || !gpu.uploadTex(art,1))) { gpu.destroy(); gpu = null; }
      } catch { gpu?.destroy(); gpu = null; }
    }
    if (!gpu) fallback();
    function resize(width,height,dpr=1) {
      w = Math.max(1,width); h = Math.max(1,height);
      for (const el of [base,canvas,glow]) if (el) {
        el.width = Math.max(1,Math.round(w*dpr)); el.height = Math.max(1,Math.round(h*dpr));
        el.style.width = '100%'; el.style.height = '100%';
      }
      c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      if (gpu) gpu.gl.viewport(0,0,base.width,base.height);
    }
    const wind = () => still?0:.43+.105*Math.sin(clock*1.42)+.47*gust;
    const cut = y => 1.67*p-.64+slope*y+.009*wind()*(Math.sin(y*13+clock*1.8)+.35*Math.sin(y*27-clock*2.1));
    // 一阵风沿肩带从肩头传到衣摆，波峰经过金属扣时也带动扣上的反光。
    const gustAt = y => (.5+.5*Math.cos(travel*2.03-8.7*(y-.49)))**4;
    function getState() {
      return {progress:p,energy:clamp(.61*gust+.23*Math.sin(p*Math.PI)),charge:0,
        phase:p===0?'raw':p===1?'sunset':'wind',renderBackend:gpu?'webgl2':'canvas2d'};
    }
    function report(force=false) {
      if (dead || (!force && clock<reportAt)) return;
      reportAt = clock+.08; ui.reportProgress(p,getState());
    }
    function setProgress(value) {
      if (dead) return;
      const next = clamp(value);
      gust = next ? Math.max(gust,clamp(Math.abs(next-p)*24)) : 0;
      p = target = next; report(!p || p===1);
    }
    function triggerAction(name) {
      if (name==='reset') setProgress(0);
      if (name==='reveal' || name==='burst') target = 1;
    }
    function setPointer(x,y,down) {
      if (dead) return;
      x = clamp(x); y = clamp(y);
      if (down===true && !pressed) {
        pressed = true; dragged = false; startX = x; startY = y;
      }
      if (!pressed) return;
      if (Math.hypot((x-startX)*w,(y-startY)*h)>4) dragged = true;
      if (dragged) target = clamp((x-.046+.52*(startY-y))/.908);
      if (down===false) {
        pressed = false;
        if (!dragged) target = p>.99?0:1;
        else if (target>.92) target = 1;
        else if (target<.08) target = 0;
      }
    }
    function pointer(e) {
      if (e.type==='pointerdown') {
        if (e.button!==0 || active!==null) return;
        active = e.pointerId;
        if (e.isTrusted) { try { canvas.setPointerCapture?.(active); } catch {} }
      }
      if (e.pointerId!==active) return;
      if (e.type==='pointercancel' || e.type==='lostpointercapture') { active = null; pressed = false; return; }
      const b = canvas.getBoundingClientRect(), down = e.type!=='pointerup';
      if (down) ui.reportUserActivity();
      setPointer((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height,down);
      if (!down) active = null;
    }
    const events = ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'];
    canvas.style.touchAction = 'none'; for (const k of events) canvas.addEventListener(k,pointer);
    function update(dt) {
      if (dead) return;
      clock += dt;
      const old = p;
      p += (target-p)*(still?1:1-Math.exp(-dt*(pressed?17:4.8)));
      if (Math.abs(target-p)<.001) p = target;
      gust = Math.max(gust*Math.exp(-dt*2.7),clamp(Math.abs(p-old)*24));
      if (!still && p) travel+=dt*(1+.61*gust);
      report(p!==old && (!p || p===1));
    }
    function cloth() {
      if (!p) { c.drawImage(raw,0,0,w,h); return; }
      c.drawImage(art,0,0,w,h);
      if (!still) {
        // 局部窄条只落在披风边缘，避免手、肩和眼镜产生形变。
        const bottom = Math.floor(h*.845), width = Math.max(1,Math.round(w*.205));
        for (let y=Math.floor(h*.503);y<bottom;y+=3) {
          const v = y/h, wave = Math.sin(v*13+clock*1.8)+.35*Math.sin(v*27-clock*2.1);
          const dy = wind()*h*.0039*wave*smooth((v-.503)/.13)*smooth((.845-v)/.12);
          c.drawImage(art,0,(y+dy)*ih/h,width*iw/w,3.5*ih/h,0,y,width,3.5);
        }
      }
      if (p===1) return;
      for (let j=0,i=0;j<matte.height;j++) {
        const y = (j+.5)/matte.height, edge = cut(y)-slope*y;
        for (let k=0;k<matte.width;k++,i++) pixels.data[4*i+3] = 255*smooth(.5+(edge-field[i])*softness[i]);
      }
      matte.getContext('2d').putImageData(pixels,0,0);
      c.save(); c.globalCompositeOperation = 'destination-in'; c.drawImage(matte,0,0,w,h);
      c.globalCompositeOperation = 'destination-over'; c.drawImage(raw,0,0,w,h); c.restore();
    }
    function leaf(x,y,r,angle,turn,alpha) {
      c.save(); c.globalAlpha = alpha; c.translate(x,y); c.rotate(angle); c.scale(r,r*turn);
      c.fillStyle = '#df8c2c'; c.beginPath(); c.moveTo(-1,0); c.quadraticCurveTo(.06,-.86,1,0);
      c.quadraticCurveTo(-.15,.76,-1,0); c.fill();
      c.fillStyle = '#ffdc76'; c.beginPath(); c.moveTo(-1,0); c.quadraticCurveTo(.06,-.86,1,0);
      c.quadraticCurveTo(-.2,.14,-1,0); c.fill();
      c.beginPath(); c.moveTo(-1.35,-.11); c.quadraticCurveTo(-.53,.15,.77,0);
      c.lineWidth = .072; c.strokeStyle = '#fff1ac'; c.stroke(); c.restore();
    }
    function buckle() {
      // 斜切抵达肩带时，沿金属扣的两条棱反出一缕夕照。
      if (p<=.57 || still) return;
      const q = smooth((p-.57)/.068), shimmer = .5+.5*Math.sin(travel*2.03-1.02);
      c.save(); c.scale(w/1024,h/1536); c.globalCompositeOperation='screen';
      c.translate(625,935); c.rotate(-.411);
      const glint = c.createLinearGradient(0,0,112,0), center = .15+.7*shimmer;
      glint.addColorStop(0,'#ffa63100'); glint.addColorStop(center-.125,'#ffac4c55');
      glint.addColorStop(center,'#fff5ca'); glint.addColorStop(center+.125,'#ffaa3955'); glint.addColorStop(1,'#ffc36900');
      c.fillStyle=glint; c.globalAlpha=q*(.29+.29*gust+.35*gustAt(.596));
      c.fillRect(0,-1,111,2); c.fillRect(2,18,109,1.5);
      c.globalAlpha*=.21; c.fillRect(0,-4,111,10); c.restore();
    }
    function dapples() {
      // 偏斜的叶隙投影贴在衣料上，短阴影追在暖光之后，边缘隐入织带。
      for (const [a,b,z] of flecks) {
        const origin=.57+.34*b, u=(a+travel*(.18+.096*z))%1;
        const wave=gustAt(origin), v=origin+.081*u+.012*Math.sin(u*8+TAU*b);
        const x=strap(v)+.05-.57*u, r=(.022+z*.047)*w;
        const light=smooth(u/.2)*smooth((1-u)/.37)*(.38+.62*wave)*smooth((p-.17)/.39);
        if (light<.002 || x>cut(v)+.08) continue;
        c.save(); c.translate(x*w,v*h); c.rotate(-.31+.24*Math.sin(11*u+TAU*z)); c.scale(1,.28+.16*b);
        const shade=c.createRadialGradient(0,0,0,0,0,r);
        shade.addColorStop(0,'#431e12ac'); shade.addColorStop(.53,'#552c1e62'); shade.addColorStop(1,'#672f1a00');
        c.globalCompositeOperation='source-over'; c.globalAlpha=.23*light; c.fillStyle=shade;
        c.fillRect(-r,-r,2*r,2*r);
        c.translate(-.68*r,-.32*r);
        const glint=c.createRadialGradient(0,0,0,0,0,r);
        glint.addColorStop(0,'#ffe7ac'); glint.addColorStop(.41,'#ffc265bb'); glint.addColorStop(1,'#ff962700');
        c.globalCompositeOperation='screen'; c.globalAlpha=light*(.26+.14*gust); c.fillStyle=glint;
        c.fillRect(-r,-r,2*r,2*r); c.restore();
      }
    }
    function breeze() {
      buckle(); c.save();
      for (const [x,y,a,b] of [[.458,.38,.243,.174],[.954,.37,.274,.272],[.464,.556,.12,.057]]) {
        c.beginPath(); c.rect(0,0,w,h); c.ellipse(x*w,y*h,a*w,b*h,0,0,TAU); c.clip('evenodd');
      }
      if (!gpu && p<1) {
        c.beginPath();
        for (let i=0;i<=96;i++) c.lineTo(cut(i/96)*w,h*i/96);
        c.strokeStyle = '#ffad4d39'; c.lineWidth = .016*w; c.stroke();
        c.strokeStyle = '#ffebbbad'; c.lineWidth = Math.max(.68,.0024*w); c.stroke();
      }
      if (still) { c.restore(); return; }
      // 把叶片与逆光风线裁到已揭开的左侧，起风处藏在背带下面。
      c.beginPath(); c.moveTo(0,0);
      for (let i=0;i<=60;i++) {
        const y = i/60; c.lineTo(Math.min(cut(y),strap(y))*w,h*y);
      }
      c.lineTo(0,h); c.closePath(); c.clip();
      c.globalCompositeOperation = 'screen';
      for (const [a,b,z] of lights) {
        const x = (.23*a+.014*Math.cos(7*b+clock*.85))*w, y = (.19+.219*b+.009*Math.sin(clock+9*a))*h;
        const r = (.004+.025*z*z)*w, g = c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,'#fff2c2'); g.addColorStop(.52,'#ffd2709e'); g.addColorStop(1,'#fbaa3400');
        c.globalAlpha = (.15+.105*Math.sin(clock*1.8+a*11))*smooth(p/.32);
        c.fillStyle = g; c.fillRect(x-r,y-r,2*r,2*r);
      }
      dapples();
      for (const [a,b,z] of leaves) {
        const u=(a+travel*(.139+z*.076))%1, origin=.612+.254*b, wave=gustAt(origin);
        const strength=smooth(u/.15)*smooth((1-u)/.22)*(.74+.26*wave);
        const x=(strap(origin)+.048-(strap(origin)+.17)*u)*w;
        const y=(origin+.109*u+(.016+.012*gust)*Math.sin(7*u+TAU*z))*h;
        const reach=w*(.13+.078*wave+.044*gust);
        const ray = c.createLinearGradient(x,0,x+reach,0);
        ray.addColorStop(0,'#ffe1a100'); ray.addColorStop(.36,'#ffe1a1'); ray.addColorStop(1,'#ffe1a100');
        c.globalAlpha = strength*(.24+.24*gust+.15*wave); c.strokeStyle = ray; c.lineWidth = Math.max(.55,.0016*w);
        c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(x+reach*.53,y-(.023+.015*wave)*h,x+reach,y-.037*h); c.stroke();
        c.globalCompositeOperation = 'source-over';
        leaf(x,y,w*(.009+.014*z),-.24+.52*Math.sin(u*11+z*TAU),.69+.52*Math.sin(15*u+a*TAU),strength*.79);
        c.globalCompositeOperation = 'screen';
      }
      c.restore();
    }
    function render() {
      if (dead) return;
      c.clearRect(0,0,w,h);
      if (gpu?.gl.isContextLost()) fallback();
      if (gpu) {
        const {gl,prog,u} = gpu; gl.useProgram(prog);
        gl.uniform1i(u('uRaw'),0); gl.uniform1i(u('uArt'),1);
        gl.uniform2f(u('uSize'),base.width,base.height); gl.uniform1f(u('uAspect'),iw/ih);
        gl.uniform1f(u('uWind'),wind()); gl.uniform1f(u('uTime'),clock); gl.uniform1f(u('uP'),p); gpu.draw();
      } else {
        cloth(); stage.renderProceduralGlow(clock,still?0:.205*p,.176,.195,[1,.63,.21],[1,.87,.47]);
      }
      if (p>0) breeze();
    }
    function destroy() {
      if (dead) return;
      dead = true;
      for (const k of events) canvas.removeEventListener(k,pointer);
      gpu?.destroy(); gpu = null; stage.destroy(); raw.width = raw.height = 1;
      if (matte) matte.width = matte.height = 1;
      pixels = field = softness = null;
    }
    resize(container.clientWidth,container.clientHeight,Math.min(2,window.devicePixelRatio||1));
    return {setProgress,setPointer,triggerAction,resize,update,render,getState,destroy};
  }
  window.__CINEMA_V3__.registerScene('S08A',{mount});
})();
