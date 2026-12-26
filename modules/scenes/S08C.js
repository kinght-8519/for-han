(() => {
  'use strict';
  const clamp = x => Math.min(1, Math.max(0, x));
  const ease = x => x * x * (3 - 2 * x);
  const smooth = (a, b, x) => ease(clamp((x - a) / (b - a)));
  const fract = x => x - Math.floor(x);
  const seed = n => fract(Math.sin(3.274 + n * 56.42) * 63143.94);
  // 从桌布下沿向栏杆浸润，左侧眼镜和侧脸所在的小片空间一起过渡。
  const water = x => .031 * Math.sin(x * 6.9 + .8) + .018 * Math.sin(x * 15.3 + 3) +
    .008 * Math.sin(x * 41) + .003 * Math.sin(x * 114 + .2);
  // 侧脸与镜腿分别测量：原片镜框投影约 (421,747)，成图约 (421,713)。
  const face=[.215,.452,.244,.178], lens=[.404,.472,.072,.052];
  function safe(x,y,r=0) {
    const d=f=>((x-f[0])/(f[2]+r/1024))**2+((y-f[1])/(f[3]+r/1536))**2;
    return smooth(1,1.76,Math.min(d(face),d(lens)));
  }
  const fragment = lib => `#version 300 es
  precision highp float;
  uniform sampler2D uRaw, uArt;
  uniform vec2 uSize;
  uniform float uP;
  out vec4 fragColor;
  ${lib}
  void main(){
    vec2 uv=vec2(gl_FragCoord.x/uSize.x,1.-gl_FragCoord.y/uSize.y);
    vec2 q=coverUV(uv,uSize.x/uSize.y,2./3.);
    vec3 a=texture(uRaw,q).rgb;
    if(uP<=0.) {fragColor=vec4(a,1.); return;}
    vec3 b=texture(uArt,q).rgb;
    if(uP>=1.) {fragColor=vec4(b,1.); return;}
    float x=uv.x;
    float river=.031*sin(x*6.9+.8)+.018*sin(x*15.3+3.)+.008*sin(x*41.)+.003*sin(x*114.+.2);
    float dist=uv.y+1.34*uP-1.17-river;
    vec4 face=vec4(${face}),lens=vec4(${lens});
    vec2 u=(uv-face.xy)/face.zw,v=(uv-lens.xy)/lens.zw;
    float outside=smoothstep(1.,1.76,min(dot(u,u),dot(v,v)));
    float wet=smoothstep(-.108,.108,dist);
    float m=mix(smoothstep(.421,.599,uP),wet,outside);
    float rim=outside*wet*(1.-wet);
    vec3 c=mix(a,b,m);
    c+=(1.-c)*vec3(.16,.085,.021)*rim;
    fragColor=vec4(c,1.);
  }`;

  function frame(img) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1536;
    const g = c.getContext('2d');
    g.fillStyle = '#171116'; g.fillRect(0, 0, 1024, 1536);
    if (!img) return c;
    g.save(); g.filter = 'blur(26px)'; g.globalAlpha = .55;
    g.drawImage(img, -142, -103, 1308, 1744); g.restore();
    const scale = Math.min(1024 / img.naturalWidth, 1536 / img.naturalHeight);
    const w = scale * img.naturalWidth, h = scale * img.naturalHeight;
    g.drawImage(img, (1024 - w) / 2, (1536 - h) / 2, w, h);
    return c;
  }
  // 成图原有灯笼和串灯的灯芯坐标，夜空与栏杆分两层对焦。
  const lanterns = [[.185,.018,46],[.095,.055,17],[.168,.093,27],[.324,.073,58],[.43,.101,21],
    [.503,.02,26],[.61,.046,19],[.704,.044,18],[.797,.012,28],
    [.385,.211,36],[.55,.195,31],[.71,.176,27],[.831,.163,22],[.916,.153,18],[.974,.145,15]];
  // 对岸坡道、江心和近处栏杆分别成像。离焦光斑的亮边柔化，边角略收成猫眼形。
  const bank=Array.from({length:38},(_,i)=>{
    const z=seed(i+41), x=seed(i+8);
    const y=.137-.106*x*x+.034*seed(i+92)+.009*Math.sin(7*x);
    return {x,y,z,phase:seed(i+78)*6.28,r:3.6+15*z*z};
  });
  function aperture(near) {
    const plate=document.createElement('canvas'); plate.width=plate.height=80;
    const ctx=plate.getContext('2d'), g=ctx.createRadialGradient(40,40,0,40,40,40);
    g.addColorStop(0,near?'#fff5d4':'#ffe4b3c2');
    g.addColorStop(.43,near?'#ffcd7ba8':'#ffc26988');
    g.addColorStop(.63,near?'#ffad544d':'#ffe2a3ae');
    g.addColorStop(.78,'#ffac483d'); g.addColorStop(1,'#ff943700');
    ctx.fillStyle=g; ctx.fillRect(0,0,80,80); return plate;
  }
  function mount(container, ctx) {
    const { shaders: S, media, ui } = ctx;
    const raw = frame(media.rawOk === false ? null : media.rawImg);
    const art = media.artOk === false ? null : media.artImg;
    let stage = S.createStagePair(container), gpu = null;
    if (location.protocol !== 'file:' && media.canUseWebGLTextures && art && media.rawImg) {
      try {
        gpu = S.initQuadGL(stage.glCanvas, fragment(S.GLSL_NOISE));
        if (!gpu || !gpu.uploadTex(raw, 0) || !gpu.uploadTex(art, 1)) throw new Error();
        const {gl}=gpu;
        for (let unit=0;unit<2;unit++) {
          gl.activeTexture(gl.TEXTURE0+unit); gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        }
      } catch {
        gpu?.destroy(); gpu = null; stage.destroy(); stage = S.createStagePair(container);
      }
    }
    const { glCanvas, fxCanvas, glowCanvas } = stage;
    const base = gpu ? null : glCanvas.getContext('2d'), fx = fxCanvas.getContext('2d');
    const distant=aperture(false), close=aperture(true);
    fxCanvas.style.mixBlendMode='screen';
    const mask = document.createElement('canvas'); mask.width = 208; mask.height = 312;
    const mg=gpu?null:mask.getContext('2d'), pixels=mg?.createImageData(mask.width,mask.height);
    const safety=gpu?null:new Float32Array(mask.width*mask.height), levels=[];
    if (!gpu) for (let i=0;i<mask.width;i++) {
      const x=(i+.5)/mask.width; levels.push(1.17+water(x));
      for (let j=0;j<mask.height;j++) safety[j*mask.width+i]=safe(x,(j+.5)/mask.height);
    }
    if (!gpu) {
      stage.enableProceduralGlow(true);
      glowCanvas.style.maskImage = 'linear-gradient(black, transparent 24%)';
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let w = 1, h = 1, p = 0, t = 0, speed = 0, pulse = 0, focus = .5, flow = .5;
    let drag = null, tween = null, dead = false, dirty = true, elapsed = 0, last = '';
    const getState = () => ({ progress: p, energy: clamp(speed + pulse), phase: !p ? 'raw' : p === 1 ? 'art' : 'wash',
      renderBackend: gpu ? 'webgl2' : 'canvas2d' });
    function report(force) {
      const state = getState(), key = `${p}:${state.energy.toFixed(2)}`;
      if (force || (elapsed >= .08 && key !== last)) {
        last = key; elapsed = 0; ui.reportProgress(p, state);
      }
    }
    function apply(v) {
      const n = clamp(Number(v) || 0);
      if (p === n) return;
      speed = n ? Math.max(speed, Math.min(1, Math.abs(n - p) * 12)) : 0;
      p = n; dirty = true;
      if (!p) pulse = 0;
      report(p === 0 || p === 1);
    }
    function setProgress(v) { tween = null; apply(v); }
    function setPointer(nx, ny, down) { focus = clamp(nx); if (p && down) speed = Math.max(speed, .12); }
    function go(to) {
      if (reduce.matches) setProgress(to);
      else tween = { from: p, to, age: 0, length: .47 + Math.abs(to - p) * 1.12 };
    }
    function triggerAction(name) {
      if (name === 'reset') { pulse = speed = 0; setProgress(0); }
      if (name === 'reveal' || name === 'burst') { go(1); if (name === 'burst') pulse = 1; }
    }
    function input(e) {
      const r = fxCanvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / Math.max(1, r.width), y = (e.clientY - r.top) / Math.max(1, r.height);
      if (e.type === 'pointerdown') {
        if (drag || e.button !== 0) return;
        ui.reportUserActivity(); tween = null; drag = { id: e.pointerId, x, y, p, axis: null };
        try { fxCanvas.setPointerCapture(e.pointerId); } catch {}
      }
      if (drag?.id !== e.pointerId) return;
      if (e.type === 'pointercancel' || e.type === 'lostpointercapture') { drag = null; return; }
      setPointer(x, y, true);
      const dx = x - drag.x, dy = drag.y - y;
      if (!drag.axis && Math.hypot(dx * r.width, dy * r.height) >= 5) {
        drag.axis = Math.abs(dx * r.width) > Math.abs(dy * r.height) ? 'x' : 'y';
        drag.dir = drag.axis === 'x' && !drag.p && dx < 0 ? -1 : 1;
      }
      if (drag.axis) {
        ui.reportUserActivity();
        apply(drag.p + (drag.axis === 'x' ? dx * drag.dir * 1.4 : dy * 1.48));
      }
      if (e.type === 'pointerup') {
        if (!drag.axis) go(p < .5 ? 1 : 0);
        drag = null;
      }
    }
    const events = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'];
    fxCanvas.style.touchAction = 'none'; events.forEach(k => fxCanvas.addEventListener(k, input));
    function resize(width, height, dpr = 1) {
      if (dead) return;
      w = Math.max(1, Math.round(width * dpr)); h = Math.max(1, Math.round(height * dpr));
      for (const c of [glCanvas, fxCanvas, glowCanvas]) {
        if (c.width !== w) c.width = w;
        if (c.height !== h) c.height = h;
      }
      dirty = true;
    }
    function update(dt) {
      if (dead) return;
      elapsed += dt; speed *= Math.exp(-dt * 4.8); pulse = Math.max(0, pulse - .52 * dt);
      if (p && !reduce.matches) { t += dt; flow += (focus - flow) * (1 - Math.exp(-dt * 3)); }
      if (tween) {
        const u = clamp((tween.age += dt) / tween.length);
        apply(tween.from + (tween.to - tween.from) * ease(u));
        if (u === 1) tween = null;
      }
      report(false);
    }
    function drawBase() {
      if (gpu) {
        const { gl, prog, u } = gpu;
        gl.viewport(0, 0, w, h); gl.useProgram(prog);
        gl.uniform1i(u('uRaw'), 0); gl.uniform1i(u('uArt'), 1);
        gl.uniform2f(u('uSize'), w, h); gl.uniform1f(u('uP'), p); gpu.draw();
        return;
      }
      if (!art || p === 0 || p === 1) { base.drawImage(art && p === 1 ? art : raw, 0, 0, w, h); return; }
      const data=pixels.data, portrait=smooth(.421,.599,p);
      for (let j=0,k=0;j<mask.height;j++) {
        const y=(j+.5)/mask.height+1.34*p;
        for (let i=0;i<mask.width;i++,k++) {
          const f=smooth(-.108,.108,y-levels[i]);
          data[4*k+3]=255*(portrait+(f-portrait)*safety[k]);
        }
      }
      mg.putImageData(pixels, 0, 0);
      base.drawImage(art, 0, 0, w, h);
      base.globalCompositeOperation = 'destination-in'; base.drawImage(mask, 0, 0, w, h);
      base.globalCompositeOperation = 'destination-over'; base.drawImage(raw, 0, 0, w, h);
      base.globalCompositeOperation = 'source-over';
    }
    const lit = (x, y) => smooth(-.04, .095, y + 1.34 * p - 1.17 - water(x));
    function glow(x, y, radius, opacity, stretch = 1) {
      opacity*=safe(x,y,radius*Math.max(1,stretch));
      if (opacity < .002) return;
      fx.save(); fx.translate(x * 1024, y * 1536); fx.scale(1, stretch);
      fx.globalAlpha = opacity;
      const g = fx.createRadialGradient(0, 0, 0, 0, 0, radius);
      g.addColorStop(0,'#fff2c7'); g.addColorStop(.42,'#ffb3546b');
      g.addColorStop(1, '#ff9b3b00'); fx.fillStyle = g;
      fx.fillRect(-radius, -radius, radius * 2, radius * 2); fx.restore();
    }
    function disc(sprite,x,y,r,a) {
      if (a<.002) return;
      const k=1-.25*(2*x-1)**2;
      fx.globalAlpha=a*safe(x,y,r);
      fx.drawImage(sprite,1024*x-k*r,1536*y-r,2*k*r,2*r);
    }
    function river() {
      // 暖空气让相邻灯芯同向微颤；栏杆和灯罩都留在成图的锚点上。
      const air=x=>Math.sin(8.4*x-t*1.38)+.34*Math.sin(22*x-t*3.27);
      for (const light of bank) {
        const {x,y,z,r,phase}=light, wave=air(x), b=Math.sin(t*(.61+.31*z)+phase);
        const dx=.009*z*(flow-.5)+.0012*wave, dy=.0008*b+.00056*wave;
        disc(distant,x+dx,y+dy,r*(1+.055*b),lit(x,y)*(.134+.054*b+.023*wave+.032*speed));
      }
      for (let i=0;i<lanterns.length;i++) {
        const [x,y,radius]=lanterns[i], wave=air(x);
        const b=.71*Math.sin(t*1.13+i*1.19)+.29*wave, light=lit(x,y);
        glow(x,y,radius*(1.69+.14*b),light*(.135+.046*b+.03*pulse));
        if (i<9) continue;
        disc(close,x+.0011*wave,y-.001*b,radius*.65,light*(.19+.062*b));
        // 电线下垂处的两三颗小灯，与灯笼的暖晕错开焦面。
        if (i===lanterns.length-1) continue;
        const [endX,endY]=lanterns[i+1];
        for (let j=1;j<=3;j++) {
          const u=j/4, sx=x+(endX-x)*u, sy=y+(endY-y)*u-.019+.016*4*u*(1-u);
          const f=Math.sin(t*1.57-11*sx+seed(i*3+j));
          disc(close,sx+.00075*wave,sy+.0007*f,(3.4+radius*.21)*(1+.11*f),lit(sx,sy)*(.37+.099*f));
        }
      }
      // 远灯在栏杆背后碎成窄水纹；避开斜穿的铜扶手和前景灯串。
      fx.save(); fx.lineCap='round'; fx.strokeStyle='#ffd186';
      for (let j=0;j<23;j++) {
        const x=304+seed(j+12)*308, y=204-25*(x-304)/308+seed(j+3)*34;
        const a=.5+.5*Math.sin(j*3.7+t*(1.05+.27*seed(j))), drift=air(x/1024)*2.4;
        fx.globalAlpha=lit(x/1024,y/1536)*a*.34; fx.lineWidth=1+1.2*a;
        fx.beginPath(); fx.moveTo(x-6*a+drift,y); fx.lineTo(x+8*a+drift,y-1.1); fx.stroke();
      }
      fx.restore();
      // 茶盏釉边的反光跟随桌灯，不增加虚构光源。
      if (lit(.52,.48)) {
        fx.globalAlpha=lit(.52,.48)*(.17+.08*Math.sin(t*2.3)); fx.lineWidth=2;
        fx.strokeStyle='#ffe3ad'; fx.beginPath(); fx.ellipse(533,735,37,17,0,.34,1.92); fx.stroke();
      }
      const lamp = lit(.634, .437);
      glow(.634, .437, 106, lamp * (.081 + .016 * Math.sin(t * 2.3)));
    }
    function steam() {
      for (let i = 0; i < 9; i++) {
        const z = seed(i + 21), q = fract(seed(i) + t * (.068 + .053 * z));
        const y = .56 - q * (.25 + .12 * z);
        const x = .686 + seed(i + 37) * .183 + .065 * q + .028 * Math.sin(q * 9 + i + t * .35) + .018 * (flow - .5);
        const a = Math.sin(q * Math.PI) * lit(x, y) * (.13 + .09 * z + .044 * pulse);
        glow(x, y, 1.8 + z * z * 4.9, a, 1.4);
      }
      // 沿桌上实有的两缕白汽上溯；弧线分层展宽，延迟的热浪只在尾梢散开。
      for (let i=0;i<2;i++) {
        const origin=i?609:737, bottom=i?566:799, top=i?401:284;
        const g=fx.createLinearGradient(0,bottom,0,top);
        g.addColorStop(0,'#ffdda800'); g.addColorStop(.43,'#ffeac9'); g.addColorStop(1,'#fff6de00');
        const breath=t*.95+i*3.2, base=lit(origin/1024,(top+bottom)/3072);
        if (!base) continue;
        fx.strokeStyle=g; fx.lineJoin='round'; fx.beginPath();
        for (let j=0;j<=34;j++) {
          const q=j/34, size=i?.4:1;
          const x=origin+size*(q*(187+44*(flow-.5))+(17+37*q)*Math.sin(q*14.6-breath)+q*18*Math.sin(q*24-2*breath));
          fx.lineTo(x,bottom+(top-bottom)*q);
        }
        for (const width of [44,19,6]) {
          fx.globalAlpha=base*(.024+.009*Math.sin(breath)); fx.lineWidth=width*(i?.52:1); fx.stroke();
        }
      }
    }
    function render() {
      if (dead) return;
      if (dirty) { drawBase(); dirty = false; }
      fx.clearRect(0, 0, w, h);
      const show = p && art && !reduce.matches;
      if (!gpu) glowCanvas.style.opacity = show ? '1' : '0';
      if (!show) return;
      fx.save(); fx.scale(w / 1024, h / 1536); fx.globalCompositeOperation = 'screen';
      river(); steam(); fx.restore();
      if (!gpu) stage.renderProceduralGlow(t, .125 * lit(.76, .19), .76, .135, [1, .64, .27], [1, .8, .53]);
    }
    function destroy() {
      if (dead) return;
      dead = true; tween = null;
      events.forEach(k => fxCanvas.removeEventListener(k, input));
      if (drag && fxCanvas.hasPointerCapture(drag.id)) fxCanvas.releasePointerCapture(drag.id);
      drag = null; gpu?.destroy(); stage.destroy(); raw.width = mask.width = distant.width = close.width = 0;
    }
    resize(container.clientWidth || 512, container.clientHeight || 768, Math.min(2, devicePixelRatio || 1));
    render(); report(true);
    return { setProgress, setPointer, triggerAction, resize, update, render, getState, destroy };
  }
  window.__CINEMA_V3__.registerScene('S08C', { mount });
})();
