(() => {
  'use strict';
  // 1024×1536 母版：按真实装订缝分格，第四格留出越过底边的马蹄。
  const cuts = [0,372,702,1061,1536];
  const frames = [[34,364],[381,694],[711,1052],[1070,1422]];
  // 每格按实际镜框与下颌重标；第三格身后的人已移至画面中央。
  const faces = [[320,133,39,43],[724,176,128,143],[315,484,39,45],[731,533,129,145],
    [491,820,37,45],[744,883,131,145],[369,1168,38,43],[760,1233,123,136]];
  const stops = [.061,.014,.018,.012], lengths = [.85,.78,.81,.94];
  const sat = x => Math.min(1, Math.max(0,x));
  const ease = x => (x=sat(x),x*x*(3-2*x));
  const valid = img => (img?.naturalWidth ?? img?.width) > 0;
  const fragment = helpers => `#version 300 es
  precision highp float;
  uniform vec2 uSize, uFit;
  uniform sampler2D uPhoto, uPage;
  uniform vec4 uInk;
  uniform float uPaper;
  out vec4 color;
  ${helpers}
  void main(){
    vec2 uv=gl_FragCoord.xy/uSize; uv.y=1.-uv.y;
    vec2 q=(uv-.5)/uFit+.5;
    vec3 photo=texture(uPhoto,q).rgb;
    if(any(greaterThan(abs(q-.5),vec2(.5)))) photo=vec3(.922,.898,.851);
    float y=uv.y*1536.;
    float ink=y<372.?uInk.x:(y<702.?uInk.y:(y<1061.?uInk.z:uInk.w));
    vec3 page=texture(uPage,coverUV(uv,2./3.,2./3.)).rgb;
    float grain=hash21(floor(gl_FragCoord.xy))-.5;
    vec3 stock=vec3(.958,.946,.925)+grain*.016;
    color=vec4(mix(mix(photo,stock,uPaper),page,ink),1.);
  }`;

  function mount(container, ctx) {
    const {media,shaders:S,ui}=ctx;
    const {rawImg,artImg}=media;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let stage=S.createStagePair(container), gpu=null;
    if (location.protocol!=='file:' && media.canUseWebGLTextures && valid(rawImg) && valid(artImg)) {
      try {
        gpu=S.initQuadGL(stage.glCanvas,fragment(S.GLSL_NOISE));
        if (!gpu || gpu.uploadTex(rawImg,0)===false || gpu.uploadTex(artImg,1)===false) throw Error();
        // 对细密网点做三线性缩小，避免在小屏上的马鬃和衣褶中形成摩尔纹。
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
      glowCanvas.style.clipPath='inset(91% 30% 0 14%)';
      glowCanvas.style.maskImage='linear-gradient(transparent 90%,black 96%,transparent)';
    }
    let p=0,time=0,timer=0,energy=0,animation=null,dirty=true,dead=false,down=false;
    let fitX=1,fitY=1,breakTime=-2;
    const ink=new Float32Array(4);
    const grains=Array.from({length:27},(_,i)=>({x:S.hash1(82+i),t:S.hash1(i+730),s:S.hash1(i+372)}));
    function resize(w,h,dpr=window.devicePixelRatio) {
      const scale=Math.min(2,Math.max(1,dpr||1));
      for (const el of [base,surface]) {
        el.width=Math.max(1,Math.round(w*scale)); el.height=Math.max(1,Math.round(h*scale));
      }
      for (const layer of [fx,c]) layer?.setTransform(base.width/1024,0,0,base.height/1536,0,0);
      const ratio=valid(rawImg)?(rawImg.naturalWidth||rawImg.width)/(rawImg.naturalHeight||rawImg.height):.75;
      fitX=Math.min(1,ratio*1.5); fitY=Math.min(1,2/3/ratio); dirty=true;
    }
    function develop() {
      // 先收原片，再压出影调，末尾保留一小段静止时间让片爪落稳。
      const paper=ease(p/.081);
      for (let i=0;i<4;i++) {
        const phase=sat((p*4-i-stops[i])/lengths[i]);
        ink[i]=.83*ease((phase-.09)/.73)+.17*ease(phase);
      }
      if (gpu) {
        const {gl,prog,u}=gpu;
        gl.useProgram(prog); gl.viewport(0,0,base.width,base.height);
        gl.uniform1i(u('uPhoto'),0); gl.uniform1i(u('uPage'),1);
        gl.uniform2f(u('uSize'),base.width,base.height); gl.uniform2f(u('uFit'),fitX,fitY);
        gl.uniform4fv(u('uInk'),ink); gl.uniform1f(u('uPaper'),paper); gpu.draw(); return;
      }
      c.fillStyle='#ebe5d9'; c.fillRect(0,0,1024,1536);
      if (paper<1 && valid(rawImg)) c.drawImage(rawImg,512*(1-fitX),768*(1-fitY),1024*fitX,1536*fitY);
      if (!p || !valid(artImg)) return;
      c.save(); c.globalAlpha=paper; c.fillStyle='#f4f1ec'; c.fillRect(0,0,1024,1536);
      // 相邻边界同取整到物理像素，避免高分屏显影后残留一条发灰的接缝。
      const row=y=>Math.round(y*base.height/1536)*1536/base.height;
      for (let i=0;i<4 && ink[i];i++) {
        const y=row(cuts[i]),h=row(cuts[i+1])-y;
        c.globalAlpha=ink[i];
        c.drawImage(artImg,0,y/1536*artImg.naturalHeight,artImg.naturalWidth,h/1536*artImg.naturalHeight,0,y,1024,h);
      }
      c.restore();
    }
    // 未曝光的格只留极淡片门和定位齿孔；已显影的格保留母版白边。
    function gate() {
      for (let i=0;i<4;i++) {
        const a=ease(p/.095)*(1-ink[i]);
        if (a<=.001) continue;
        const [top,bottom]=frames[i], h=bottom-top;
        fx.save(); fx.globalAlpha=a;
        const stock=fx.createLinearGradient(54,top,974,bottom);
        stock.addColorStop(0,'#8868500f'); stock.addColorStop(.72,'#a4836505'); stock.addColorStop(1,'#88685012');
        fx.fillStyle=stock; fx.fillRect(54,top,918,h);
        fx.strokeStyle='#54392c29'; fx.lineWidth=1.45; fx.strokeRect(54,top,918,h);
        for (const x of [20,991]) for (let j=0;j<6;j++) {
          const y=top+(j+.5)*h/6-9;
          fx.fillStyle='#ffffffb0'; fx.fillRect(x,y+2,14,18);
          fx.fillStyle='#7a5e4524'; fx.fillRect(x,y,14,18);
        }
        fx.restore();
      }
    }
    function protect() {
      fx.save(); fx.globalCompositeOperation='destination-out';
      const zones=p<.081 ? [...faces,[254,659,53,62],[842,750,208,239]] : faces;
      for (const [x,y,rx,ry] of zones) {
        fx.save(); fx.translate(x,y); fx.scale(rx,ry);
        const mask=fx.createRadialGradient(0,0,1,0,0,1.15);
        mask.addColorStop(0,'#000'); mask.addColorStop(1,'#0000');
        fx.fillStyle=mask; fx.fillRect(-1.16,-1.16,2.32,2.32); fx.restore();
      }
      fx.restore();
    }
    function trace(i,phase) {
      if (phase<=0 || phase>=1) return;
      const [top,bottom]=frames[i], a=Math.sin(Math.PI*phase);
      fx.save(); fx.lineWidth=2.6; fx.strokeStyle='#211d1a'; fx.globalAlpha=a*.87;
      // 下框从两角向内收，落在破口两边，绝不让直线压在前蹄上。
      const t=ease(phase/.79), depth=bottom-top;
      for (const side of [-1,1]) {
        const x=513+side*459,end=i===3?(side<0?214:651):513;
        fx.beginPath(); fx.moveTo(513,top); fx.lineTo(513+side*459*sat(t*2.5),top);
        if (t>.4) fx.lineTo(x,top+depth*sat((t-.4)*3.5));
        if (t>.69) fx.lineTo(x+(end-x)*sat((t-.69)/.31),bottom);
        fx.stroke();
      }
      if (!reduced.matches) {
        // 片门内先有琥珀色散射，乳剂压黑时沿格缝留一道短暂的白芯。
        const x=54+918*ease(phase), flash=a*Math.exp(-(((phase-.46)*4.9)**2));
        fx.beginPath(); fx.rect(0,cuts[i],1024,cuts[i+1]-cuts[i]); fx.clip();
        fx.globalCompositeOperation='screen';
        for (const side of [-1,1]) {
          const cx=513+side*475,cy=top+depth*(side<0?.24:.7);
          const glow=fx.createRadialGradient(cx,cy,0,cx,cy,290);
          glow.addColorStop(0,'#fff3bf'); glow.addColorStop(.31,'#ffbe6899'); glow.addColorStop(1,'#fe6e3500');
          fx.fillStyle=glow; fx.globalAlpha=flash*(side<0?.46:.29); fx.fillRect(0,top-6,1024,depth+12);
        }
        for (const y of i===3?[top]:[top,bottom]) {
          fx.save(); fx.translate(x,y); fx.scale(1,.16);
          const halo=fx.createRadialGradient(0,0,0,0,0,226);
          halo.addColorStop(0,'#fffcdf'); halo.addColorStop(.19,'#ffd481ae'); halo.addColorStop(1,'#ff9c4900');
          fx.fillStyle=halo; fx.globalAlpha=.64*a; fx.fillRect(-226,-226,452,452); fx.restore();
        }
      }
      fx.restore();
    }
    const hooves = new Path2D('M212 1405 Q266 1446 411 1465 C423 1497 464 1471 498 1454 Q526 1454 535 1509 L549 1538 M535 1446 Q559 1469 609 1537 M575 1461 Q599 1465 624 1456 Q653 1501 677 1537 M599 1407 Q642 1426 667 1452 Q699 1505 739 1538');
    function emboss() {
      const light=ease((p-.798)/.17);
      if (!light || !valid(artImg)) return;
      const elapsed=time-breakTime;
      const impact=reduced.matches?0:Math.exp(-elapsed*5)*ease((p-.853)/.03);
      const strength=light*(.55+.44*Math.sin(Math.PI*sat((p-.72)/.28))+.31*impact);
      fx.save();
      const glow=fx.createRadialGradient(466,1450,0,466,1450,317);
      glow.addColorStop(0,'#ffc465'); glow.addColorStop(1,'#ffcc7700');
      fx.globalAlpha=.135*strength; fx.fillStyle=glow; fx.fillRect(164,1350,620,186);
      // 压痕两侧明暗相反，马蹄冲出时纸面稍抬，宽影先落回去。
      fx.lineJoin=fx.lineCap='round';
      for (const [x,y,w,a,color] of [[5,8+6*impact,15,.058,'#563727'],[3,4,6,.17,'#523224'],
        [1,1,2,.29,'#4a3024'],[-1.5,-1.8,2.3,.69,'#fff6dc']]) {
        fx.save(); fx.translate(x,y); fx.globalAlpha=a*strength; fx.lineWidth=w;
        fx.strokeStyle=color; fx.stroke(hooves); fx.restore();
      }
      if (!reduced.matches) for (let i=0;i<grains.length;i++) {
        const item=grains[i], burst=i<16;
        // 破框粉尘只喷一次，较重的碎屑先落，余下几粒在纸边慢慢浮动。
        const z=burst?(elapsed-item.t*.11)/(.69+.56*item.s):(item.t+time*(.047+item.s*.095))%1;
        if (z<=0 || z>=1) continue;
        const x=burst?224+430*item.x+(item.x-.5)*238*z:176+item.x*551+Math.sin(z*7+item.t*19)*17;
        const y=burst?1426+36*item.t-(147+142*item.s)*z+238*z*z:1537-z*(110+111*item.s);
        if (x>560 && y<1375) continue;
        const r=1+item.s*2.2;
        fx.globalAlpha=Math.sin(z*Math.PI)*light*(.4+.53*item.s);
        fx.fillStyle=item.s>.58?'#ba792a':'#ffce73';
        fx.beginPath(); fx.ellipse(x,y,r,.64*r,z*4,0,Math.PI*2); fx.fill();
        fx.fillStyle='#fff8cb'; fx.fillRect(x-r*.6,y-1,r,1.2);
      }
      fx.restore();
    }
    function render() {
      if (dead || (!dirty && (p<=.798 || reduced.matches))) return;
      if (dirty) develop();
      fx.clearRect(0,0,1024,1536);
      if (p && valid(artImg)) {
        if (p<1) gate();
        const i=Math.floor(4*p); if (i<4) trace(i,p*4-i);
        emboss(); protect();
      }
      if (!gpu) {
        const a=reduced.matches||!valid(artImg)?0:ease((p-.798)/.17)*.19;
        glowCanvas.style.visibility=a?'visible':'hidden';
        if (a) stage.renderProceduralGlow(time,a,.48,.94);
      }
      dirty=false;
    }
    function getState() {
      return {progress:p,energy,phase:['原片','第一格','第二格','第三格','第四格'][Math.ceil(p*4)],renderBackend:gpu?'webgl2':'canvas2d'};
    }
    function commit(v) {
      if (p===v) return;
      if (v<.853) breakTime=-2;
      else if (p<.853 && !reduced.matches) breakTime=time;
      energy=Math.min(1,energy+Math.abs(v-p)*10); p=v; dirty=true;
    }
    function setProgress(v) { animation=null; if (Number.isFinite(v)) commit(sat(v)); }
    function triggerAction(name) {
      if (name==='reset') { setProgress(0); return; }
      if (!['reveal','burst','nextPanel'].includes(name)) return;
      const next=name==='nextPanel';
      // 连点只排队，不抢走正在曝光的画格。
      if (next && animation?.step) {
        animation.until=Math.min(1,animation.until+.25); return;
      }
      const to=next?Math.min(1,(Math.floor(4*p+.000001)+1)/4):1;
      if (reduced.matches || to===p) { setProgress(to); return; }
      animation={from:p,to,until:to,t:0,step:next,duration:next?.66:(name==='burst'?1.38:3.65)*(to-p)};
    }
    function update(dt) {
      if (dead) return;
      if (!reduced.matches) time+=dt;
      energy*=Math.exp(-7*dt);
      if (animation) {
        const a=animation, t=(a.t+=dt)/a.duration;
        commit(t>=1?a.to:a.from+(a.to-a.from)*t);
        if (t>=1) {
          if (a.to<a.until) { a.from=p; a.to=p+.25; a.t=0; a.duration=a.to===1?.68:.51; }
          else animation=null;
        }
      }
      if ((timer-=dt)<=0) {ui.reportProgress(p,getState()); timer=.08;}
    }
    function setPointer(x,y,pressed) {
      if (pressed) ui.reportUserActivity();
      if (pressed && !down) triggerAction('nextPanel');
      down=pressed;
    }
    const events=new AbortController(), opts={signal:events.signal};
    surface.style.touchAction='none'; surface.style.cursor='pointer';
    let pointer=null;
    surface.addEventListener('pointerdown',e=>{
      if (pointer!==null || e.button!==0) return;
      ui.reportUserActivity(); pointer=e.pointerId;
      if (e.isTrusted) surface.setPointerCapture(pointer);
    },opts);
    for (const type of ['pointerup','pointercancel','lostpointercapture']) surface.addEventListener(type,e=>{
      if (e.pointerId!==pointer) return;
      pointer=null; if (type==='pointerup') triggerAction('nextPanel');
    },opts);
    surface.addEventListener('click',e=>{ if (!e.detail) { ui.reportUserActivity(); triggerAction('nextPanel'); } },opts);
    function destroy() {
      if (dead) return;
      dead=true; events.abort(); animation=null;
      if (pointer!==null && surface.hasPointerCapture(pointer)) surface.releasePointerCapture(pointer);
      gpu?.destroy(); stage.destroy();
    }
    resize(container.clientWidth,container.clientHeight); render();
    return {setProgress,setPointer,triggerAction,resize,update,render,getState,destroy};
  }
  window.__CINEMA_V3__.registerScene('S01B',{mount});
})();
