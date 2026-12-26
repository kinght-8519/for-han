(() => {
  'use strict';

  const clamp = x => Math.min(1, Math.max(0, x));
  const ease = x => x * x * (3 - 2 * x);
  const smooth = (a, b, x) => ease(clamp((x - a) / (b - a)));
  const fract = x => x - Math.floor(x);
  const seed = i => fract(Math.sin(i * 17.139 + 6.1) * 41971.4);
  // 两条路径共用同一条纸纤维断面；在双人脸部区域，整块人像同时显影。
  const edge = y => .026 * Math.sin(10 * y) + .014 * Math.sin(27 * y + 2) +
    .006 * Math.sin(78 * y) + .0033 * Math.sin(213 * y) + .0018 * Math.sin(571 * y + 2);
  // 合并原片与母版的脸部轮廓；镜腿分别延伸至 x=301..687 和 650..974。
  const faces = [[.315,.566,.139,.234],[.53,.624,.124,.201]];
  const safe = (x,y) => {
    let a=1;
    for (const [cx,cy,rx,ry] of faces) a=Math.min(a,smooth(1,1.62,((x-cx)/rx)**2+((y-cy)/ry)**2));
    return a;
  };
  const fragment = lib => `#version 300 es
  precision highp float;
  uniform sampler2D uPhoto, uArt;
  uniform vec2 uSize;
  uniform float uP, uMotion;
  out vec4 fragColor;
  ${lib}
  void main() {
    vec2 uv = vec2(gl_FragCoord.x/uSize.x, 1.-gl_FragCoord.y/uSize.y);
    // 视口已按母版锁定，物理像素取整不应再削掉窄边。
    vec2 q = coverUV(uv, 1.5, 1.5);
    vec3 a = texture(uPhoto,q).rgb;
    if(uP<=0.) { fragColor=vec4(a,1.); return; }
    vec3 b = texture(uArt,q).rgb;
    if(uP>=1.) { fragColor=vec4(b,1.); return; }
    float y=uv.y;
    float tear=.026*sin(10.*y)+.014*sin(27.*y+2.)+.006*sin(78.*y)+.0033*sin(213.*y)+.0018*sin(571.*y+2.);
    vec4 left=vec4(${faces[0]}),right=vec4(${faces[1]});
    vec2 l=(uv-left.xy)/left.zw, rFace=(uv-right.xy)/right.zw;
    float clearZone=smoothstep(1.,1.62,min(dot(l,l),dot(rFace,rFace)));
    float d=uP*1.12-.06+tear-uv.x;
    float m=mix(smoothstep(.38,.51,uP),smoothstep(-.002,.002,d),clearZone);
    float rim=(1.-smoothstep(.002,.038,abs(d)))*clearZone*uMotion;
    if(rim>0.) {
      vec2 r=vec2(.0028*rim,0.);
      vec2 v=vec2(0.,r.x*1.5);
      vec3 lo=texture(uArt,q-r).rgb, hi=texture(uArt,q+r).rgb;
      vec3 blur=.25*(lo+hi+texture(uArt,q+v).rgb+texture(uArt,q-v).rgb);
      b=mix(b,blur*.72+vec3(hi.r,b.g,lo.b)*.28,rim);
      a=mix(a,texture(uPhoto,q-r).rgb,.34*rim);
    }
    fragColor=vec4(mix(a,b,m),1.);
  }`;

  // 原片 4:3：只在左右缺口铺一层同源虚焦，中心保留整个取景框。
  function frame(img) {
    const c = document.createElement('canvas');
    c.width = 1536; c.height = 1024;
    const g = c.getContext('2d');
    g.fillStyle = '#100f12'; g.fillRect(0, 0, c.width, c.height);
    if (!img) return c;
    const k = Math.min(c.width / img.naturalWidth, c.height / img.naturalHeight);
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    g.save(); g.globalAlpha = .58; g.filter = 'blur(26px)';
    g.drawImage(img, -85, -128, 1706, 1280); g.restore();
    g.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h);
    return c;
  }

  function mount(container, ctx) {
    const { shaders: S, media, ui } = ctx;
    const photo = frame(media.rawOk === false ? null : media.rawImg);
    const art = media.artOk === false ? null : media.artImg;
    let stage = S.createStagePair(container), gpu = null;
    if (location.protocol !== 'file:' && media.canUseWebGLTextures && art && media.rawImg) {
      try {
        gpu = S.initQuadGL(stage.glCanvas, fragment(S.GLSL_NOISE));
        if (!gpu || !gpu.uploadTex(photo, 0) || !gpu.uploadTex(art, 1)) throw new Error();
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
    const fx = fxCanvas.getContext('2d');
    const base = gpu ? null : glCanvas.getContext('2d');
    const mask = document.createElement('canvas');
    mask.width = 768; mask.height = 512;
    const mc = gpu ? null : mask.getContext('2d');
    // 安全印版在装片时一次生成，帧内只走纸沿，避免逐帧跑近四十万次距离判断。
    const shield=document.createElement('canvas'); shield.width=768; shield.height=512;
    const sc=shield.getContext('2d');
    for (const [x,y,rx,ry] of faces) {
      sc.save(); sc.translate(x*768,y*512); sc.scale(rx*768,ry*512);
      const g=sc.createRadialGradient(0,0,1,0,0,Math.sqrt(1.62));
      for (let i=0;i<=8;i++) {
        const r=1+(Math.sqrt(1.62)-1)*i/8;
        g.addColorStop(i/8,`rgba(255,255,255,${1-smooth(1,1.62,r*r)})`);
      }
      sc.fillStyle=g; sc.fillRect(-1.28,-1.28,2.56,2.56); sc.restore();
    }
    const seam=new Path2D(), strip=new Path2D(), hairs=new Path2D(), pulp=new Path2D();
    const profile=new Float32Array(1025);
    for (let j=0;j<=1024;j++) {
      const x=profile[j]=1536*edge(j/1024), n=seed(j);
      seam.lineTo(x,j); strip.lineTo(x,j); pulp.lineTo(x+1+3*n,j);
      if (!(j%3)) { hairs.moveTo(x,j); hairs.quadraticCurveTo(x-5,j+1,x-2-14*n,j+seed(j+41)*6-3); }
    }
    for (let j=1024;j>=0;j-=2) pulp.lineTo(1536*edge(j/1024)-3-3*seed(j+23),j);
    pulp.closePath(); strip.lineTo(-1800,1024); strip.lineTo(-1800,0); strip.closePath();
    if (!gpu) {
      stage.enableProceduralGlow(true);
      glowCanvas.style.maskImage = 'linear-gradient(black, transparent 31%)';
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const dust = Array.from({ length: 32 }, (_, i) => [seed(i), seed(i + 60), seed(i + 120), seed(i + 180)]);
    let w = 1, h = 1, p = 0, t = 0, speed = 0, flash = 0, pointer = .5;
    let drag = null, tween = null, dirty = true, dead = false, reportTime = 0, last = '';
    let tension=0, pull=0;
    const state = () => ({ progress: p, energy: clamp(speed + flash), phase: p === 0 ? 'raw' : p === 1 ? 'art' : 'peel',
      renderBackend: gpu ? 'webgl2' : 'canvas2d' });
    function report(force) {
      const s = state(), key = `${p}:${s.energy.toFixed(2)}`;
      if (force || (reportTime >= .08 && key !== last)) {
        reportTime = 0; last = key; ui.reportProgress(p, s);
      }
    }
    function apply(x) {
      const n = clamp(Number(x) || 0);
      if (p === n) return;
      speed = n === 0 ? 0 : Math.max(speed, Math.min(1, Math.abs(n - p) * 16));
      p = n; dirty = true;
      if (p === 0) flash=tension=pull=0;
      report(p === 0 || p === 1);
    }
    function setProgress(x) { tween = null; apply(x); }
    function setPointer(nx, ny, down) { pointer = clamp(ny); if (down && p) speed = Math.max(speed, .12); }
    function animate(to) {
      if (reduce.matches) setProgress(to);
      else tween = { from: p, to, age: 0, duration: .38 + Math.abs(to - p) * .88 };
    }
    function triggerAction(name) {
      if (name === 'reset') { flash = speed = 0; setProgress(0); }
      if (name === 'reveal' || name === 'burst') { animate(1); if (name === 'burst') flash = 1; }
    }
    function input(e) {
      const rect = fxCanvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) / Math.max(1, rect.width);
      const y = (e.clientY - rect.top) / Math.max(1, rect.height);
      if (e.type === 'pointerdown') {
        if (drag || e.button !== 0) return;
        ui.reportUserActivity(); tween = null;
        drag = { id: e.pointerId, x, y, p, dir: 0 };
        try { fxCanvas.setPointerCapture(e.pointerId); } catch {}
      }
      if (drag?.id !== e.pointerId) return;
      if (e.type === 'pointercancel' || e.type === 'lostpointercapture') { drag = null; return; }
      setPointer(x, y, true);
      const dx = x - drag.x;
      if (!drag.dir && Math.abs(dx * rect.width) > 4) drag.dir = drag.p === 0 && dx < 0 ? -1 : 1;
      if (drag.dir) { ui.reportUserActivity(); apply(drag.p + drag.dir * dx * 1.38); }
      if (e.type === 'pointerup') {
        if (!drag.dir && Math.abs(y - drag.y) * rect.height < 8) animate(p < .5 ? 1 : 0);
        drag = null;
      }
    }
    const events = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'];
    fxCanvas.style.touchAction = 'none';
    events.forEach(k => fxCanvas.addEventListener(k, input));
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
      reportTime += dt; speed *= Math.exp(-dt * 6); flash = Math.max(0, flash - dt * .74);
      if (!reduce.matches && p > 0) {
        t += dt;
        // 指下胶层张开，松手后纸背有一次小幅回落。只有纸边形变，影像始终贴合母版。
        const target=clamp(.82*speed+(drag?.dir ? .25 : 0));
        const decay=Math.exp(-12*dt), s=Math.sin(16*dt)/16, c=Math.cos(16*dt), d=tension-target;
        tension=target+decay*(d*c+(pull+12*d)*s);
        pull=decay*(pull*c-(400*d+12*pull)*s);
      }
      if (tween) {
        const u = clamp((tween.age += dt) / tween.duration);
        apply(tween.from + (tween.to - tween.from) * ease(u));
        if (u === 1) tween = null;
      }
      report(false);
    }
    function drawBase() {
      if (gpu) {
        const { gl, prog, u } = gpu;
        gl.viewport(0, 0, w, h); gl.useProgram(prog);
        gl.uniform1i(u('uPhoto'), 0); gl.uniform1i(u('uArt'), 1);
        gl.uniform2f(u('uSize'), w, h); gl.uniform1f(u('uP'), p);
        gl.uniform1f(u('uMotion'), reduce.matches ? 0 : 1); gpu.draw();
        return;
      }
      if (!art || !p || p === 1) { base.drawImage(art && p === 1 ? art : photo, 0, 0, w, h); return; }
      mc.clearRect(0,0,768,512); mc.save(); mc.scale(.5,.5);
      mc.translate((p*1.12-.06)*1536,0); mc.fillStyle='#fff'; mc.fill(strip); mc.restore();
      mc.save(); mc.globalCompositeOperation='destination-out'; mc.drawImage(shield,0,0);
      mc.globalCompositeOperation='lighter'; mc.globalAlpha=smooth(.38,.51,p); mc.drawImage(shield,0,0); mc.restore();
      base.drawImage(art, 0, 0, w, h);
      base.globalCompositeOperation = 'destination-in'; base.drawImage(mask, 0, 0, w, h);
      base.globalCompositeOperation = 'destination-over'; base.drawImage(photo, 0, 0, w, h);
      base.globalCompositeOperation = 'source-over';
    }
    function paper(r) {
      const opacity = smooth(0, .07, p) * (1 - smooth(.93, 1, p));
      if (!opacity) return;
      fx.save(); fx.lineCap='round'; fx.lineJoin='round'; fx.globalAlpha=opacity;
      // 裂口下方先见阴影，再露出墙纸背面的粉色胶层、纤维和卷翘处的窄亮面。
      fx.save(); fx.translate(1536*r,0);
      const curl=reduce.matches?0:clamp(tension), center=pointer*1024;
      for (const [dx,dy,width,ink] of [[-10-4*curl,6,31+11*curl,'#50271d1c'],[-8,3,17+4*curl,'#451d1725'],
          [-5,1,7,'#3813114f'],[4,0,11,'#c979628c']]) {
        fx.save(); fx.translate(dx,dy); fx.strokeStyle=ink; fx.lineWidth=width; fx.stroke(seam); fx.restore();
      }
      // 卷边从胶层到亮脊再翻回阴面，沿手指所在的纸段张开，两端仍粘着墙。
      const fold=new Path2D(), ridge=new Path2D();
      for (let j=0;j<=1024;j+=4) {
        const d=(j-center)/205, lift=8+2*seed(j>>5)+curl*(4+22/(1+d*d));
        fold.lineTo(profile[j]+lift,j); ridge.lineTo(profile[j]+lift*.72,j);
      }
      for (let j=1024;j>=0;j-=4) fold.lineTo(profile[j],j);
      fold.closePath();
      fx.fillStyle='#df9579'; fx.fill(fold); fx.save(); fx.clip(fold);
      fx.lineWidth=11+curl*10; fx.strokeStyle='#ffdbb7'; fx.stroke(ridge);
      fx.lineWidth=3.3+curl*1.7; fx.strokeStyle='#fff6d7'; fx.stroke(ridge);
      fx.lineWidth=6; fx.strokeStyle='#99594688'; fx.stroke(fold); fx.restore();
      fx.fillStyle='#fff4db'; fx.fill(pulp); fx.strokeStyle='#fffbe5e6'; fx.lineWidth=1.14; fx.stroke(hairs); fx.restore();
      for (let i = 0; i < 14; i++) {
        const y = i < 8 ? .31 + .052 * seed(i) : .87 + seed(i) * .105;
        const x = r + edge(y), len = .038 + seed(i + 45) * .126;
        const a = Math.min(safe(x - len, y), safe(x, y), safe(x - len / 2, y));
        if (!a || (y < .4 && x > .19 && x < .88)) continue;
        const g = fx.createLinearGradient((x - len) * 1536, 0, x * 1536, 0);
        g.addColorStop(0, '#fff5cf00'); g.addColorStop(.76, '#fff5cf'); g.addColorStop(1, '#fff5cf00');
        fx.globalAlpha = a * opacity * (.36 + .38 * speed); fx.strokeStyle = g; fx.lineWidth = 1.3;
        fx.beginPath(); fx.moveTo((x - len) * 1536, (y + len * .13) * 1024); fx.lineTo(x * 1536, y * 1024); fx.stroke();
      }
      fx.restore();
    }
    // 原画车窗的逆透视斜率与两枚前灯。光从远端车厢掠过，沿桥轨收走。
    const windows=[[685,398,7,15],[704,391,9,16],[728,386,10,18],[745,382,11,19],[766,377,15,21],
      [782,373,12,20],[797,368,13,20],[816,365,16,24],[836,358,19,25],[923,343,15,27],[944,342,17,28],[971,342,19,28]];
    function breath(r,pass) {
      // 桥面上方的水汽只随车头亮起；斜掠的散焦花影留在天光和车身旁。
      const reveal=smooth(.61,.78,r), beam=Math.exp(-(((pass-.98)*4.1)**2));
      if (!reveal) return;
      fx.save(); fx.globalCompositeOperation='screen';
      fx.save(); fx.translate(964+16*beam,410); fx.rotate(-.12); fx.scale(1,.32);
      const vapor=fx.createRadialGradient(0,0,0,0,0,175);
      vapor.addColorStop(0,'#fff4dd'); vapor.addColorStop(.43,'#ffe9d7ad'); vapor.addColorStop(1,'#ffe5da00');
      fx.fillStyle=vapor; fx.globalAlpha=reveal*(.064+.18*beam+.047*speed); fx.fillRect(-175,-175,350,350); fx.restore();
      for (let i=0;i<5;i++) {
        const [offset,phase,depth]=dust[i+23], q=fract(t*(.092+.045*depth)+phase+p*.45);
        const x=733+offset*161+q*226, y=422-216*q-62*offset;
        const a=reveal*smooth(.015,.09,r-x/1536)*Math.sin(Math.PI*q)**2*safe(x/1536,y/1024);
        if (a<.005) continue;
        fx.save(); fx.translate(x,y); fx.rotate(-.75); fx.scale(1,.5);
        const radius=13+26*depth, g=fx.createRadialGradient(0,0,0,0,0,radius);
        g.addColorStop(0,'#ffe2db'); g.addColorStop(.46,'#ffb4c5b0'); g.addColorStop(1,'#ff98bc00');
        fx.globalAlpha=a*(.22+.18*beam); fx.fillStyle=g; fx.fillRect(-radius,-radius,radius*2,radius*2); fx.restore();
      }
      fx.restore();
    }
    function train(r) {
      const u=fract(.105*t+.57*p), pass=u*1.54-.2;
      if (r<.415) return;
      breath(r,pass);
      fx.save(); fx.globalCompositeOperation='lighter';
      for (const [x,y,w,h] of windows) {
        const a=smooth(0,.07,r-x/1536)*safe(x/1536,y/1024);
        if (!a) continue;
        const light=Math.exp(-25*((x-685)/295-pass)**2);
        fx.save(); fx.translate(x,y); fx.transform(1,x<890?-.23:-.035,.04,1,0,0);
        fx.fillStyle='#ffe1a0'; fx.globalAlpha=a*(.035+.35*light); fx.fillRect(-w/2,-h/2,w,h); fx.restore();
      }
      const flare=smooth(.626,.69,r)*Math.exp(-(((u-.785)*12)**2));
      if (flare>.001) for (const x of [935,983]) {
        const g=fx.createRadialGradient(x,381,1,x,381,27);
        g.addColorStop(0,'#fff9ce'); g.addColorStop(.28,'#ffc36970'); g.addColorStop(1,'#fca04100');
        fx.globalAlpha=flare*.62; fx.fillStyle=g; fx.fillRect(x-27,354,54,54);
      }
      const rail=866+243*pass, g=fx.createLinearGradient(rail-84,0,rail+24,0);
      g.addColorStop(0,'#ffd6a000'); g.addColorStop(.83,'#fffad3'); g.addColorStop(1,'#ffd6a000');
      fx.globalAlpha=.67*smooth(.605,.711,r); fx.lineWidth=2; fx.strokeStyle=g;
      fx.beginPath(); fx.moveTo(863,443); fx.lineTo(1091,453); fx.stroke(); fx.restore();
    }
    function spring(r) {
      const flow = reduce.matches ? 0 : t + p * .84;
      for (let i = 0; i < dust.length; i++) {
        const [a, b, depth, turn] = dust[i];
        const z = .36 + depth * depth, q = fract(b + flow * (.042 + z * .057));
        const x = fract(a + flow * (.072 + z * .094) + .021 * Math.sin(q * 9 + i));
        const y = q * 1.12 - .06 + (pointer - .5) * .027 * z;
        const alpha = smooth(0, .1, p) * smooth(-.018, .095, r - x) * safe(x, y) *
          smooth(0, .046, Math.min(x, 1 - x, q, 1 - q)) * (.62 + flash * .28);
        if (alpha <= .003 || (x > .72 && y < .298 && y > .112)) continue;
        fx.save(); fx.translate(x * 1536, y * 1024); fx.globalAlpha = alpha;
        if (i < 24) {
          fx.rotate(turn * 7 - flow * (.9 + depth)); fx.scale(z, z * (.28 + .72 * Math.abs(Math.sin(flow * 2 + i))));
          fx.fillStyle = i % 2 ? '#ffd0db' : '#fff0f1'; fx.strokeStyle = '#e68b9977'; fx.lineWidth = .8;
          fx.beginPath(); fx.moveTo(-13, 0); fx.bezierCurveTo(-4, -9, 12, -10, 11, -2);
          fx.lineTo(7, 0); fx.quadraticCurveTo(16, 6, 6, 7); fx.quadraticCurveTo(-4, 9, -13, 0); fx.fill(); fx.stroke();
          fx.beginPath(); fx.moveTo(-12, 0); fx.quadraticCurveTo(-5, 2, 5, 0); fx.stroke();
        } else {
          const g = fx.createRadialGradient(0, 0, 0, 0, 0, 7 * z);
          g.addColorStop(0, '#fff9e7'); g.addColorStop(.28, '#ffe3ae99'); g.addColorStop(1, '#ffe3ae00');
          fx.fillStyle = g; fx.fillRect(-10, -10, 20, 20);
        }
        fx.restore();
      }
    }
    function render() {
      if (dead) return;
      if (dirty) { drawBase(); dirty = false; }
      fx.clearRect(0, 0, w, h);
      if (!gpu) glowCanvas.style.opacity = p && art && !reduce.matches ? '1' : '0';
      if (!p || !art) return;
      const r = p * 1.12 - .06;
      fx.save(); fx.scale(w / 1536, h / 1024);
      paper(r); if (!reduce.matches) { train(r); spring(r); }
      fx.globalCompositeOperation='destination-out'; fx.drawImage(shield,0,0,1536,1024); fx.restore();
      if (!gpu && !reduce.matches) stage.renderProceduralGlow(t, .105 * p, clamp(r), .16, [1, .78, .69], [1, .7, .76]);
    }
    function destroy() {
      if (dead) return;
      dead = true; tween = null;
      events.forEach(k => fxCanvas.removeEventListener(k, input));
      if (drag && fxCanvas.hasPointerCapture(drag.id)) fxCanvas.releasePointerCapture(drag.id);
      drag = null; gpu?.destroy(); stage.destroy(); photo.width=mask.width=shield.width=0;
    }
    resize(container.clientWidth || 768, container.clientHeight || 512, Math.min(2, devicePixelRatio || 1));
    render(); report(true);
    return { setProgress, setPointer, triggerAction, resize, update, render, getState: state, destroy };
  }
  window.__CINEMA_V3__.registerScene('S08B', { mount });
})();
