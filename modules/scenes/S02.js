(() => {
  'use strict';

  // 银幕亮心取自成图；前后两对眼镜的位置不同，分别留出保护区。
  const X = .521, Y = .258, TAU = Math.PI * 2;
  const portrait = [[.484,.278,.076,.151],[.592,.415,.094,.166]];
  const couple = [[.469,.654,.081,.139],[.571,.784,.093,.149]];
  const HOLD = 1.5, SILENCE = 2.2, BURN = 1.34;
  const clamp = v => Math.max(0, Math.min(1, +v || 0));
  const ease = v => (v = clamp(v), v*v*(3-2*v));
  // 对齐底座 hash21 与 vnoise，让离线熔孔沿同一片乳剂生长。
  const fract = v => v-Math.floor(v);
  function grainAt(x,y) {
    const a=fract(x*.1031), b=fract(y*.1030), c=fract(x*.0973);
    const d=a*(b+33.33)+b*(c+33.33)+c*(a+33.33);
    return fract((a+b+2*d)*(c+d));
  }
  function noiseAt(x,y) {
    const i=Math.floor(x), j=Math.floor(y), u=ease(x-i), v=ease(y-j);
    return (1-v)*((1-u)*grainAt(i,j)+u*grainAt(i+1,j))+v*((1-u)*grainAt(i,j+1)+u*grainAt(i+1,j+1));
  }
  function emulsion(x,y,p) {
    let a=x*6.7+1.72*p, b=y*6.7-.63*p, grain=0, weight=.53;
    for (let i=0;i<4;i++) {
      grain+=weight*noiseAt(a,b); weight*=.5;
      const next=1.61*a-1.23*b+14.1;
      b=1.23*a+1.61*b+14.1; a=next;
    }
    return .206*(grain-.5)+.039*(noiseAt(78*x-p*3,78*y-p*3)-.5);
  }
  const fragment = noise => `#version 300 es
    precision highp float;
    uniform sampler2D uRaw, uArt;
    uniform vec2 uSize;
    uniform float uP, uDark, uAspect;
    out vec4 fragColor;
    ${noise}
    float guard(vec2 v, vec2 p, vec2 r) {
      return smoothstep(.93,1.24,length((v-p)/r));
    }
    void main() {
      vec2 uv=vec2(gl_FragCoord.x/uSize.x,1.-gl_FragCoord.y/uSize.y);
      vec2 st=coverUV(uv,uSize.x/uSize.y,uAspect);
      vec3 raw=texture(uRaw,st).rgb*(1.-uDark);
      vec3 art=texture(uArt,st).rgb;
      if (uP<=0.) { fragColor=vec4(raw,1.); return; }
      if (uP>=1.) { fragColor=vec4(art,1.); return; }
      vec2 q=(uv-vec2(.521,.258))*vec2(1.5,1.);
      float safe=guard(uv,vec2(.469,.654),vec2(.081,.139))*guard(uv,vec2(.571,.784),vec2(.093,.149));
      // 热量沿乳剂纤维扩散，大块熔蚀与边缘细泡分开采样。
      float r=1.235*pow(uP,1.14);
      float grain=fbm(q*6.7+vec2(1.72,-.63)*uP);
      float pore=vnoise(q*78.-uP*3.);
      float d=length(q)-r+(.206*(grain-.5)+.039*(pore-.5))*smoothstep(0.,.13,uP);
      float band=.006+.019*grain;
      float gate=smoothstep(-.008,.007,d);
      float burn=1.-smoothstep(.012,.068,d);
      vec3 charred=vec3(.136,.044,.011)*(.5+grain);
      vec3 rim=mix(raw,charred,burn);
      rim=mix(art,rim,gate);
      float heat=(.71+.45*pore)*smoothstep(0.,.028,uP)*(1.-smoothstep(.87,1.,uP));
      rim+=heat*(vec3(.91,.22,.032)*exp(-abs(d)*34.)+vec3(1.,.63,.158)*exp(-abs(d)*132.)
           +vec3(1.,.93,.67)*exp(-abs(d+.003)*346.)+vec3(.61,.205,.015)*exp(-abs(d-band)*225.)*pore);
      // 眼镜和脸颊通过同一次短溶解显影，不让高热边界逐像素切过五官。
      vec3 faces=mix(raw,art,smoothstep(.34,.56,uP));
      fragColor=vec4(mix(faces,rim,safe),1.);
    }`;

  function mount(container, ctx) {
    const {shaders:S, media, ui, audio} = ctx;
    const stage = S.createStagePair(container);
    const {glCanvas:base, fxCanvas:canvas, glowCanvas:glow} = stage;
    const c = canvas.getContext('2d');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const raw = document.createElement('canvas');
    const art = media.artImg?.naturalWidth ? media.artImg : raw;
    raw.width = art.naturalWidth || 1536;
    raw.height = art.naturalHeight || 1024;
    const asp = raw.width / raw.height;
    const plate = raw.getContext('2d');
    plate.fillStyle = '#0b0b0d'; plate.fillRect(0,0,raw.width,raw.height);
    if (media.rawImg?.naturalWidth) {
      const img = media.rawImg, k = Math.min(raw.width/img.naturalWidth, raw.height/img.naturalHeight);
      plate.save(); plate.filter = 'blur(46px)'; plate.globalAlpha = .34;
      S.drawCover(plate,img,raw.width,raw.height,1.18); plate.restore();
      plate.drawImage(img,(raw.width-k*img.naturalWidth)/2,(raw.height-k*img.naturalHeight)/2,k*img.naturalWidth,k*img.naturalHeight);
    }
    let gpu = null, dead = false, w = 1, h = 1, clock = 0, reportAt = 0;
    let phase = 'explore', charge = 0, progress = 0, age = 0, flashes = 0;
    let ownsMute = false, autoCue = false, active = null, pressed = false;
    let px = .5, py = .5, lx = px, ly = py, light = 0, lit = false;
    let anchorX = 0, anchorY = 0, fromBlack = false;
    const auto = () => !!ctx.state?.isAutoPlaying;
    const sparks = Array.from({length:124},(_,i) => ({
      a: TAU*S.hash1(i+4), v: .32+1.16*S.hash1(i+52), start: .23*S.hash1(91+i),
      ttl: .36+1.42*S.hash1(i+320), size: .00074+.00185*S.hash1(280+i)
    }));
    // 乳剂先在过热的银幕上起泡；避开下半幅的撕边和人像。
    const pores = Array.from({length:37},(_,i) => {
      const a = TAU*S.hash1(i+723), r = .102+.56*S.hash1(i+272);
      const x = X+r*Math.cos(a)/asp, y = Y+r*Math.sin(a);
      const arrival = Math.pow(r/1.235,1/1.14);
      return {x,y,arrival,radius:.003+.026*Math.pow(S.hash1(i+73),2),a};
    }).filter(s=>s.y>.015 && s.y<.42 && s.x>.10 && s.x<.94);
    let faceMask;
    function fallback() {
      gpu?.destroy(); gpu = null; base.style.display = 'none';
      // 给前景保留一层羽化的完整底片，避免高热边缘划过五官。
      faceMask = document.createElement('canvas'); faceMask.width = 576; faceMask.height = 384;
      const mask = faceMask.getContext('2d');
      for (const [x,y,rx,ry] of couple) {
        mask.save(); mask.translate(x*576,y*384); mask.scale(rx*576,ry*384);
        const g = mask.createRadialGradient(0,0,.93,0,0,1.24);
        g.addColorStop(0,'#000'); g.addColorStop(1,'#0000');
        mask.fillStyle = g; mask.fillRect(-1.5,-1.5,3,3); mask.restore();
      }
      stage.enableProceduralGlow(true);
      if (glow) glow.style.maskImage = 'linear-gradient(to right,#000 13%,transparent 34%,transparent 70%,#000 91%)';
    }
    if (location.protocol !== 'file:' && media.canUseWebGLTextures && art !== raw && media.rawImg?.naturalWidth) {
      try {
        gpu = S.initQuadGL(base,fragment(S.GLSL_NOISE));
        if (gpu && (!gpu.uploadTex(raw,0) || !gpu.uploadTex(art,1))) { gpu.destroy(); gpu = null; }
        // 巨幕网点密于手机像素，缩小先按层预滤，减轻黑白摩尔纹。
        if (gpu) {
          const {gl} = gpu; gl.activeTexture(gl.TEXTURE1);
          if (gl.getTexParameter(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER)===gl.LINEAR) {
            gl.generateMipmap(gl.TEXTURE_2D);
            if (gl.getError()===gl.NO_ERROR) gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
          }
        }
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
    function getState() {
      const energy = flashes ? 1 : Math.max(light*.16, charge*.79, Math.sin(progress*Math.PI));
      return {progress,charge,phase,energy:clamp(energy),renderBackend:gpu?'webgl2':'canvas2d'};
    }
    function report(force=false) {
      if (dead || (!force && clock<reportAt)) return;
      reportAt = clock+.08; ui.reportProgress(progress,getState());
    }
    function restore() {
      if (ownsMute) { ownsMute = false; audio.setMode('main'); }
    }
    function reset() {
      restore(); autoCue = fromBlack = pressed = lit = false;
      progress = flashes = age = charge = light = 0; phase = 'explore';
    }
    function chargeUp() {
      if (phase==='scrub') reset();
      if (phase !== 'explore') return;
      phase = 'charging'; autoCue = auto(); age = charge = 0; anchorX = px; anchorY = py;
    }
    function blackout(external=false) {
      if (phase==='scrub') reset();
      if (phase !== 'explore' && phase !== 'charging') return;
      autoCue = external; age = light = 0; charge = 1; phase = 'vacuum';
      if (!external) { ownsMute = true; audio.setMode('vacuum'); }
    }
    function ignite() {
      if (phase === 'burning' || phase === 'exploded') return;
      restore(); autoCue = false; phase = 'burning'; fromBlack = true;
      progress = age = charge = light = 0; flashes = still ? 0 : 2;
    }
    function triggerAction(name) {
      if (dead) return;
      switch (name) {
        case 'resetCinema': case 'reset': reset(); break;
        case 'startCharge': chargeUp(); break;
        case 'startVacuum': blackout(auto()); break;
        case 'cancelCharge':
          if (phase === 'charging' || phase === 'vacuum') reset();
          break;
        case 'triggerBurn': case 'burst': case 'reveal':
          if (auto()) ignite(); else blackout();
          break;
        default: return;
      }
      report(true);
    }
    function setProgress(p) {
      if (dead) return;
      p = clamp(p);
      if (p === 0 && phase === 'explore') return;
      restore(); autoCue = fromBlack = false; flashes = charge = 0;
      progress = p; age = p*BURN; phase = p===0?'explore':p===1?'exploded':'scrub';
      if (p) { light = 0; lit = false; }
      report(p===0 || p===1);
    }
    function setPointer(x,y,down) {
      if (dead) return;
      px = clamp(x); py = clamp(y); lit = true;
      if (down === true && !pressed) { chargeUp(); pressed = true; }
      if (down === false && pressed) {
        pressed = false;
        if (phase==='charging' && !autoCue) { phase = 'explore'; age = charge = 0; }
      }
      if (pressed && phase==='charging' && !autoCue && Math.hypot((px-anchorX)*w,(py-anchorY)*h)>14) {
        age = charge = 0; anchorX = px; anchorY = py;
      }
    }
    function pointer(e) {
      const down = e.type==='pointerdown', move = e.type==='pointermove';
      if (down) {
        if (active!==null || e.button!==0) return;
        active = e.pointerId;
        if (e.isTrusted) canvas.setPointerCapture?.(active);
      } else if (e.pointerId!==active && (!move || active!==null)) return;
      if (active!==null && (down || move)) ui.reportUserActivity();
      const b = canvas.getBoundingClientRect();
      setPointer((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height,active!==null && (down || move));
      if (!down && !move) { active = null; if (e.pointerType!=='mouse') lit = false; }
    }
    const leave = () => { if (active===null) lit = false; };
    const events = ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'];
    canvas.style.touchAction = 'none';
    for (const k of events) canvas.addEventListener(k,pointer);
    canvas.addEventListener('pointerleave',leave);
    function update(dt) {
      if (dead) return;
      clock += dt;
      const k = still?1:1-Math.exp(-dt*10);
      lx += (px-lx)*k; ly += (py-ly)*k;
      light += ((lit && phase==='explore' ? 1 : 0)-light)*k;
      const before = phase;
      if (phase==='charging') {
        if (autoCue && !auto()) reset();
        else {
          const reel = ctx.autoCinema;
          age = autoCue && Number.isFinite(reel?.time) ? Math.max(0,reel.time-(reel.chargeAt??83.5)) : age+dt;
          charge = clamp(age/HOLD);
          if (!autoCue && age >= HOLD-1e-7) blackout();
        }
      } else if (phase==='vacuum') {
        // 自动放映由母带发点火指令；手动放映由此处独占静默计时。
        if (autoCue && !auto()) reset();
        else if (!autoCue && (age+=dt)>=SILENCE-1e-7) ignite();
      } else if (phase==='burning' && flashes===0) {
        age += dt; progress = clamp(age/BURN);
        if (progress===1) phase = 'exploded';
      } else if (phase==='exploded' && fromBlack) age += dt;
      report(before!==phase);
    }
    function guard(areas) {
      for (const [x,y,rx,ry] of areas) {
        c.beginPath(); c.rect(0,0,w,h); c.ellipse(x*w,y*h,rx*w,ry*h,0,0,TAU); c.clip('evenodd');
      }
    }
    function beam() {
      c.save(); guard(portrait); c.globalCompositeOperation = 'screen';
      c.translate(lx*w,ly*h); c.rotate((lx-.5)*-.55); c.scale(1,1.48);
      const r = .46*h, g = c.createRadialGradient(0,0,0,0,0,r);
      g.addColorStop(0,'#fff3d936'); g.addColorStop(.52,'#ffebc515'); g.addColorStop(1,'#fff8e500');
      c.globalAlpha = light; c.fillStyle = g; c.fillRect(-r,-r,r*2,r*2); c.restore();
    }
    function dimRoom() {
      const amount = ease(charge), close = ease((charge-.69)/.31);
      const x = X*w, y = (.365-.107*amount)*h;
      // 先收四角，再在最后约 0.4 秒压成一道机窗余光。
      c.save(); c.translate(x,y); c.scale(1,1-.963*close);
      const r = (1.35-.87*amount)*(1-.98*close)*h;
      const g = c.createRadialGradient(0,0,0,0,0,r);
      g.addColorStop(0,'#00000000'); g.addColorStop(.44,'#06050848'); g.addColorStop(1,'#000');
      c.fillStyle = g; c.globalAlpha = amount; c.fillRect(-w,-h*28,2*w,h*56);
      if (close>0) {
        const slit=c.createRadialGradient(0,0,0,0,0,r*.72);
        slit.addColorStop(0,'#ffefcc'); slit.addColorStop(.24,'#e4a56882'); slit.addColorStop(1,'#df722200');
        c.globalAlpha=.48*Math.sin(close*Math.PI); c.fillStyle=slit; c.fillRect(-r,-r,2*r,2*r);
      }
      c.restore();
    }
    function contour(p) {
      const path = new Path2D(), r = 1.235*Math.pow(p,1.14);
      const strength=ease(p/.13);
      for (let i=0;i<=560;i++) {
        const a = TAU*i/560, cs = Math.cos(a), sn = Math.sin(a);
        // 沿径向反推着火边缘；第二次取样校正大块熔蚀的向内折返。
        const first=r-strength*emulsion(r*cs,r*sn,p);
        const next=r-strength*emulsion(first*cs,first*sn,p);
        const d = h*Math.max(0,.34*first+.66*next);
        path.lineTo(X*w+d*cs,Y*h+d*sn);
      }
      path.closePath(); return path;
    }
    function drawFilm(dark,p) {
      if (p===1) { c.drawImage(art,0,0,w,h); return; }
      if (dark<1) c.drawImage(raw,0,0,w,h);
      c.globalAlpha = dark; c.fillStyle = '#000'; c.fillRect(0,0,w,h); c.globalAlpha = 1;
      if (!p) return;
      const path = contour(p);
      c.save();
      c.lineJoin = 'round'; c.globalAlpha = ease(p/.04)*(1-ease((p-.87)/.13));
      for (const [width,color] of [[.112,'#521c0a47'],[.074,'#2b0e04ed'],[.046,'#a54d15'],[.033,'#5e1b0a'],[.024,'#f58523'],[.011,'#ffd570'],[.005,'#fffce2']]) {
        c.lineWidth = Math.max(.75,h*width); c.strokeStyle = color; c.stroke(path);
      }
      c.globalAlpha = 1; c.clip(path); c.drawImage(art,0,0,w,h); c.restore();
      c.save(); c.globalCompositeOperation = 'destination-out'; c.drawImage(faceMask,0,0,w,h);
      c.globalCompositeOperation = 'destination-over'; c.globalAlpha = ease((p-.34)/.22);
      c.drawImage(art,0,0,w,h); c.globalAlpha = 1; c.fillStyle = '#000'; c.fillRect(0,0,w,h); c.restore();
    }
    function blister(p) {
      if (p>.73) return;
      c.save(); c.globalCompositeOperation='screen';
      for (const s of pores) {
        const q = (p-s.arrival+.115)/.177;
        if (q<=0 || q>=1) continue;
        const r = h*s.radius*(.085+ease(q));
        c.save(); c.translate(w*s.x,h*s.y); c.rotate(s.a); c.scale(1,.7+.23*q);
        const fire = c.createRadialGradient(0,0,0,0,0,1.9*r);
        fire.addColorStop(0,'#ffc15d55'); fire.addColorStop(.44,'#ff9c3caa');
        fire.addColorStop(.51,'#fff8df'); fire.addColorStop(.61,'#f57524'); fire.addColorStop(1,'#f3470600');
        c.globalAlpha = ease(q/.41)*ease((1-q)/.3); c.fillStyle=fire; c.fillRect(-2*r,-2*r,4*r,4*r); c.restore();
      }
      c.restore();
    }
    function embers() {
      c.save(); guard(couple); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
      for (const s of sparks) {
        const t = age-s.start;
        if (t<0 || t>=s.ttl) continue;
        const r = s.v*(1-Math.exp(-t*1.55)), dx = Math.cos(s.a), dy = Math.sin(s.a);
        const x = X*w+r*dx*h, y = Y*h+(r*dy+.185*t*t-.105*t)*h;
        const tail = (.004+.023*s.v)*h*Math.exp(-3*t);
        c.globalAlpha = .85*(1-t/s.ttl); c.lineWidth = Math.max(.65,s.size*h);
        c.strokeStyle = t<.24?'#fff4ce':'#ffad45';
        c.beginPath(); c.moveTo(x,y); c.lineTo(x-tail*dx,y-tail*dy); c.stroke();
      }
      c.restore();
    }
    function render() {
      if (dead) return;
      c.clearRect(0,0,w,h);
      if (phase==='vacuum' || flashes>0) {
        c.fillStyle = flashes ? '#fff' : '#000'; c.fillRect(0,0,w,h);
        if (flashes) flashes--;
        return;
      }
      // 直接拖动时先将原片压暗，待原片人脸隐去再从银幕起火。
      const p = fromBlack ? progress : clamp((progress-.12)/.88);
      const dark = phase==='charging' ? .68*ease(charge)+.32*ease((charge-.76)/.24) : fromBlack?1:ease(progress/.12);
      if (gpu?.gl.isContextLost()) fallback();
      if (!gpu) {
        drawFilm(dark,p);
        stage.renderProceduralGlow(clock,still?0:.14*Math.sin(p*Math.PI),X,Y,[1,.54,.18],[1,.75,.29]);
      } else {
        const {gl,prog,u} = gpu; gl.useProgram(prog);
        gl.uniform1i(u('uRaw'),0); gl.uniform1i(u('uArt'),1);
        gl.uniform2f(u('uSize'),base.width,base.height); gl.uniform1f(u('uAspect'),asp);
        gl.uniform1f(u('uDark'),dark); gl.uniform1f(u('uP'),p); gpu.draw();
      }
      if (light>.003 && phase==='explore') beam();
      if (charge && !still) dimRoom();
      if (!still && p>0 && age<1.92 && (fromBlack || p<1)) { blister(p); embers(); }
    }
    function destroy() {
      if (dead) return;
      dead = true; restore();
      for (const k of events) canvas.removeEventListener(k,pointer);
      canvas.removeEventListener('pointerleave',leave);
      gpu?.destroy(); gpu = null; stage.destroy(); raw.width = raw.height = 1;
      if (faceMask) faceMask.width = faceMask.height = 1;
    }
    resize(container.clientWidth,container.clientHeight,Math.min(2,window.devicePixelRatio||1));
    return {setProgress,setPointer,triggerAction,resize,update,render,getState,destroy};
  }
  window.__CINEMA_V3__.registerScene('S02',{mount});
})();
