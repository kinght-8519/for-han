(() => {
  'use strict';
  const clamp = n => Math.min(1,Math.max(0,n));
  const ease = n => (n=clamp(n),n*n*(3-2*n));
  // 按成图 1536×1024 的胶片边线取样。远端的片基、齿孔和格距随透视一同变窄。
  const tracks = [
    [[-40,132,249],[100,77,196],[208,40,162],[280,22,151],[345,14,142],[412,20,133],[479,41,120],[539,62,103],[607,45,82],[811,-40,10]],
    [[1600,261,394],[1412,177,308],[1320,130,264],[1230,98,222],[1140,75,190],[1040,61,158],[935,66,135],[873,82,123]],
    [[-40,508,631],[85,561,707],[180,605,753],[293,657,806],[375,701,831],[471,743,855],[552,770,868],[622,786,877]],
    [[1585,769,912],[1430,836,982],[1250,914,1059],[1080,987,1116],[871,1051,1178]]
  ];
  // 片基两边沿原稿锚点作三次插值，预存轮廓和齿孔节距，避免反光在折点跳向。
  const reels = tracks.map(points=>{
    let distance=0;
    const samples=[], border=new Path2D(), rails=new Path2D();
    for (let j=1;j<points.length;j++) {
      const left=points[j-1], right=points[j], du=right[0]-left[0];
      const prev=points[j-2] || left, next=points[j+1] || right;
      for (let n=j===1 ? 0:1;n<=8;n++) {
        const f=n/8, u=left[0]+du*f;
        const edge=k=>{
          const m=du*(right[k]-prev[k])/(right[0]-prev[0]);
          const l=du*(next[k]-left[k])/(next[0]-left[0]);
          return left[k]+(right[k]-left[k])*ease(f)+f*(1-f)*((1-f)*m-f*l);
        };
        const a=edge(1), b=edge(2), last=samples.at(-1);
        // 35 毫米每格四孔，远端孔距随片宽一起收小。
        if (last) distance+=Math.hypot(u-last.u,(a+b-last.a-last.b)*.5)/(.136*(b-a+last.b-last.a)*.5);
        samples.push({u,a,b,distance}); border.lineTo(u,a); rails.lineTo(u,a);
      }
    }
    rails.moveTo(samples.at(-1).u,samples.at(-1).b);
    for (let j=samples.length-1;j>=0;j--) {
      const {u,b}=samples[j]; border.lineTo(u,b); rails.lineTo(u,b);
    }
    border.closePath(); return {samples,border,rails};
  });
  const fragment = noise => `#version 300 es
    precision highp float;
    ${noise}
    uniform sampler2D photo, printFrame;
    uniform vec2 uSize, fit, sway;
    uniform float progress, shift, radius, opacity, clockTime;
    out vec4 color;
    void main(){
      vec2 uv=vec2(gl_FragCoord.x/uSize.x,1.-gl_FragCoord.y/uSize.y);
      vec2 q=(uv-.5+vec2(0.,shift))/fit+.5;
      bool inside=all(lessThanEqual(abs(q-.5),vec2(.5)));
      vec3 src=texture(photo,q).rgb;
      vec3 matte=vec3(.043,.043,.051);
      if(progress<=0.){ color=vec4(inside ? src : matte,1.);return; }
      float r=length((q-vec2(.5,.425))*vec2(1.,.75));
      float fiber=(vnoise(uv*vec2(68.,45.))-.5)*.025;
      float mask=inside ? (1.-smoothstep(radius-.14,radius,r+fiber))*opacity : 0.;
      // 视差权重在人物之前收至零，避开头发、镜框和手臂。
      float side=smoothstep(.115,.32,abs(uv.x-.5));
      float top=1.-smoothstep(.135,.22,uv.y-.34*max(uv.x-.62,0.));
      float low=smoothstep(.56,.84,uv.y+.21*(.4-uv.x));
      vec2 margin=smoothstep(vec2(0.),vec2(.04),min(uv,1.-uv));
      vec2 travel=sway*vec2(.007,.005)*progress*(low*side-top*.65)*margin;
      vec3 art=texture(printFrame,coverUV(uv-travel,uSize.x/uSize.y,1.5)).rgb;
      float lens=length((uv-vec2(.179,.28)-travel*4.)*vec2(1.5,1.));
      float warm=side*exp(-lens*5.)*(.84+.16*sin(clockTime*.51));
      art+=vec3(1.,.57,.17)*warm*.15*progress;
      color=vec4(mix(mix(matte,art,smoothstep(0.,.125,progress)),src,mask),1.);
    }`;

  function mount(container,ctx) {
    const {media,shaders:S,ui}=ctx;
    const raw=media.rawImg, art=media.artImg || raw;
    const stage=S.createStagePair(container);
    const {glCanvas:base,fxCanvas:canvas,glowCanvas}=stage;
    const c=canvas.getContext('2d'), reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    let gpu=null,dead=false,p=0,time=0,energy=0,report=0,anim=false;
    let w=1,h=1,fitX=1,fitY=1,drag=null,id=null,tx=0,ty=0,panX=0,panY=0;
    let cancelled=false, shown=false, held=null;
    function fallback() {
      gpu?.destroy(); gpu=null; base.style.display='none';
      stage.enableProceduralGlow(true);
      glowCanvas.style.maskImage='linear-gradient(to right,black,transparent 36%,transparent 64%,black)';
    }
    if (location.protocol!=='file:' && media.canUseWebGLTextures && raw && art) {
      try {
        gpu=S.initQuadGL(base,fragment(S.GLSL_NOISE));
        if (gpu && (gpu.uploadTex(raw,0)===false || gpu.uploadTex(art,1)===false)) { gpu.destroy(); gpu=null; }
      } catch { gpu?.destroy(); gpu=null; }
    }
    if (!gpu) fallback();

    const end=document.createElement('button');
    end.type='button'; end.textContent='进入散场 · 片尾'; end.disabled=true;
    end.style.cssText=`position:absolute;z-index:6;left:50%;bottom:0;
      box-sizing:border-box;width:max-content;max-width:100%;min-height:44px;padding:12px 36px;
      font:400 clamp(13px,1.32vw,16px)/1.55 var(--font-serif,serif);letter-spacing:.16em;
      white-space:nowrap;color:#fff2db;border:0;border-radius:0;cursor:pointer;touch-action:manipulation;
      background:radial-gradient(ellipse at 50% 63%,rgba(19,12,7,.83) 20%,rgba(31,17,9,.55) 43%,transparent 72%);
      text-shadow:0 1px 5px #20120b,0 1px 2px #20120b;opacity:0;visibility:hidden;pointer-events:none;
      transform:translate(-50%,5px);outline-offset:-3px`;
    container.append(end);
    function syncEnd() {
      const ready=p>=.96 && !drag && held===null && !cancelled && !ctx.state?.isAutoPlaying;
      if (ready===shown || dead) return;
      shown=ready; end.disabled=!ready;
      end.style.transition=ready && !reduced.matches ? 'opacity 1.28s cubic-bezier(.32,0,.18,1) .1s, transform 1.48s cubic-bezier(.18,.68,.23,1)' : 'none';
      end.style.transform=ready ? 'translate(-50%,0)' : 'translate(-50%,5px)';
      end.style.visibility=ready ? 'visible':'hidden'; end.style.opacity=ready ? '1':'0';
      end.style.pointerEvents=ready ? 'auto':'none';
    }
    // 舞台之外的进度控制也要等松手；在入口本身按下时保留点击目标。
    function watch(e) {
      if (e.target===end || (e.type==='pointerdown' && !container.contains(e.target) && shown)) return;
      if (e.type==='pointerdown' && held===null) { held=e.pointerId; cancelled=false; }
      else if (e.pointerId===held) { held=null; cancelled=e.type==='pointercancel'; }
      syncEnd();
    }
    function enter(e) {
      e.stopPropagation();
      if (dead || !shown || p<.96 || drag) return;
      ui.reportUserActivity(); ctx.nav.openRitual('ending_trilogy');
    }
    const releases=['pointerdown','pointerup','pointercancel'];
    releases.forEach(k=>window.addEventListener(k,watch,true)); end.addEventListener('click',enter);
    function resize(width,height,dpr=1) {
      if (dead) return;
      for (const el of [base,canvas]) {
        el.width=w=Math.max(1,Math.round(width*dpr)); el.height=h=Math.max(1,Math.round(height*dpr));
      }
      const a=raw ? raw.width/raw.height : 4/3;
      fitX=Math.min(1,a*h/w); fitY=Math.min(1,w/h/a);
    }
    function paper(t,shift,r,alpha) {
      glowCanvas.style.opacity=p ? '1':'0';
      c.save();
      if (raw && alpha>0) {
        c.globalAlpha=alpha; c.drawImage(raw,(1-fitX)*w/2,((1-fitY)*.5-shift)*h,fitX*w,fitY*h);
        if (p>0) {
          c.save(); c.globalAlpha=1; c.globalCompositeOperation='destination-in';
          c.translate(.5*w,(.5-shift-.075*fitY)*h); c.scale(fitX*w,fitY*h/.75);
          const mask=c.createRadialGradient(0,0,r-.14,0,0,r);
          mask.addColorStop(0,'black'); mask.addColorStop(1,'transparent');
          c.fillStyle=mask; c.fillRect(-2,-2,4,4); c.restore();
        }
      }
      c.globalCompositeOperation='destination-over';
      if (p && art) { c.globalAlpha=ease(p/.125); c.drawImage(art,0,0,w,h); }
      c.globalAlpha=1; c.fillStyle='#0b0b0d'; c.fillRect(0,0,w,h); c.restore();
      if (p) stage.renderProceduralGlow(t,.21*p,.17,.28,[1,.65,.27],[1,.81,.45]);
    }
    function film(t,x,y) {
      c.save(); c.scale(w/1536,h/1024); c.globalCompositeOperation='screen';
      for (let i=0;i<reels.length;i++) {
        const {samples:reel,border,rails}=reels[i], reveal=ease((p-.045-.082*i)/.55);
        if (!reveal) continue;
        const depth=i<2 ? -.65:1, drift=t*.35+i*2.25;
        const float=reduced.matches ? 0 : Math.sin(drift)*reveal;
        const focus=.5+.5*Math.cos(t*.39+i*2.05);
        c.save(); c.translate(depth*(x*10+float*2.7),depth*(y*5-float*1.8));
        const start=reel[0].u, distance=reel.at(-1).u-start;
        const travel=clamp(reveal+.06)*distance;
        const shine=c.createLinearGradient(start,0,start+travel,0);
        const spark=.48+.26*Math.sin(t*.4+i*3.1)+.057*x;
        const width=.163-.084*focus;
        shine.addColorStop(0,'#b65a22'); shine.addColorStop(spark-width,'#d2822e');
        shine.addColorStop(spark,'#fff4c8'); shine.addColorStop(spark+width,'#e6a752'); shine.addColorStop(1,'#e49e3f00');
        // 虚焦边只铺低浓度散射，清晰焦面再亮起两条窄反光；不对照片整层模糊。
        c.globalAlpha=reveal*(.105+.165*(1-p)+.052*energy);
        c.fillStyle=shine; c.fill(border); c.strokeStyle=shine;
        c.lineWidth=13-8*focus; c.globalAlpha=reveal*(.052+.027*(1-focus)); c.stroke(rails);
        c.lineWidth=1.3+1.2*(1-focus); c.globalAlpha=reveal*(.11+.26*focus); c.stroke(rails);
        // 入画时两排透光孔同步走片，停稳后只在原画实孔上留缓慢的反射光。
        const backlit=reveal*(1-ease((p-.42)/.42));
        if (backlit>0) {
          const feed=(t*.61+reveal*4+i*.29)%1;
          c.globalAlpha=(.38+.19*focus)*backlit; c.beginPath();
          for (let j=1;j<reel.length;j++) {
            const a=reel[j-1], b=reel[j];
            for (let k=Math.ceil(a.distance-feed)+feed;k<b.distance;k++) {
              if ((a.u-start)/travel>1) break;
              const f=(k-a.distance)/(b.distance-a.distance);
              const xx=a.u+(b.u-a.u)*f, top=a.a+(b.a-a.a)*f, bottom=a.b+(b.b-a.b)*f;
              const d=(bottom-top)*.062;
              for (const side of ['a','b']) {
                c.save(); c.translate(xx,side==='a'?top+1.1*d:bottom-1.1*d);
                c.rotate(Math.atan((b[side]-a[side])/(b.u-a.u)));
                c.roundRect(-.6*d,-.46*d,1.2*d,.92*d,.19*d); c.restore();
              }
            }
          }
          c.fill();
        }
        c.restore();
      }
      const sun=ease((p-.15)/.62), ox=261+x*22, oy=287+y*13;
      const glow=c.createRadialGradient(ox,oy,0,ox,oy,320);
      glow.addColorStop(0,'#ffefb2'); glow.addColorStop(.24,'#ffca70'); glow.addColorStop(1,'#f2711f00');
      c.fillStyle=glow; c.globalAlpha=sun*(.16+.035*Math.sin(.42*t)); c.fillRect(0,0,620,660);
      // 逆光在左侧屋脊间散开，横向镜晕止于人物头发之前。
      c.translate(ox,oy); c.rotate(-.075); c.scale(1,.083);
      const flare=c.createRadialGradient(0,0,0,0,0,310);
      flare.addColorStop(0,'#fff8d6'); flare.addColorStop(.18,'#ffd58994'); flare.addColorStop(1,'#f8b25300');
      c.globalAlpha=sun*(.24+.048*Math.sin(t*.63)); c.fillStyle=flare; c.fillRect(-310,-310,620,620);
      c.restore();
    }
    function render() {
      if (dead) return;
      syncEnd();
      const t=reduced.matches ? 0:time;
      const x=reduced.matches ? 0:panX+.29*Math.sin(t*.41);
      const y=reduced.matches ? 0:panY+.42*Math.sin(t*.48+.52);
      const shift=.088*ease((p-.16)/.42), r=.87-.62*ease(p/.64), alpha=1-ease((p-.59)/.22);
      if (gpu && gpu.gl.isContextLost()) fallback();
      c.clearRect(0,0,w,h);
      if (gpu) {
        const {gl,prog,u}=gpu;
        gl.viewport(0,0,w,h); gl.useProgram(prog); gl.uniform1i(u('photo'),0); gl.uniform1i(u('printFrame'),1);
        gl.uniform2f(u('uSize'),w,h); gl.uniform2f(u('fit'),fitX,fitY); gl.uniform2f(u('sway'),x,y);
        gl.uniform1f(u('progress'),p); gl.uniform1f(u('shift'),shift); gl.uniform1f(u('radius'),r);
        gl.uniform1f(u('opacity'),alpha); gl.uniform1f(u('clockTime'),t); gpu.draw();
      } else paper(t,shift,r,alpha);
      if (p>0) film(t,x,y);
    }
    const getState=()=>({progress:p,energy,phase:shown ? 'ending' : p ? 'film':'raw',renderBackend:gpu?'webgl2':'canvas2d'});
    function setProgress(v) {
      if (dead || !Number.isFinite(v)) return;
      p=clamp(v); anim=false;
      if (p<.96) cancelled=false;
      syncEnd();
    }
    function triggerAction(name) {
      if (name==='reset') { setProgress(0); tx=ty=panX=panY=energy=0; }
      if (name==='reveal') { cancelled=false; if (reduced.matches) setProgress(1); else anim=true; }
      if (name==='burst') energy=1;
      report=0;
    }
    function setPointer(x,y,down) {
      if (dead) return;
      if (down && !drag) { drag={x,y,start:p,moved:false}; anim=false; cancelled=false; syncEnd(); }
      if (!drag) { tx=x-.5; ty=y-.5; return; }
      const dx=x-drag.x,dy=y-drag.y;
      if (Math.hypot(dx,dy)>.014) drag.moved=true;
      if (drag.moved) {
        tx=Math.tanh(dx*4); ty=Math.tanh(dy*5);
        // 已展开时保留短划的双向视差行程，长距离反拖才收片。
        const d=drag.start===0 ? Math.hypot(dx,dy) : dx-.34*dy;
        const delta=drag.start>=.96 ? Math.min(0,d+.17) : d;
        const next=clamp(drag.start+delta*1.56);
        energy=clamp(energy+Math.abs(next-p)*5+.025); setProgress(next);
      }
      if (!down) {
        if (!drag.moved) triggerAction(p<1?'reveal':'burst');
        drag=null; report=0; syncEnd();
      }
    }
    function pointer(e) {
      if (e.type==='pointerdown' && id===null && e.button===0) { id=e.pointerId; if (e.isTrusted) canvas.setPointerCapture?.(id); }
      if (id!==e.pointerId) return;
      if (e.type==='pointercancel'||e.type==='lostpointercapture') {
        id=null; drag=null; held=null; cancelled=true; syncEnd(); return;
      }
      ui.reportUserActivity();
      const b=canvas.getBoundingClientRect(), down=e.type!=='pointerup';
      setPointer(clamp((e.clientX-b.left)/b.width),clamp((e.clientY-b.top)/b.height),down);
      if (!down) id=null;
    }
    const events=['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'];
    canvas.style.touchAction='none'; events.forEach(k=>canvas.addEventListener(k,pointer));
    resize(container.clientWidth,container.clientHeight,Math.min(2,window.devicePixelRatio||1)); render();
    return { resize,render,setProgress,setPointer,getState,triggerAction,
      update(dt) {
        if (dead) return;
        time+=dt; energy*=Math.exp(-dt*2.5);
        if (anim) { p=Math.min(1,p+dt*.71); if (p===1) anim=false; }
        const follow=1-Math.exp(-dt*10);
        panX+=(tx-panX)*follow; panY+=(ty-panY)*follow;
        if (!drag) { tx*=Math.exp(-dt*2.4); ty*=Math.exp(-dt*2.4); }
        syncEnd();
        if ((report-=dt)<=0) { report=.08; ui.reportProgress(p,getState()); }
      },
      destroy() {
        if (dead) return;
        dead=true; events.forEach(k=>canvas.removeEventListener(k,pointer));
        releases.forEach(k=>window.removeEventListener(k,watch,true));
        end.removeEventListener('click',enter); end.remove(); gpu?.destroy(); stage.destroy();
      }
    };
  }
  window.__CINEMA_V3__.registerScene('S10',{mount});
})();
