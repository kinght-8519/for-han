(() => {
  'use strict';
  const clamp = x => Math.min(1, Math.max(0, x));
  const mix = (a, b, f) => a + (b - a) * f;
  const ease = x => x * x * (3 - 2 * x);
  const smooth = (a, b, x) => ease(clamp((x - a) / (b - a)));
  const fract = x => x - Math.floor(x);
  const seed = i => fract(Math.sin(i * 36.452 + .56) * 34716.52);

  // 两张竖幅各占中间一半，空白处只延伸同一张照片的虚焦色块。
  function print(img) {
    const c = document.createElement('canvas'); c.width = 1536; c.height = 1024;
    const g = c.getContext('2d');
    g.fillStyle = '#17120f'; g.fillRect(0, 0, 1536, 1024);
    if (!img) return c;
    const thumb = document.createElement('canvas'); thumb.width = 40; thumb.height = 54;
    thumb.getContext('2d').drawImage(img, 0, 0, 40, 54);
    g.save(); g.globalAlpha = .56; g.filter = 'blur(42px)';
    g.drawImage(thumb, -140, -710, 1816, 2448); g.restore();
    const k = Math.min(1536 / img.naturalWidth, 1024 / img.naturalHeight);
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    g.drawImage(img, (1536 - w) / 2, (1024 - h) / 2, w, h);
    return c;
  }

  const fragment = lib => `#version 300 es
  precision highp float;
  uniform sampler2D uFirst,uSecond,uBook;
  uniform vec2 uSize,uCenter;
  uniform vec4 uPage;
  uniform float uAlt;
  out vec4 fragColor;
  ${lib}
  void main(){
    vec2 uv=vec2(gl_FragCoord.x/uSize.x,1.-gl_FragCoord.y/uSize.y);
    vec2 q=coverUV(uv,uSize.x/uSize.y,1.5);
    vec3 art=texture(uBook,q).rgb;
    if(uPage.w<=0.) {fragColor=vec4(art,1.); return;}
    vec2 v=(uv-uCenter)*vec2(1.5,1.);
    float s=sin(uPage.y),c=cos(uPage.y);
    vec2 z=mat2(c,-s,s,c)*v/(vec2(1.5,1.)*uPage.x)+.5;
    float border=max(abs(z.y-.5)-.5,(abs(z.x-.5)-uPage.z)*1.5);
    float paper=1.-smoothstep(0.,1.1/uSize.y,border);
    vec3 raw=texture(uFirst,z).rgb;
    if(uAlt>0.) raw=mix(raw,texture(uSecond,z).rgb,uAlt);
    // 将相纸与投影先合成，再整体淡出，避免硬边像素在页内走不同分支。
    float shadow=1.-smoothstep(.0,.014,border);
    vec3 printLayer=mix(art*(1.-.13*shadow),raw,paper);
    fragColor=vec4(mix(art,printLayer,uPage.w),1.);
  }`;

  function polygon(g, points, color, width = .64) {
    g.beginPath(); g.moveTo(points[0], points[1]);
    for (let j = 2; j < points.length; j += 2) g.lineTo(points[j], points[j + 1]);
    g.closePath(); g.fillStyle = color; g.fill(); g.lineWidth = width; g.strokeStyle = '#583d30'; g.stroke();
  }
  function ink(g, x, y, u, v, width) {
    // G 笔起笔蓄墨，收锋落在折痕的尖端。
    g.fillStyle = '#634837'; g.beginPath(); g.moveTo(x, y);
    const pressure = width / Math.max(.01, Math.hypot(u-x,v-y));
    const dx=(v-y)*pressure, dy=(x-u)*pressure;
    g.quadraticCurveTo(mix(x,u,.29)+dx, mix(y,v,.29)+dy, u,v);
    g.quadraticCurveTo(mix(x,u,.34)-dx, mix(y,v,.34)-dy, x,y); g.fill();
  }
  // 先沿两条对角线压成菱形底，再挑颈、展翅；折痕在展翅前始终留在纸面。
  function fold(g, progress, beat, tip) {
    const crease=smooth(0,.46,progress), f=smooth(.35,1,progress);
    const page=1-smooth(.26,.55,progress);
    if (page > 0) {
      g.save(); g.globalAlpha*=page; g.rotate(-.71*crease); g.scale(1-.22*crease,1-.17*crease);
      polygon(g, [-24,-17, 18,-21, 25,10, 19,16, -19,21], '#fff5df');
      polygon(g, [25,10, 17,11, 19,16], '#dbbfa0', .44);
      ink(g, -17,-11, 2,-13, 1.2); ink(g, 6,-13, 15,-14, .68);
      for (let j = 0; j < 5; j++) {
        const y = -5 + j * 4.5;
        ink(g, -16 + j * .6,y, -13 + j * .6,y - .3,.72);
        ink(g, -10 + j * .6,y - .4, 6 + seed(j) * 11,y - 3,.55);
      }
      ink(g, -24,-17, 19,16,.55); ink(g, -19,21, 18,-21,.55);
      if (crease>0) {
        polygon(g,[-24,-17, -24+42*crease,-17-4*crease, -24+24*crease,-17+17*crease], '#ecdbc1',.5);
        polygon(g,[19,16, 19-38*crease,16+5*crease,19-19*crease,16-16*crease], '#e5cbaa',.5);
      }
      g.restore();
    }
    if (progress>.23 && progress<.82) {
      g.save(); g.globalAlpha*=smooth(.23,.415,progress)*(1-smooth(.52,.82,progress));
      g.scale(1-.56*f,1-.52*f);
      polygon(g,[-24,0,0,-18,23,0,0,16], '#eedabb');
      polygon(g,[-24,0,0,-18,4,0], '#fff9e9'); polygon(g,[23,0,0,16,4,0], '#c79d76');
      ink(g,0,16,4,0,.74); g.restore();
    }
    if (f <= 0) return;
    g.save(); g.globalAlpha *= smooth(0,.46,f); g.scale(.42+.58*f,.52+.48*f);
    // 肩折先动，翼尖沿弧线稍后跟上；背光远翼在纸脊后收短。
    const angle=.56+.51*tip, farAngle=.73+.43*beat;
    const wx=-5-26*f*Math.cos(angle), up=(-4-30*Math.sin(angle))*f;
    const ax=4+22*f*Math.cos(farAngle), far=(-4-23*Math.sin(farAngle))*f;
    polygon(g, [-8,1, 6,-5, ax,far, 5,6], '#ded0bf');
    polygon(g, [-3,2, ax-2,far+3, 6,5], '#c8ac94', .48);
    polygon(g, [-11,4, -32 * f,-9 * f, -2,1, 3,8], '#fff4de');
    polygon(g, [3,4, 19,-13 * f, 23,-12 * f, 13,4, 5,8], '#fff8e7');
    polygon(g, [19,-13 * f, 23,-12 * f, 29,-6 * f, 21,-9 * f], '#d6baa0');
    polygon(g, [-14,0, 3,-5, 14,3, 2,11, -8,8], '#f4e4cf', .95);
    const wing=g.createLinearGradient(wx,up,0,9), ridge=-6-3*beat;
    wing.addColorStop(0,'#fffdf3'); wing.addColorStop(.6+.1*beat,'#ffefda'); wing.addColorStop(1,'#cca481');
    polygon(g, [-12,1, wx,up, -2,ridge, 4,4, 2,10], wing, .88);
    polygon(g, [wx,up, -2,ridge, 4,4], '#eddbc2', .45);
    g.save(); g.globalAlpha*=.45+.24*tip;
    g.beginPath(); g.moveTo(wx,up); g.lineTo(-2,ridge); g.lineTo(2,3); g.closePath();
    g.fillStyle='#fffbe3'; g.fill(); g.restore();
    ink(g, 2,10, wx,up,1); ink(g, -8,8, -14,0,.8); ink(g, 3,7, 19,-13 * f,.64);
    for (let j = 0; j < 5; j++) ink(g, -9 + j,1 + j, -5 + j, -3 + j,.42);
    g.restore();
  }

  function mount(container, ctx) {
    const { shaders: S, ui, media } = ctx;
    const primary = media.rawOk === false ? null : media.rawImg;
    const alt = media.rawAltOk === false ? null : media.rawAltImg;
    const art = media.artOk === false ? null : media.artImg;
    const a = print(primary || alt), b = alt && primary ? print(alt) : a;
    // 远处小鹤在独立低分辨率焦平面绘制，前景保留笔锋。
    const farPaper=document.createElement('canvas'); farPaper.width=farPaper.height=42;
    const farInk=farPaper.getContext('2d');
    let stage = S.createStagePair(container), gpu = null;
    if (location.protocol !== 'file:' && media.canUseWebGLTextures && art && primary) {
      try {
        gpu = S.initQuadGL(stage.glCanvas, fragment(S.GLSL_NOISE));
        if (!gpu || !gpu.uploadTex(a, 0) || !gpu.uploadTex(b, 1) || !gpu.uploadTex(art, 2)) throw new Error();
        const {gl}=gpu;
        for (let unit=0;unit<3;unit++) {
          gl.activeTexture(gl.TEXTURE0+unit); gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        }
      } catch {
        gpu?.destroy(); gpu = null; stage.destroy(); stage = S.createStagePair(container);
      }
    }
    const { glCanvas, fxCanvas, glowCanvas } = stage;
    const base = gpu ? null : glCanvas.getContext('2d'), fx = fxCanvas.getContext('2d');
    if (!gpu) {
      stage.enableProceduralGlow(true);
      glowCanvas.style.maskImage = 'linear-gradient(black, transparent 16%)';
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let w = 1, h = 1, t = 0, p = 0, blend = 0, side = 0, wind = 0, px = .5, drift=.5;
    // 两版眼位坐标均归一到 1536×1024；动态相纸的保护区跟着旋转矩阵走。
    const faces=[[338,469,126,131],[519,489,172,149],[1033,462,129,125],[1221,493,144,151]];
    const originals=[[[674,517,154,181],[958,558,220,238]],[[677,396,159,160],[914,456,165,182]]];
    const zones=faces.slice();
    function safe(x,y,r) {
      let a=1;
      for (const [cx,cy,rx,ry] of zones) a=Math.min(a,smooth(1,1.28,((x-cx)/(rx+r))**2+((y-cy)/(ry+r))**2));
      return a;
    }
    let drag = null, slide = null, dissolve = null, dirty = true, dead = false, elapsed = 0, last = '';
    const getState = () => ({ progress: p, energy: clamp(wind), phase: p === 1 ? 'art' : p ? 'fold' : side ? 'rawAlt' : 'raw',
      renderBackend: gpu ? 'webgl2' : 'canvas2d' });
    function report(force) {
      const state = getState(), key = `${p}:${side}:${wind.toFixed(2)}`;
      if (force || (elapsed >= .08 && key !== last)) {
        elapsed = 0; last = key; ui.reportProgress(p, state);
      }
    }
    function apply(v) {
      const n = clamp(Number(v) || 0);
      if (p === n) return;
      wind = n ? Math.max(wind, Math.abs(n - p) * 12) : 0;
      p = n; dirty = true; report(p === 0 || p === 1);
    }
    function setProgress(v) { slide = null; apply(v); }
    function setPointer(nx, ny, down) { px = clamp(nx); if (down && p) wind = Math.max(wind, .18); }
    function go(to) {
      if (reduce.matches || to === p) setProgress(to);
      else slide = { from: p, to, t: 0, length: .3 + Math.abs(p - to) * 1.18 };
    }
    function flip() {
      if (p > 0) { go(0); return; }
      if (a === b) return;
      slide = null; side = 1 - side;
      if (reduce.matches) { blend = side; dirty = true; }
      else dissolve = { from: blend, age: 0 };
      report(true);
    }
    function triggerAction(name) {
      if (name === 'toggleRawAlt') flip();
      if (name === 'reset') {
        side = blend = wind = 0; dissolve = null; dirty = true; setProgress(0); report(true);
      }
      if (name === 'reveal' || name === 'burst') { go(1); if (name === 'burst') wind = 1; }
    }
    function input(e) {
      const rect = fxCanvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) / Math.max(1, rect.width), y = (e.clientY - rect.top) / Math.max(1, rect.height);
      if (e.type === 'pointerdown') {
        if (drag || e.button !== 0) return;
        ui.reportUserActivity(); slide = null;
        drag = { x, y, p, id: e.pointerId, dir: 0 };
        try { fxCanvas.setPointerCapture(e.pointerId); } catch {}
      }
      if (drag?.id !== e.pointerId) return;
      if (e.type === 'pointercancel' || e.type === 'lostpointercapture') { drag = null; return; }
      setPointer(x, y, true);
      const dx = x - drag.x;
      if (!drag.dir && Math.abs(dx * rect.width) >= 5) drag.dir = !drag.p && dx < 0 ? -1 : 1;
      if (drag.dir) { ui.reportUserActivity(); apply(drag.p + dx * 1.42 * drag.dir); }
      if (e.type === 'pointerup') {
        if (!drag.dir && Math.abs(y - drag.y) * rect.height < 8) flip();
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
      elapsed += dt;
      if (!reduce.matches && p) {
        t+=dt*(1+.24*clamp(wind)); drift+=(px-drift)*(1-Math.exp(-5*dt));
      }
      wind = clamp(wind) * Math.exp(-dt * 3.5);
      if (dissolve) {
        const u = reduce.matches ? 1 : clamp((dissolve.age += dt) / .62);
        // 两端缓入缓出，中段略快，缩短两张脸重叠的时间。
        blend = mix(dissolve.from, side, ease(u)+.58*(ease(ease(u))-ease(u))); dirty = true;
        if (u === 1) dissolve = null;
      }
      if (slide) {
        const r = clamp((slide.t += dt) / slide.length);
        apply(mix(slide.from, slide.to, ease(r)));
        if (r === 1) slide = null;
      }
      report(false);
    }
    // 依据成图两格相纸边线定位，让原片带着亲吻点落在对应那一页。
    function drawBase() {
      const u = art ? p : 0, k = smooth(.025, .82, u), dir = blend * 2 - 1;
      const cx=.5+(.231*dir-.006)*k, cy=.5+mix(-.062,.024,blend)*k;
      const scale=1-k*mix(.305,.266,blend), angle=-.067*dir*k;
      const half=.5-.25*smooth(0,.38,u), opacity=1-smooth(.764,.963,u);
      zones.length=faces.length;
      if (opacity>0) for (let i=0;i<2;i++) {
        if (!(i?blend:1-blend)) continue;
        for (const [x,y,rx,ry] of originals[i]) {
          const dx=(x-768)*scale,dy=(y-512)*scale;
          zones.push([cx*1536+dx*Math.cos(angle)-dy*Math.sin(angle),cy*1024+dx*Math.sin(angle)+dy*Math.cos(angle),
            rx*scale+12,ry*scale+12]);
        }
      }
      if (gpu) {
        const { gl, prog, u: loc } = gpu;
        gl.viewport(0, 0, w, h); gl.useProgram(prog);
        gl.uniform1i(loc('uFirst'), 0); gl.uniform1i(loc('uSecond'), 1); gl.uniform1i(loc('uBook'), 2);
        gl.uniform2f(loc('uSize'), w, h); gl.uniform2f(loc('uCenter'), cx, cy);
        gl.uniform4f(loc('uPage'), scale, angle, half, opacity); gl.uniform1f(loc('uAlt'), blend); gpu.draw();
        return;
      }
      if (u) base.drawImage(art, 0, 0, w, h);
      if (!opacity) return;
      base.save(); base.translate(cx * w, cy * h); base.rotate(angle); base.scale(scale, scale);
      const draw = (img, alpha) => {
        base.globalAlpha = alpha;
        base.drawImage(img, 1536 * (.5 - half), 0, 3072 * half, 1024, -w * half, -h / 2, w * half * 2, h);
      };
      if (blend < 1) draw(a, opacity * (1 - blend) / (1 - opacity * blend));
      if (blend > 0) draw(b, opacity * blend);
      base.restore();
    }
    function gateLight() {
      // 换帧时只让相纸两侧透一点暖光，中间两张竖照保持干净。
      const light=4*blend*(1-blend)*(1-smooth(0,.15,p));
      if (!light) return;
      fx.save(); fx.globalAlpha=.095*light;
      const rim=fx.createLinearGradient(0,0,w,0);
      rim.addColorStop(0,'#ef9b50'); rim.addColorStop(.214,'#ffe5b300');
      rim.addColorStop(.786,'#ffe5b300'); rim.addColorStop(1,'#ffcf88');
      fx.fillStyle=rim; fx.fillRect(0,0,w,h); fx.restore();
    }
    function cranes() {
      // 主鹤从柜门的试卷处抬头，沿书脊绕一个浅弧，跟随的纸鹤错开起飞和扇翅。
      const strength=smooth(.035,.2,p)*(1-.36*smooth(.81,1,p));
      for (let i=5;i>=0;i--) {
        const dir=i%2?-1:1, q=fract(i*.372+t*(i?.101+.021*seed(i):.091)+p*.21);
        const lift=4*q*(1-q), f=smooth(.062,.405,q);
        const z=(i?.93+.48*seed(i+23):2.15)*(.82+.24*lift);
        const start=i?552+340*seed(i):330;
        const x=mix(start,dir===1?1482:45,smooth(.14,1,q))+(drift-.5)*lift*62-44*Math.sin(q*6.28)*dir;
        const y=mix(i?204+50*seed(i+3):201,135,q)-lift*(i?63+48*seed(i+4):59)+16*Math.sin(q*10+i);
        const alpha=strength*smooth(0,.08,q)*(1-smooth(.77,1,q))*safe(x,y,43*z+22);
        if (alpha<.005) continue;
        const phase=t*(3.35+.59*z)+i*3+q*3;
        const beat=Math.sin(phase+.16*Math.cos(phase)), tip=Math.sin(phase-.38+.13*Math.cos(phase));
        fx.save(); fx.translate(x,y);
        const shade=fx.createRadialGradient(0,0,0,0,0,34*z);
        shade.addColorStop(0,'#542806'); shade.addColorStop(1,'#54280600');
        fx.save(); fx.translate(6,9+lift*16); fx.scale(1,.46); fx.fillStyle=shade;
        fx.globalAlpha=alpha*(.43-.25*lift); fx.fillRect(-35*z,-35*z,70*z,70*z); fx.restore();
        fx.scale(dir*z,z); fx.rotate(-.4+q*.55+.056*beat);
        const warm=fx.createRadialGradient(-6,-7,3,-6,-7,36);
        warm.addColorStop(0,'#fff9d5'); warm.addColorStop(.52,'#ffd5949c'); warm.addColorStop(1,'#ffc27900');
        fx.globalAlpha=alpha*(.22+.075*tip); fx.fillStyle=warm; fx.fillRect(-42,-43,72,72);
        if (i>=3) {
          farInk.clearRect(0,0,42,42); farInk.save(); farInk.translate(21,21); farInk.scale(.52,.52);
          fold(farInk,f,beat,tip); farInk.restore();
          fx.globalAlpha=.65*alpha; fx.drawImage(farPaper,-40,-40,80,80);
        } else { fx.globalAlpha=alpha; fold(fx,f,beat,tip); }
        fx.restore();
      }
    }
    function render() {
      if (dead) return;
      if (dirty) { drawBase(); dirty = false; }
      fx.clearRect(0, 0, w, h);
      if (dissolve && !reduce.matches) gateLight();
      const show = p && art && !reduce.matches;
      if (!gpu) glowCanvas.style.opacity = show ? '1' : '0';
      if (!show) return;
      fx.save(); fx.scale(w / 1536, h / 1024);
      cranes(); fx.restore();
      if (!gpu) stage.renderProceduralGlow(t, .105 * Math.sin(p * Math.PI), .42, .16, [1, .78, .51], [1, .96, .88]);
    }
    function destroy() {
      if (dead) return;
      dead = true; slide = dissolve = null;
      events.forEach(k => fxCanvas.removeEventListener(k, input));
      if (drag && fxCanvas.hasPointerCapture(drag.id)) fxCanvas.releasePointerCapture(drag.id);
      drag = null; gpu?.destroy(); stage.destroy(); a.width = b.width = farPaper.width = 0;
    }
    resize(container.clientWidth || 768, container.clientHeight || 512, Math.min(2, devicePixelRatio || 1));
    render(); report(true);
    return { setProgress, setPointer, triggerAction, resize, update, render, getState, destroy };
  }
  window.__CINEMA_V3__.registerScene('S06', { mount });
})();
