(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const sat = x => Math.max(0, Math.min(1, x));
  const smooth = x => (x = sat(x), x * x * (3 - 2 * x));
  const usable = img => img && (img.naturalWidth ?? img.width) > 0;

  // 还原至 1024×1536 后的眼位：原片 (252,655) (839,746)，成图 (370,411) (824,701)。
  // 双人各有两版轮廓。额外留出纤维、落影、斜切采样和镜腿的余量。
  const faces = [[365,420,87,108],[254,659,53,62],[842,750,208,239],[837,730,207,237]];
  function safe(x,y,r=0) {
    let a=1;
    for (const [cx,cy,rx,ry] of faces) a=Math.min(a,smooth((Math.hypot((x-cx)/(rx+r),(y-cy)/(ry+r))-1)*5));
    return a;
  }
  // 两条纸沿用同一张逐行轮廓表。上下两层纤维、纸厚与背光只在切口附近着色。
  const fragment = helpers => `#version 300 es
  precision highp float;
  uniform vec2 uSize, uFit;
  uniform float uP, uBlend;
  uniform sampler2D uPhoto, uArt, uProfile;
  out vec4 color;
  ${helpers}
  vec2 edges(float y){
    vec4 v=texture(uProfile,vec2(.5,y));
    return vec2(dot(v.rg,vec2(256.,1.)),dot(v.ba,vec2(256.,1.)))/257.*2.-.5;
  }
  vec3 paper(vec3 a,vec3 b,float d,float shadow,vec2 pt){
    if(d>25.) return b;
    if(d< -62.) return a;
    float fibre=hash21(floor(pt*vec2(.52,1.4)))-.5;
    float fluff=vnoise(pt*vec2(.21,.66))-.5;
    float cut=d+fibre*2.1+fluff*3.7;
    float ridge=exp(-abs(d-3.)*.28);
    // 斜照的软投影随上方纸沿，接触阴影只贴着当地纤维根部。
    float castShade=exp(-abs(shadow+15.)*.063)*smoothstep(-62.,-36.,d);
    float contact=exp(-abs(cut+9.)*.26);
    float thread=smoothstep(.31,.65,fibre+fluff*.65)*exp(-abs(d+9.)*.15);
    a*=1.-.23*castShade-.29*contact;
    a+=vec3(1.,.68,.32)*(.075*castShade+.41*thread);
    vec3 pulp=vec3(.964,.927,.85)*(1.+fluff*.135+fibre*.084);
    vec3 c=mix(a,pulp*vec3(.74,.69,.60),smoothstep(-9.,-7.7,cut));
    c=mix(c,pulp+vec3(.14,.075,.022)*(.5+fibre),smoothstep(-6.,-4.7,cut-2.*fibre));
    c=mix(c,b,smoothstep(2.8,4.4,cut+fluff));
    return c+vec3(1.,.92,.72)*ridge*.15-b*.085*exp(-abs(d-9.)*.26);
  }
  void main(){
    vec2 uv=gl_FragCoord.xy/uSize; uv.y=1.-uv.y;
    vec2 q=(uv-.5)/uFit+.5;
    vec3 photo=texture(uPhoto,q).rgb;
    if(any(greaterThan(abs(q-.5),vec2(.5)))) photo=vec3(.922,.898,.851);
    vec3 art=texture(uArt,coverUV(uv,2./3.,2./3.)).rgb;
    if(uP<=0.) {color=vec4(photo,1.);return;}
    if(uP>=1.) {color=vec4(art,1.);return;}
    vec2 d=(uv.x-edges(uv.y))*1024.;
    vec2 shadow=(uv.x-edges(uv.y-.004))*1024.;
    vec2 pt=uv*vec2(1024.,1536.);
    vec3 c=paper(art,photo,d.x,shadow.x,pt);
    if(uBlend>0.) c=mix(c,paper(art,photo,d.y,shadow.y,pt),uBlend);
    color=vec4(c,1.);
  }`;

  function mount(container, ctx) {
    const { shaders: S, media, ui, audio } = ctx;
    const { rawImg, artImg } = media;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let stage = S.createStagePair(container), gpu = null;
    const rows = 1536, lookup = new ImageData(1, rows);
    if (location.protocol !== 'file:' && media.canUseWebGLTextures && usable(rawImg) && usable(artImg)) {
      try {
        gpu = S.initQuadGL(stage.glCanvas, fragment(S.GLSL_NOISE));
        if (!gpu || [rawImg, artImg, lookup].some((img, i) => gpu.uploadTex(img, i) === false)) throw Error();
        const {gl}=gpu;
        for (let unit=0;unit<2;unit++) {
          gl.activeTexture(gl.TEXTURE0+unit); gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        }
      } catch {
        gpu?.destroy(); gpu = null; stage.destroy(); stage = S.createStagePair(container);
      }
    }
    const { glCanvas: base, fxCanvas: surface, glowCanvas } = stage;
    const fx = surface.getContext('2d'), c = gpu ? null : base.getContext('2d');
    if (!gpu) {
      stage.enableProceduralGlow(true);
      glowCanvas.style.clipPath = 'inset(0 0 80% 0)';
    }
    let dead = false, dirty = true, p = 0, energy = 0, timer = 0, age = 0, animation = null;
    let dpi = 1, fitX = 1, fitY = 1, blend = 0;
    let knob = null, unbindKnob = null, drag = null, lastAngle = null;
    const rough = new Float32Array(rows), fibre = new Float32Array(rows);
    const front = new Float32Array(rows), back = new Float32Array(rows);
    for (let i = 0; i < rows; i++) {
      const y = (i + .5) / rows;
      rough[i] = .048*S.fbm1(y*5.2, 17) + .018*S.fbm1(y*29, 9) + .006*S.fbm1(y*183, 42);
      fibre[i] = S.hash1(i + 61);
    }
    // 两版眼位在同一时刻交接；把棉纸边约束在保护区外，两侧留出柔顺的弧形肩部。
    const seams=[.302,.813], guards=faces.map(([cx,cy,rx,ry],k)=>{
      const spans=new Float32Array(rows), weights=new Float32Array(rows);
      for (let i=0;i<rows;i++) {
        const h=Math.abs(i-cy)/(ry+48);
        spans[i]=(rx+48)*Math.sqrt(Math.max(0,1-h*h))/1024;
        weights[i]=1-smooth((h-1)/.32);
      }
      return {pivot:seams[k>>1],center:cx/1024,spans,weights};
    });
    function edge(i,x,right) {
      const y=(i+.5)/rows, tooth=(fibre[i]-.5)*.003;
      let v=x+.17*(y-.5)+rough[i]+tooth;
      for (const g of guards) {
        if (!g.weights[i]) continue;
        const side=Math.abs(x-g.pivot)<.014 ? right : x>g.pivot;
        const limit=side ? Math.max(v,g.center+g.spans[i]) : Math.min(v,g.center-g.spans[i]);
        v+=(limit-v)*g.weights[i];
      }
      return v;
    }
    function profile() {
      const x=1.32*p-.16;
      const near=seams.find(cx=>Math.abs(x-cx)<.014);
      blend=near ? smooth((x-near+.014)/.028) : 0;
      for (let i = 0; i < rows; i++) {
        const l = front[i] = edge(i,x,false), r = back[i] = near ? edge(i,x,true) : l;
        if (!gpu) continue;
        const a = Math.round((l+.5)*32767.5), b = Math.round((r+.5)*32767.5);
        const data = lookup.data, j = i*4;
        data[j] = a >> 8; data[j+1] = a & 255; data[j+2] = b >> 8; data[j+3] = b & 255;
      }
      if (gpu) {
        const gl = gpu.gl;
        gl.activeTexture(gl.TEXTURE2);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, lookup);
      }
    }
    function drawGL() {
      const { gl, prog, u } = gpu;
      gl.useProgram(prog); gl.viewport(0,0,base.width,base.height);
      gl.uniform1i(u('uPhoto'),0); gl.uniform1i(u('uArt'),1); gl.uniform1i(u('uProfile'),2);
      gl.uniform2f(u('uSize'),base.width,base.height); gl.uniform2f(u('uFit'),fitX,fitY);
      gl.uniform1f(u('uBlend'),blend); gl.uniform1f(u('uP'),p); gpu.draw();
    }
    function cut2D(curve, alpha) {
      if (!alpha) return;
      const line = new Path2D(), pulp = new Path2D(), loose = new Path2D();
      const stride = Math.min(3,Math.max(1,Math.floor(rows/base.height)));
      for (let i = 0; i < rows; i += stride) {
        const x = curve[i]*1024, n = fibre[i];
        line.lineTo(x,i);
        if (i % 3 === 0) {
          pulp.moveTo(x+1,i); pulp.quadraticCurveTo(x-6,i-1,x-5-10*n,i+5*n-1);
          if (n>.7) { loose.moveTo(x-3,i); loose.quadraticCurveTo(x-13,i-4,x-19*n,i+fibre[i>>1]*9-3); }
        }
      }
      line.lineTo(curve[rows-1]*1024,rows);
      const sheet = new Path2D(line);
      sheet.lineTo(-2,rows); sheet.lineTo(-2,0); sheet.closePath();
      c.save(); c.globalAlpha = alpha; c.clip(sheet); c.drawImage(artImg,0,0,1024,rows); c.restore();
      c.save(); c.globalAlpha = alpha; c.lineJoin = 'round';
      for (const [dx,dy,width,color] of [[-15,6,41,'#45251412'],[-15,6,23,'#52260e1b'],[-10,1,11,'#34160629'],
          [-9,0,5,'#3519033e'],[-2,0,12,'#b6a488'],[-1,0,9,'#f3e7d1'],[2,0,2,'#fffaf0'],[7,0,3,'#381a0718']]) {
        c.save(); c.translate(dx,dy); c.strokeStyle = color; c.lineWidth = width; c.stroke(line); c.restore();
      }
      c.strokeStyle = '#fff7e7da'; c.lineWidth = 1.12; c.stroke(pulp);
      c.globalCompositeOperation='screen'; c.strokeStyle='#ffc3698f'; c.lineWidth=2.6; c.stroke(loose); c.restore();
    }
    function drawCanvas() {
      c.fillStyle = '#ebe5d9'; c.fillRect(0,0,1024,rows);
      if (p < 1 && usable(rawImg)) c.drawImage(rawImg,512*(1-fitX),768*(1-fitY),1024*fitX,rows*fitY);
      if (!usable(artImg) || !p) return;
      if (p === 1) c.drawImage(artImg,0,0,1024,rows);
      else { cut2D(front,1); if (blend) cut2D(back,blend); }
    }
    // 灯点取自成图棚檐，不在原照空处点灯。
    const bulbs = [[68,317],[126,302],[158,299],[212,288],[272,273],[323,261],[389,236],[453,217],[509,196],[572,170],[625,148],[705,123]];
    function lights() {
      fx.clearRect(0,0,1024,rows);
      if (!p || reduced.matches || !usable(artImg)) return;
      fx.save(); fx.globalCompositeOperation = 'lighter';
      for (const [x,y] of bulbs) {
        const behind = front[y]*1024-x, a = smooth((behind-6)/30);
        if (!a) continue;
        const r = 26 + 14*Math.exp(-Math.abs(behind-40)/46);
        const g = fx.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,'#fff5cc'); g.addColorStop(.28,'#ffbc557d'); g.addColorStop(1,'#ff881100');
        fx.globalAlpha = (.22+.07*Math.sin(age*1.7+x)+.15*energy)*a*safe(x,y,r); fx.fillStyle = g; fx.fillRect(x-r,y-r,2*r,2*r);
      }
      fx.fillStyle = '#ffe2a4';
      for (let i = 0; i < 26; i++) {
        const t = (fibre[i]+age*(.04+.045*fibre[i+48]))%1;
        const x = 72+420*fibre[i+98]+Math.sin(t*7+i)*25, y = 1450-480*t;
        if (x+8 > front[y|0]*1024) continue;
        fx.globalAlpha = safe(x,y,4)*Math.sin(Math.PI*t)*(.46+.28*Math.sin(t*17+i));
        fx.beginPath(); fx.arc(x,y,.75+1.8*fibre[i+181],0,TAU); fx.fill();
      }
      fx.restore();
    }
    function drawKnob() {
      if (!knob) return;
      const k = knob.getContext('2d'), size = Math.round(52*dpi);
      if (knob.width !== size || knob.height !== size) knob.width = knob.height = size;
      k.setTransform(size/104,0,0,size/104,size/2,size/2); k.clearRect(-52,-52,104,104); k.save();
      function ring(r, paint, width = 0, arc = TAU) {
        k.beginPath(); k.arc(0,0,r,-TAU/4,arc-TAU/4);
        if (width) { k.lineWidth = width; k.strokeStyle = paint; k.stroke(); }
        else { k.fillStyle = paint; k.fill(); }
      }
      ring(51,'#211c19'); ring(49,'#876345',1.5); ring(46,'#42352c',2); ring(46,'#dfc08d',2.5,TAU*p);
      for (let i=0; i<32; i++) {
        k.fillStyle = i%4 ? '#95764c' : '#f5d99c'; k.fillRect(-.8,-43,1.6,i%4 ? 2 : 4); k.rotate(TAU/32);
      }
      const dial=TAU*p+twist;
      k.save(); k.rotate(dial); k.fillStyle = '#ad8048';
      for (let i=0; i<24; i++) { k.fillRect(-3,-37,6,6); k.rotate(TAU/24); }
      k.restore();
      const brass = k.createRadialGradient(-13,-15,1,0,0,35);
      ['#fff2bf','#ddb26f','#a2733e','#e6bf83','#6b401f'].forEach((s,i)=>brass.addColorStop(i/4,s));
      ring(34,brass);
      // 车削纹随轮盘转动；窗光留在左上，偏心轴只让反光窄带轻轻摆动。
      if (k.createConicGradient) {
        const sheen=k.createConicGradient(-2.48+.26*Math.sin(dial)+twist,0,0);
        for (const [at,color] of [[0,'#fff3c9'],[.046,'#f1ca86'],[.2,'#885634'],[.31,'#c89455'],
          [.46,'#ffe8ac'],[.49,'#fff5cc'],[.58,'#d1a569'],[.73,'#88512d'],[.92,'#e2b575'],[1,'#fff3c9']])
          sheen.addColorStop(at,color);
        ring(31,sheen);
      }
      ring(30,'#79502c',1.4); ring(28,'#f8e2a6',1);
      k.save(); k.rotate(dial);
      for (let i=0;i<23;i++) {
        k.rotate(fibre[57+i]*TAU);
        ring(7+i*.9,i%2?'#60361855':'#fff5bc66',.7,1.1+fibre[i]*4.9);
      }
      k.fillStyle='#54341d'; k.fillRect(-2.7,-23,5.4,24); k.fillStyle='#ffdb91'; k.fillRect(-2,-23,1.4,24);
      k.restore(); ring(7,'#62411d'); ring(5,brass);
      k.translate(21*Math.sin(dial),-21*Math.cos(dial));
      const stud=k.createRadialGradient(-3,-4,.4,0,0,8);
      stud.addColorStop(0,'#fffde0'); stud.addColorStop(.52,'#edbe77'); stud.addColorStop(1,'#895225');
      ring(9,'#603918'); ring(7.5,stud); k.restore();
    }
    function commit(v) {
      v = sat(v); if (v === p || !Number.isFinite(v)) return;
      energy = Math.min(1,energy+Math.abs(v-p)*7); p = v; dirty = true;
    }
    // 精确积分临界阻尼；限位不反弹。音梳按齿发声，反向经过齿顶留一点回差。
    let goal=null,velocity=0,tooth=0;
    // 仅给把手一枚扭簧，纸面进度和音梳不会越过限位或重复触齿。
    let twist=0,spin=0,knobDirty=false;
    function settle(dt) {
      if (!twist && !spin) return;
      knobDirty=true;
      const e=Math.exp(-15*dt), s=Math.sin(27*dt)/27, c=Math.cos(27*dt);
      const x=e*(twist*c+(spin+15*twist)*s);
      spin=e*(spin*c-(954*twist+15*spin)*s); twist=x;
      if (reduced.matches || (Math.abs(twist)<.0008 && Math.abs(spin)<.02)) twist=spin=0;
    }
    function stopWheel() { if (goal!==null) dirty=true; goal=null; velocity=0; }
    function turn(delta) {
      animation=null;
      if (goal===null) tooth=Math.round(p*16);
      const old=goal??p;
      goal=sat(old+delta/TAU);
      if (!reduced.matches) spin=Math.max(-4,Math.min(4,spin+(goal-old)*53));
      if (goal>1-1e-7) goal=1; else if (goal<1e-7) goal=0;
      if (Math.abs(goal*16-tooth)>.56) {
        tooth=Math.round(goal*16); audio.playMusicBoxNote(tooth);
      }
      if (reduced.matches) { commit(goal); stopWheel(); }
    }
    function setProgress(v) {
      animation=null; stopWheel();
      if (twist || spin) { twist=spin=0; knobDirty=true; }
      commit(v);
    }
    function setPointer(x,y,down) {
      if (!down) { drag = null; return; }
      ui.reportUserActivity(); animation = null;
      if (!drag) { stopWheel(); drag = {x,y,p,axis:0}; }
      const dx = x-drag.x, dy = y-drag.y;
      // 第一划接受左右两种起手；锁定方向后可沿原路把纸合上。
      if (!drag.axis) {
        if (Math.hypot(dx,dy)<.008) return;
        const direction = Math.sign(Math.abs(dx)>.25*Math.abs(dy) ? dx : -dy);
        drag.axis = drag.p<.03 ? direction : drag.p>.97 ? -direction : 1;
        drag.slope = Math.sign(dx*dy) || -1;
      }
      commit(drag.p + drag.axis*(dx*1.52 + drag.slope*dy*.52));
    }
    function bind(canvas, crank) {
      const abort = new AbortController(), opts = {signal:abort.signal};
      const old = canvas.style.cssText;
      canvas.style.touchAction='none'; canvas.style.pointerEvents='auto';
      let id = null, moved = false, start = 0;
      function move(e) {
        if (e.pointerId !== id) return;
        const r = canvas.getBoundingClientRect();
        const x = (e.clientX-r.left)/r.width, y = (e.clientY-r.top)/r.height;
        if (!crank) { setPointer(x,y,true); return; }
        ui.reportUserActivity();
        if (Math.hypot(x-.5,y-.5)<.12) { lastAngle = null; return; }
        const a = Math.atan2(y-.5,x-.5);
        if (lastAngle !== null) {
          const d = a-lastAngle; turn(Math.atan2(Math.sin(d),Math.cos(d)));
          moved ||= Math.abs((goal??p)-start)>.006;
        }
        lastAngle = a;
      }
      canvas.addEventListener('pointerdown', e=>{
        if (id !== null || e.button !== 0) return;
        id=e.pointerId; start=goal??p; moved=false; animation=null;
        if (canvas.hasPointerCapture(id) === false && e.isTrusted) canvas.setPointerCapture(id);
        move(e);
      },opts);
      canvas.addEventListener('pointermove',move,opts);
      for (const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,e=>{
        if (e.pointerId!==id) return;
        if (type==='pointerup' && crank && !moved) turn(TAU/16);
        id=null; lastAngle=null; drag=null;
      },opts);
      if (crank) canvas.addEventListener('keydown',e=>{
        if (!['Enter',' ','ArrowRight','ArrowLeft'].includes(e.key)) return;
        e.preventDefault(); e.stopPropagation(); ui.reportUserActivity(); turn((e.key==='ArrowLeft'?-1:1)*TAU/16);
      },opts);
      return () => {
        abort.abort(); if (id !== null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
        canvas.style.cssText=old; lastAngle=null;
      };
    }
    const unbind = bind(surface,false);
    function mountCrankCanvas(el) {
      if (el===knob || dead) return;
      unbindKnob?.(); knob=el; unbindKnob=knob ? bind(knob,true) : null;
      if (knob) { knob.style.width=knob.style.height='52px'; drawKnob(); }
    }
    function triggerAction(name) {
      if (name==='reset') setProgress(0);
      if (name==='reveal' || name==='burst') {
        stopWheel();
        if (reduced.matches) setProgress(1);
        else animation={from:p,elapsed:0,duration:name==='burst'?.58:2.6};
      }
    }
    function resize(width,height,dpr=window.devicePixelRatio) {
      const w=Math.max(1,width), h=Math.max(1,height); dpi=Math.min(2,Math.max(1,dpr||1));
      for (const el of [base,surface]) { el.width=Math.round(w*dpi); el.height=Math.round(h*dpi); }
      for (const layer of [c,fx]) layer?.setTransform(base.width/1024,0,0,base.height/rows,0,0);
      const ratio = usable(rawImg) ? (rawImg.naturalWidth || rawImg.width)/(rawImg.naturalHeight || rawImg.height) : .75;
      fitX=Math.min(1,ratio*h/w); fitY=Math.min(1,w/h/ratio); dirty=true;
    }
    function getState() { return {progress:p,energy,phase:p===1?'白马':p?'撕纸':'木马',renderBackend:gpu?'webgl2':'canvas2d'}; }
    function update(dt) {
      if (dead) return;
      age+=dt; energy*=Math.exp(-7*dt); settle(dt);
      if (goal!==null) {
        const k=42, e=Math.exp(-k*dt), d=p-goal, a=velocity+k*d;
        velocity=(velocity-k*a*dt)*e;
        commit(goal+(d+dt*a)*e);
        if (Math.abs(p-goal)<.00008 && Math.abs(velocity)<.006) { commit(goal); stopWheel(); }
      }
      if (animation) {
        const t=(animation.elapsed+=dt)/animation.duration;
        commit(animation.from+(1-animation.from)*smooth(t)); if (t>=1) animation=null;
      }
      if ((timer-=dt)<=0) { ui.reportProgress(p,getState()); timer=.08; }
    }
    function render() {
      if (dead) return;
      if (dirty) {
        if (p>0) profile();
        if (gpu) drawGL(); else drawCanvas();
      }
      if (dirty || knobDirty) { drawKnob(); knobDirty=false; }
      if (dirty || (p && !reduced.matches)) {
        lights();
        if (!gpu) {
          const a = reduced.matches ? 0 : smooth((p-.2)/.57)*.23;
          glowCanvas.style.visibility = a ? 'visible' : 'hidden';
          if (a) stage.renderProceduralGlow(age,a,.31,.13);
        }
      }
      dirty=false;
    }
    function destroy() {
      if (dead) return;
      dead=true; unbind(); unbindKnob?.(); goal=drag=animation=null;
      if (knob) { knob.getContext('2d').clearRect(-52,-52,104,104); knob=null; }
      unbindKnob=null; gpu?.destroy(); stage.destroy();
    }
    resize(container.clientWidth,container.clientHeight); mountCrankCanvas(ui.getCrankCanvas?.()); render();
    return {setProgress,setPointer,triggerAction,resize,update,render,getState,mountCrankCanvas,destroy};
  }
  window.__CINEMA_V3__.registerScene('S01A',{mount});
})();
