(() => {
  'use strict';
  const clamp = n => Math.max(0, Math.min(1, n));
  const ease = n => (n = clamp(n), n * n * (3 - 2 * n));
  const hash = n => { const a = Math.sin(n * 27.13 + 19) * 39041; return a - Math.floor(a); };
  const fragment = noise => `#version 300 es
    precision highp float;
    ${noise}
    uniform sampler2D photo, sea;
    uniform vec2 uSize, fit;
    uniform float progress, time, gust;
    out vec4 color;
    void main(){
      vec2 uv=vec2(gl_FragCoord.x/uSize.x,1.-gl_FragCoord.y/uSize.y);
      // 依据两副镜框的中心距离配准，水面先进入两侧，再轻微收拢原片。
      float align=smoothstep(.27,.49,progress);
      vec2 source=(uv-vec2(.038*align,0.))/(1.-.045*align);
      vec2 r=(source-.5)/fit+.5;
      vec3 src=any(greaterThan(abs(r-.5),vec2(.5))) ? vec3(.043,.043,.051) : texture(photo,r).rgb;
      color=vec4(src,1.);
      if(progress<=0.)return;
      float x=uv.x,y=uv.y;
      float openSea=smoothstep(0.,.61,progress);
      float edge=sin(y*13.+time*.42)*.022+(vnoise(vec2(y*53.,time*.27))-.5)*.03;
      float left=(.325-.132*y)*openSea-.04*(1.-openSea)+edge;
      float right=1.04-(.16-.046*y)*openSea+edge*.56;
      float bottom=1.045-openSea*(.098+.17*max(0.,1.-x*2.))+.012*sin(23.*x-time*.68);
      float d=max(max(left-x,x-right),y-bottom);
      float bristle=vnoise(vec2(x*25.,y*620.))-.5;
      float blend=max(smoothstep(.48,.69,progress),smoothstep(-.017,.017,d+.028*bristle));
      if(blend<=0.)return;
      // 限制在左侧水面、右侧浪尖和撕边下方，玻璃、水榭与肩膀保持静止。
      float bottomEdge=.772+.205*smoothstep(.15,.54,x)-.211*smoothstep(.70,1.,x);
      float pool=max((1.-smoothstep(.105,.152,x))*smoothstep(.558,.655,y),
                     max(smoothstep(.935,.977,x)*smoothstep(.27,.4,y),smoothstep(bottomEdge,bottomEdge+.054,y)));
      float pier=1.-smoothstep(.348,.378,y+.38*x);
      pool=max(pool,(1.-smoothstep(.16,.198,x))*smoothstep(.22,.236,y)*pier);
      vec2 ray=vec2(x*18.,y*112.);
      float swell=vnoise(ray+vec2(time*.51,-time*.63))-.5;
      float fine=vnoise(ray*vec2(1.67,2.7)+vec2(-time*.72,0.)+swell)-.5;
      // 远处水面只碎光，近处整道浪脊抬升，短浪搭在长浪上。
      float nearWater=smoothstep(.35,.87,y);
      float lift=sin(13.*x+23.*y-time*1.12)+.42*sin(25.*x-11.*y+time*.81);
      vec2 shift=vec2(.0036*swell+.0013*lift,.0019*fine+.0022*swell+.0034*nearWater*lift);
      shift*=pool*progress*(1.+gust*.5)*(.42+.58*nearWater);
      vec3 ink=texture(sea,coverUV(uv+shift,uSize.x/uSize.y,1.5)).rgb;
      float sunPath=.154+.084*nearWater+.008*lift;
      float gold=exp(-pow(abs(x-sunPath)*(24.-11.*nearWater),2.))*smoothstep(.28,.69,ink.r)*pool;
      ink+=vec3(.34,.225,.091)*gold*smoothstep(.12,.5,fine+swell*.45+bristle*.14)*progress;
      color=vec4(mix(src,ink,blend),1.);
    }`;

  function mount(container, ctx) {
    const { shaders: S, media, ui } = ctx;
    const raw = media.rawImg, art = media.artImg || raw;
    const stage = S.createStagePair(container);
    const { glCanvas: base, fxCanvas: canvas, glowCanvas } = stage;
    const c = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let gpu = null, dead = false, p = 0, energy = 0, time = 0, report = 0;
    let w = 1, h = 1, fitX = 1, fitY = 1, drag = null, anim = false;
    function fallback() {
      gpu?.destroy(); gpu = null;
      base.style.display = 'none';
      stage.enableProceduralGlow(true);
      glowCanvas.style.maskImage = 'radial-gradient(ellipse 32% 90% at 0 60%,black,transparent)';
    }
    if (location.protocol !== 'file:' && media.canUseWebGLTextures && raw && art) {
      try {
        gpu = S.initQuadGL(base, fragment(S.GLSL_NOISE));
        if (gpu && (gpu.uploadTex(raw, 0) === false || gpu.uploadTex(art, 1) === false)) { gpu.destroy(); gpu=null; }
      } catch { gpu?.destroy(); gpu=null; }
    }
    if (!gpu) fallback();
    function resize(width, height, dpr = 1) {
      if (dead) return;
      for (const el of [base, canvas]) {
        el.width = w = Math.max(1, Math.round(width * dpr));
        el.height = h = Math.max(1, Math.round(height * dpr));
      }
      const a = raw ? raw.width / raw.height : 4 / 3;
      fitX = Math.min(1, a * h / w); fitY = Math.min(1, w / h / a);
    }
    // 离线分支在同一张画布上裁出潮沿；只重采样水面窄条，不回读跨域像素。
    function paper(t) {
      c.fillStyle = '#0b0b0d'; c.fillRect(0, 0, w, h);
      if (raw && p < .69) {
        const align=ease((p-.27)/.22), scale=1-.045*align;
        c.drawImage(raw,w*(.038*align+scale*(1-fitX)/2),h*scale*(1-fitY)/2,w*scale*fitX,h*scale*fitY);
      }
      glowCanvas.style.opacity = p ? '1' : '0';
      if (!p || !art) return;
      stage.renderProceduralGlow(t, p * .16, .15, .3, [1,.73,.38], [1,.85,.53]);
      const rise = ease(p / .61), mix = ease((p - .48) / .21);
      c.save();
      if (mix < 1) {
        if (mix) { c.globalAlpha = mix; c.drawImage(art, 0, 0, w, h); c.globalAlpha = 1; }
        c.beginPath();
        for (const side of [0, 1]) {
          c.moveTo(w * side, h * side);
          for (let i = 0; i <= 192; i++) {
            const y = side ? 1-i/192 : i/192;
            const line = side ? 1.04 - (.16 - .046*y)*rise : (.325 - .132*y)*rise - .04*(1-rise);
            const grain = .022*Math.sin(y*13+t*.42) + .035*(hash(i)-.5);
            c.lineTo(w * (line + grain * (side ? .56 : 1)), y*h);
          }
          c.lineTo(w * side, h * (1-side)); c.closePath();
        }
        c.moveTo(0, h);
        for (let i = 0; i <= 120; i++) {
          const x = i / 120;
          c.lineTo(x*w, (1.045-rise*(.098+.17*Math.max(0,1-2*x))+.012*Math.sin(23*x-t*.68)+.006*hash(i))*h);
        }
        c.lineTo(w, h); c.closePath(); c.clip();
      }
      c.drawImage(art, 0, 0, w, h);
      if (!reduced.matches) {
        for (let i = 0; i < 56; ++i) {
          const x = i < 12 ? 0 : i < 28 ? .948 : 0;
          const y = i < 12 ? .23 + i*.006 : i < 28 ? .41 + (i-12)*.03 : .79 + (i-28)*.007;
          const span = i < 12 ? Math.min(.183,(.35-y)/.38) : i < 28 ? .052 : Math.min(.48,.19+(y-.79)*1.33);
          const u=x+.5*span, depth=ease((y-.35)/.52);
          const lift=Math.sin(13*u+23*y-t*1.12)+.42*Math.sin(25*u-11*y+t*.81);
          const dx = (.0013*lift+.0009*Math.sin(i*.42+t*.86))*p;
          const dy = (.0034*depth*lift+.00076*Math.cos(t*1.2+i*.52))*p*(1+.5*energy);
          c.globalAlpha = .38;
          c.drawImage(art, (x+dx)*art.width, (y+dy)*art.height, span*art.width, .007*art.height,
            x*w, y*h, span*w, .007*h);
        }
      }
      c.restore();
    }
    // 干笔一笔分成数根飞白，反光只落在亭外和前景碎浪。
    function flecks(t) {
      c.save(); c.globalCompositeOperation = 'screen';
      // 沿栈桥外沿、两侧纸边与近处浪头划出水域，浪花不能爬上栏杆或衣袖。
      c.beginPath(); c.moveTo(0,.225*h); c.lineTo(.187*w,.225*h); c.lineTo(.187*w,.294*h);
      c.lineTo(0,.365*h); c.closePath();
      c.moveTo(0,.66*h); c.lineTo(.101*w,.555*h); c.lineTo(.137*w,.563*h);
      c.lineTo(.186*w,.728*h); c.lineTo(.292*w,.815*h); c.lineTo(.424*w,.874*h);
      c.lineTo(.58*w,.958*h); c.lineTo(.736*w,.947*h); c.lineTo(.862*w,.884*h);
      c.lineTo(.955*w,.66*h); c.lineTo(.903*w,.45*h); c.lineTo(.901*w,.266*h);
      c.lineTo(w,.266*h); c.lineTo(w,h); c.lineTo(0,h); c.closePath(); c.clip();
      // 日轮正下方的窄光路映到脚边，碎金在波面转向的瞬间逐片闪过。
      const glint=ease((p-.31)/.48);
      for (let i=0;i<46;i++) {
        const far=i<20, phase=hash(i+612), k=hash(i+720);
        const z=far ? .232+.068*k : .843+.156*k;
        const crest=1.12*t-z*23+phase*2.3;
        const flash=(.5+.5*Math.cos(crest+phase*6.28))**6;
        if (flash<.015) continue;
        const x=(far?.154:.232)+(phase-.5)*(far?.043:.156)+.006*Math.sin(crest);
        const y=z+(far?.0009:.0032)*Math.sin(crest+.4);
        const r=(far?.009:.023)*w*(.5+hash(211+i))*(.4+.6*flash);
        const beam=c.createLinearGradient(x*w-r,0,x*w+r,0);
        beam.addColorStop(0,'#ffc46500'); beam.addColorStop(.5,'#fffae4'); beam.addColorStop(1,'#ffc46500');
        c.globalAlpha=glint*(.61+.18*energy)*flash; c.fillStyle=beam;
        c.beginPath(); c.ellipse(x*w,y*h,r,Math.max(.58,h*(far?.00097:.0016)),.055*Math.sin(crest),0,2*Math.PI); c.fill();
      }
      for (let i = 0; i < 117; ++i) {
        const k = hash(i+31), z = hash(i+161), far = i < 37, east = i > 98;
        const y = (far ? .233+k*.072 : east ? .36+k*.6 : .795+k*.202) + .002*Math.cos(i+t*.86);
        const x = (east ? .963 : far ? .15 : .235) + (z-.5)*(east ? .052 : far ? .09 : .4) + .006*Math.sin(i+t*.72);
        if (!far && !east && x > .245 && y < .88) continue;
        const length = (far ? .011 : east ? .013 : .033)*(.4+hash(i+70));
        const alpha = ease((p-(far ? .23 : .36))/.55)*(.6+.2*energy)*Math.pow(.5+.5*Math.sin(i*17+t*(1+k)),2);
        c.strokeStyle = i%4 ? '#ffe1a0' : '#fff7e8'; c.lineWidth = Math.max(.52, h*(far ? .00075 : .0011));
        c.globalAlpha = alpha;
        c.beginPath();
        for (let j=0;j<3;j++) {
          const u=x+.21*j*length, v=y+.0014*j;
          c.moveTo(u*w,v*h); c.quadraticCurveTo((u+length*.23)*w,(v-.002)*h,(u+length*(.2+.47*hash(i+j)))*w,(v+.002*(k-.5))*h);
        }
        c.stroke();
      }
      // 浪脊拱起才露出断续飞白，回落时细沫留在后面。
      c.strokeStyle='#ffebcb'; c.lineCap='round';
      for (let i=0;i<6;i++) {
        const east=i>=3, cycle=(hash(i+132)+t*(.13+.04*hash(i+8)))%1;
        const px=east ? .997-.068*cycle : .033+.156*cycle;
        const height=Math.sin(cycle*Math.PI);
        const py=(east?.41:.661)+.214*hash(i+64)+.033*cycle-.044*height;
        const amount=ease((p-.44)/.43)*height*height;
        c.save(); c.translate(px*w,py*h); c.rotate((east?-.48:.28)+.13*Math.cos(cycle*Math.PI));
        for (let j=0;j<14;j++) {
          const seed=i*17+j, strand=hash(seed+340), u=hash(seed)-.5;
          const x=u*.121*w, y=(.054*u*u+.027*(strand-.5)+.008*cycle*strand)*h;
          const len=(.009+.033*hash(seed+84))*(.56+.44*height)*w;
          c.globalAlpha=amount*(.14+.49*hash(seed+66))*(1+energy*.36);
          c.lineWidth=Math.max(.48,(.00052+.00175*hash(seed+44))*h);
          c.beginPath(); c.moveTo(x,y);
          c.quadraticCurveTo(x+.28*len,y-.006*h*height,x+.61*len,y-.003*h);
          c.moveTo(x+.71*len,y-.0026*h); c.lineTo(x+len,y); c.stroke();
        }
        c.restore();
      }
      c.restore();
    }
    function render() {
      if (dead) return;
      const t = reduced.matches ? 0 : time;
      if (gpu && gpu.gl.isContextLost()) fallback();
      if (gpu) {
        c.clearRect(0,0,w,h);
        const {gl, prog, u} = gpu;
        gl.viewport(0,0,w,h); gl.useProgram(prog);
        gl.uniform1i(u('photo'),0); gl.uniform1i(u('sea'),1);
        gl.uniform2f(u('uSize'),w,h); gl.uniform2f(u('fit'),fitX,fitY);
        gl.uniform1f(u('time'),t); gl.uniform1f(u('progress'),p); gl.uniform1f(u('gust'),reduced.matches ? 0 : energy);
        gpu.draw();
      } else paper(t);
      if (p > .23) flecks(t);
    }
    const getState = () => ({ progress:p, energy, phase:p ? 'tide' : 'raw', renderBackend:gpu ? 'webgl2' : 'canvas2d' });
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
      const dx=x-drag.x, dy=y-drag.y;
      if (Math.hypot(dx,dy)>.018) drag.moved=true;
      if (drag.moved) {
        const d=drag.start===0 ? Math.hypot(dx,dy) : dx-.68*dy;
        const next=clamp(drag.start+1.45*d);
        energy=clamp(energy+Math.abs(next-p)*4); setProgress(next);
      }
      if (!down) {
        if (!drag.moved) triggerAction(p<1 ? 'reveal' : 'burst');
        drag=null; report=0;
      }
    }
    let id=null;
    function pointer(e) {
      if (e.type==='pointerdown' && id===null && e.button===0) {
        id=e.pointerId; if (e.isTrusted) canvas.setPointerCapture?.(id);
      }
      if (id!==e.pointerId) return;
      if (e.type==='pointercancel' || e.type==='lostpointercapture') { id=null; drag=null; return; }
      ui.reportUserActivity();
      const b=canvas.getBoundingClientRect(), down=e.type!=='pointerup';
      setPointer(clamp((e.clientX-b.left)/b.width),clamp((e.clientY-b.top)/b.height),down);
      if (!down) id=null;
    }
    const events=['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'];
    canvas.style.touchAction='none';
    events.forEach(k=>canvas.addEventListener(k,pointer));
    resize(container.clientWidth,container.clientHeight,Math.min(2,window.devicePixelRatio||1));
    render();
    return { resize, render, setProgress, setPointer, triggerAction, getState,
      update(dt) {
        if (dead) return;
        time+=dt; energy*=Math.exp(-dt*2.3);
        if (anim) { p=Math.min(1,p+dt*.82); if (p===1) anim=false; }
        if ((report-=dt)<=0) { report=.08; ui.reportProgress(p,getState()); }
      },
      destroy() {
        if (dead) return;
        dead=true; events.forEach(k=>canvas.removeEventListener(k,pointer));
        gpu?.destroy(); stage.destroy();
      }
    };
  }
  window.__CINEMA_V3__.registerScene('S03',{mount});
})();
