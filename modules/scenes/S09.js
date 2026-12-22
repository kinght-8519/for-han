(() => {
  'use strict';
  const clamp = n => Math.max(0,Math.min(1,+n||0));
  const smooth = x => (x=clamp(x), x*x*(3-2*x));
  const TAU = 2*Math.PI;
  const faces = [[.248,.483,.065,.112],[.536,.455,.092,.164],[.658,.532,.079,.145],[.795,.522,.078,.143]];
  // 红线从袖口下方穿过书脊，末端落在深蓝校服领口。
  const knots = [[0,.651],[.144,.594],[.21,.646],[.33,.775],[.39,.728],[.44,.656],[.51,.643],[.581,.626],[.637,.683],[.719,.718],[.778,.702],[.851,.65],[1,.616]];
  function seam(x) {
    x = clamp(x);
    let j = 1;
    while (knots[j][0]<x) j++;
    const [a,b] = knots[j-1], [d,e] = knots[j];
    const prev = knots[Math.max(0,j-2)], next = knots[Math.min(knots.length-1,j+1)];
    const t = (x-a)/(d-a), v = 1-t;
    return b+(e-b)*smooth(t)+t*v*(d-a)*(v*(e-prev[1])/(d-prev[0])-t*(next[1]-b)/(next[0]-a));
  }
  const fragment = noise => `#version 300 es
    precision highp float;
    uniform sampler2D uRaw,uArt;
    uniform vec2 uSize;
    uniform float uAspect,uEdge,uTension;
    out vec4 fragColor;
    ${noise}
    void shield(inout float d,inout float f,vec2 uv,vec4 face) {
      float m=1.-smoothstep(.88,1.41,length((uv-face.xy)/face.zw));
      d=mix(d,face.x-uEdge,m); f=max(f,m);
    }
    void main() {
      vec2 uv=vec2(gl_FragCoord.x/uSize.x,1.-gl_FragCoord.y/uSize.y);
      vec2 st=coverUV(uv,uSize.x/uSize.y,uAspect);
      vec3 a=texture(uRaw,st).rgb,b=texture(uArt,st).rgb;
      if(uEdge<=-.039 || uEdge>=1.039){fragColor=vec4(uEdge<0.?a:b,1.);return;}
      float y=uv.y;
      float tooth=vnoise(vec2(y*244.,6.4));
      float d=uv.x-uEdge-uTension*sin(y*4.6-1.62)-.007*sin(y*8.1+.75)-.007*(tooth-.5);
      float f=0.;
      shield(d,f,uv,vec4(.248,.483,.065,.112));
      shield(d,f,uv,vec4(.536,.455,.092,.164));
      shield(d,f,uv,vec4(.658,.532,.079,.145));
      shield(d,f,uv,vec4(.795,.522,.078,.143));
      float width=.0015+f*.061;
      vec3 col=mix(b,a,smoothstep(-width,width,d));
      float side=1.-f;
      col*=1.-.29*exp(-abs(d-.006)*87.)*side;
      float paper=1.-smoothstep(.0018,.0047+tooth*.004,abs(d+.001));
      float fiber=hash21(floor(uv*uSize));
      col=mix(col,vec3(.94,.82,.656)+.104*fiber,side*paper);
      col+=vec3(.14,.09,.046)*exp(-abs(d+.005)*123.)*side;
      fragColor=vec4(col,1.);
    }`;

  function mount(container,ctx) {
    const {shaders:S,ui,media} = ctx;
    const stage = S.createStagePair(container);
    const {glCanvas:base,fxCanvas:canvas,glowCanvas:glow} = stage;
    const c = canvas.getContext('2d'), raw = document.createElement('canvas');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const art = media.artImg?.naturalWidth ? media.artImg : raw;
    raw.width = art.naturalWidth || 1536; raw.height = art.naturalHeight || 1024;
    const back = raw.getContext('2d'), iw = raw.width, ih = raw.height;
    back.fillStyle = '#211b17'; back.fillRect(0,0,iw,ih);
    const img = media.rawImg;
    if (img?.naturalWidth) {
      const k = Math.min(iw/img.naturalWidth,ih/img.naturalHeight);
      back.save(); back.globalAlpha = .43; back.filter = 'blur(28px)';
      S.drawCover(back,img,iw,ih,1.16); back.restore();
      back.drawImage(img,(iw-k*img.naturalWidth)/2,(ih-k*img.naturalHeight)/2,k*img.naturalWidth,k*img.naturalHeight);
    }
    let gpu = null, dead = false, w = 1, h = 1, clock = 0, reportAt = 0;
    let p = 0, target = 0, speed = 0, pull = 0, pullV = 0, px = .5, py = .6;
    let pressed = false, active = null, startX = 0, dragged = false;
    let matte, pixels, field, softness, response, lastEdge = -10, lastBow = -10;
    // 线腹的位移历史按 120 Hz 采样，反向拖动时松弛波从针眼逐段传回袖口。
    const history = new Float32Array(48);
    let cursor = 0, sampleClock = 0;
    function fallback() {
      gpu?.destroy(); gpu = null; base.style.display = 'none';
      stage.enableProceduralGlow(true);
      if (glow) glow.style.maskImage = 'linear-gradient(transparent 65%,#000 81%,transparent)';
      // 只计算一次每个像素到缝边的距离。原片与成图都保持原分辨率。
      matte = document.createElement('canvas'); matte.width = 540; matte.height = 360;
      pixels = matte.getContext('2d').createImageData(matte.width,matte.height);
      const n = matte.width*matte.height;
      field = new Float32Array(n); softness = new Float32Array(n); response = new Float32Array(n);
      for (let i=0;i<n;i++) {
        const x = (i%matte.width+.5)/matte.width, y = (Math.floor(i/matte.width)+.5)/matte.height;
        let d = x-.007*Math.sin(y*8.1+.75)-.006*(S.hash1(Math.floor(y*244))-.5), f = 0, bend = 1;
        for (const [cx,cy,rx,ry] of faces) {
          const m = 1-smooth((Math.hypot((x-cx)/rx,(y-cy)/ry)-.88)/.53);
          d += (cx-d)*m; f = Math.max(f,m); bend *= 1-m;
        }
        field[i] = d; softness[i] = 1/(.003+f*.122); response[i] = bend;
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
    const edge = () => p*1.08-.04;
    const bow = () => still?0:Math.tanh(speed*.54)*.014;
    function getState() {
      return {progress:p,phase:p===0?'raw':p===1?'stitched':'stitching',charge:0,
        energy:clamp(Math.abs(speed)*.26+Math.abs(pull)*7+Math.sin(p*Math.PI)*.22),renderBackend:gpu?'webgl2':'canvas2d'};
    }
    function report(force=false) {
      if (dead || (!force && clock<reportAt)) return;
      reportAt = clock+.08; ui.reportProgress(p,getState());
    }
    function setProgress(value) {
      if (dead) return;
      speed = pullV = pull = sampleClock = 0; history.fill(0);
      p = target = clamp(value); report(!p || p===1);
    }
    function triggerAction(name) {
      if (name==='reset') setProgress(0);
      if (name==='burst' || name==='reveal') target = 1;
    }
    function setPointer(x,y,down) {
      if (dead) return;
      px = clamp(x); py = clamp(y);
      if (down===true && !pressed) { pressed = true; startX = px; dragged = false; }
      if (pressed && Math.abs(px-startX)*w>3) dragged = true;
      if (pressed && dragged) target = clamp((px-.046)/.908);
      if (pressed && down===false) {
        pressed = false;
        if (!dragged) target = p>.985?0:1;
        else if (target>.93) target = 1;
        else if (target<.07) target = 0;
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
      if (!move && !down && e.type!=='pointerup') { pressed = false; active = null; return; }
      const b = canvas.getBoundingClientRect();
      setPointer((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height,active!==null && (down || move));
      if (!move && !down) active = null;
    }
    const events = ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'];
    canvas.style.touchAction = 'none'; for (const k of events) canvas.addEventListener(k,pointer);
    function update(dt) {
      if (dead) return;
      clock += dt;
      const old = p;
      if (still) p = target;
      else {
        // 针尖与线腹分别阻尼；短子步使掉帧时也能稳定回弹。
        const steps = Math.max(1,Math.ceil(dt*120)), step = dt/steps;
        for (let i=0;i<steps;i++) {
          const omega = pressed?25:9;
          speed += ((target-p)*omega*omega-1.68*omega*speed)*step;
          p = clamp(p+speed*step);
          const drag = pressed ? .064*Math.tanh(4*(py-seam(px))) : 0;
          pullV += ((drag-pull)*194-13*pullV-.62*speed)*step; pull += pullV*step;
          sampleClock += step*120;
          while (sampleClock>=1) {
            cursor = (cursor+1)%history.length; history[cursor] = pull; sampleClock--;
          }
        }
        if (Math.abs(target-p)<.0003 && Math.abs(speed)<.009) { p = target; speed = 0; }
      }
      report(p!==old && (p===0 || p===1));
    }
    function cutPaper(x,bend) {
      if (p===0 || p===1) { c.drawImage(p===0?raw:art,0,0,w,h); return; }
      if (lastEdge!==x || lastBow!==bend) {
        lastEdge = x; lastBow = bend;
        for (let y=0,i=0;y<matte.height;y++) {
          const offset = bend*Math.sin((y+.5)/matte.height*4.6-1.62);
          for (let j=0;j<matte.width;j++,i++) pixels.data[i*4+3] = 255*smooth(.5+(x+offset*response[i]-field[i])*softness[i]);
        }
        matte.getContext('2d').putImageData(pixels,0,0);
      }
      c.save(); c.drawImage(art,0,0,w,h); c.globalCompositeOperation = 'destination-in';
      c.drawImage(matte,0,0,w,h); c.globalCompositeOperation = 'destination-over'; c.drawImage(raw,0,0,w,h); c.restore();
      c.save();
      for (const [a,b,rx,ry] of faces) {
        c.beginPath(); c.rect(0,0,w,h); c.ellipse(a*w,b*h,rx*w*1.19,ry*h*1.19,0,0,TAU); c.clip('evenodd');
      }
      c.beginPath();
      for (let j=0;j<=250;j++) {
        const y = j/250;
        c.lineTo(w*(x+bend*Math.sin(y*4.6-1.62)+.007*Math.sin(y*8.1+.75)+.006*(S.hash1(Math.floor(y*244))-.5)),h*y);
      }
      c.lineJoin = 'round'; c.strokeStyle = '#48281245'; c.lineWidth = w*.013; c.stroke();
      c.strokeStyle = '#f0d8b3'; c.lineWidth = w*.006; c.stroke();
      c.strokeStyle = '#fff5dc'; c.lineWidth = Math.max(.5,w*.0015); c.setLineDash([1.2,1.7,3.2]); c.stroke(); c.restore();
    }
    function thread(tip) {
      const unit = Math.max(.72,w/840), t = still ? 0 : clock;
      const yAt = x => {
        const lag = Math.max(0,tip-x), delay = Math.min(46,lag*105);
        const i = (cursor+history.length-Math.floor(delay))%history.length;
        const amplitude = history[i]+(history[(i+history.length-1)%history.length]-history[i])*(delay%1);
        const flex = (amplitude+.0038*Math.sin(19*x-t*2.5))*Math.exp(-lag*10);
        const chin = .611+.025*smooth((x-.392)/.06)+.056*smooth((x-.548)/.08)*(1-smooth((x-.725)/.14));
        return h*Math.max(chin,seam(x)+flex);
      };
      const x = tip*w, y = yAt(tip), tail = new Path2D();
      const from = Math.max(-.015,tip-.36);
      for (let i=0;i<=68;i++) {
        const u = from+(tip-from)*i/68;
        tail.lineTo(u*w,yAt(u));
      }
      const sway = still?0:Math.sin(t*2.8)*.012+pull*.62;
      const slack = 1-.51*Math.tanh(Math.abs(speed)*.84);
      tail.bezierCurveTo(x+.038*w,y+.045*h,x+.084*w,y+(.132*slack+sway)*h,x+.185*w,Math.max(y+.04*h,yAt(tip+.185)+.025*h));
      const dye = c.createLinearGradient(from*w,0,x+.185*w,0);
      dye.addColorStop(0,'#a7120900'); dye.addColorStop(.45,'#b50912'); dye.addColorStop(.72,'#f13216'); dye.addColorStop(1,'#99130c00');
      c.save(); c.lineCap = c.lineJoin = 'round';
      for (const [cx,cy,rx,ry] of faces) {
        c.beginPath(); c.rect(0,0,w,h); c.ellipse(cx*w,cy*h,rx*w,ry*h,0,0,TAU); c.clip('evenodd');
      }
      c.globalAlpha = smooth(p/.055)*smooth((1-p)/.105);
      c.save(); c.translate(0,unit*1.62); c.globalAlpha *= .34;
      c.strokeStyle = '#451813'; c.lineWidth = unit*2.25; c.stroke(tail); c.restore();
      c.strokeStyle = dye; c.lineWidth = 2.18*unit; c.stroke(tail);
      c.save(); c.translate(0,-.65*unit); c.strokeStyle = '#ffdea575'; c.lineWidth = .62*unit;
      c.setLineDash([1.7*unit,3.1*unit]); c.lineDashOffset = -t*unit*3; c.stroke(tail); c.restore();
      // 收针时线圈收紧，拖得越快，留在线眼后的余量越小。
      const loop = unit*(3+slack*(6+2*Math.cos(t*3)));
      c.beginPath(); c.moveTo(x,y); c.bezierCurveTo(x-2*loop,y+.7*loop,x-loop,y+2*loop,x,y);
      c.strokeStyle='#b32a15'; c.lineWidth=1.18*unit; c.stroke();
      // 短回针的入纸暗孔、受光丝股与针眼。
      for (let n=0;n<46;n++) {
        const u = .014+n*.0225;
        if (u>tip || u<tip-.28) continue;
        c.save(); c.globalAlpha *= smooth((u-tip+.28)/.12)*smooth((tip-u)/.025);
        c.translate(w*u,yAt(u)); c.rotate(Math.atan2(yAt(u+.004)-yAt(u-.004),w*.008));
        c.fillStyle = '#49160895'; c.beginPath(); c.ellipse(0,0,1.64*unit,.93*unit,0,0,TAU); c.fill();
        c.strokeStyle = '#ffe5b5'; c.lineWidth = .88*unit; c.beginPath(); c.moveTo(.7*unit,0);
        c.quadraticCurveTo(w*.004,-1.72*unit,w*.008,0); c.stroke(); c.restore();
      }
      c.translate(x,y); c.rotate(Math.atan2(yAt(tip+.005)-yAt(tip-.005),w*.01));
      const l = unit*21, glint = c.createLinearGradient(-l*.36,0,l,0);
      glint.addColorStop(0,'#83563c'); glint.addColorStop(.44,'#fffef2'); glint.addColorStop(1,'#e5bf8b');
      c.strokeStyle = glint; c.lineWidth = unit*1.33; c.beginPath(); c.moveTo(-.36*l,0); c.lineTo(.75*l,0); c.stroke();
      c.fillStyle = '#fffeef'; c.beginPath(); c.arc(l*.65,0,unit*1.48,0,TAU); c.fill(); c.restore();
    }
    function render() {
      if (dead) return;
      c.clearRect(0,0,w,h);
      const x = edge(), bend = bow();
      if (gpu?.gl.isContextLost()) fallback();
      if (gpu) {
        const {gl,prog,u} = gpu; gl.useProgram(prog);
        gl.uniform1i(u('uRaw'),0); gl.uniform1i(u('uArt'),1);
        gl.uniform2f(u('uSize'),base.width,base.height); gl.uniform1f(u('uAspect'),iw/ih);
        gl.uniform1f(u('uEdge'),x); gl.uniform1f(u('uTension'),bend); gpu.draw();
      } else {
        cutPaper(x,bend);
        stage.renderProceduralGlow(clock,still?0:.088*Math.sin(p*Math.PI),p,.75,[.91,.29,.12],[1,.68,.32]);
      }
      if (p>0 && p<1) thread(x);
    }
    function destroy() {
      if (dead) return;
      dead = true;
      for (const k of events) canvas.removeEventListener(k,pointer);
      gpu?.destroy(); gpu = null; stage.destroy(); raw.width = raw.height = 1;
      if (matte) matte.width = matte.height = 1;
      pixels = field = softness = response = null;
    }
    resize(container.clientWidth,container.clientHeight,Math.min(2,window.devicePixelRatio||1));
    return {setProgress,setPointer,triggerAction,resize,update,render,getState,destroy};
  }
  window.__CINEMA_V3__.registerScene('S09',{mount});
})();
