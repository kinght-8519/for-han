(() => {
  'use strict';
  const local = location.protocol === 'file:';
  const FULLSCREEN_VS = `#version 300 es
    out vec2 vUv;
    void main(){
      vUv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
      gl_Position=vec4(vUv*2.-1.,0.,1.);
    }`;
  const GLSL_NOISE = `
    vec2 coverUV(vec2 uv,float cAsp,float iAsp){
      return .5+(uv-.5)*min(vec2(1.),vec2(cAsp/iAsp,iAsp/cAsp));
    }
    float hash21(vec2 p){
      vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
    }
    float vnoise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
    }
    float fbm(vec2 p){
      float s=0.,a=.53;
      for(int i=0;i<4;i++){s+=a*vnoise(p);p=mat2(1.61,1.23,-1.23,1.61)*p+14.1;a*=.5;}
      return s;
    }`;
  const clamp = (v, a=0, b=1) => Math.min(b, Math.max(a, v));
  const lerp = (a,b,t) => a+(b-a)*t;
  function smoothstep(a,b,x) {
    const p = a === b ? Number(x >= a) : clamp((x-a)/(b-a));
    return p*p*(3-2*p);
  }
  function hash1(n) {
    const f = Math.sin(n*127.1+311.7)*43758.5453123;
    return f-Math.floor(f);
  }
  function fbm1(x,seed=1) {
    let y=0, amp=.55;
    for (let i=0;i<4;i++) {
      const t=x+seed*17.3+i*11.1, a=Math.floor(t);
      y+=amp*(2*lerp(hash1(a),hash1(a+1),smoothstep(0,1,t-a))-1);
      amp*=.5; x*=2.13;
    }
    return clamp(y,-1,1);
  }
  function drawCover(c,img,w,h,zoom=1,ox=0,oy=0) {
    const iw=img?.naturalWidth || img?.width, ih=img?.naturalHeight || img?.height;
    if (!c || !iw || !ih || w<=0 || h<=0) return false;
    const s=Math.max(w/iw,h/ih)*zoom;
    c.drawImage(img,(w-iw*s)/2+ox,(h-ih*s)/2+oy,iw*s,ih*s);
    return true;
  }
  function drawPlaceholder(c,w,h,scene,tag) {
    if (!c) return;
    c.save();
    const g=c.createRadialGradient(w*.5,h*.48,0,w*.5,h*.5,Math.max(w,h)*.6);
    g.addColorStop(0,'#302722'); g.addColorStop(1,'#100f10');
    c.fillStyle=g; c.fillRect(0,0,w,h);
    c.fillStyle='#dfc08d'; c.textAlign='center'; c.font='16px serif';
    c.fillText(scene?.indexLabel || '致 涵',w*.5,h*.5,w*.9);
    c.restore();
  }
  function initQuadGL(canvas,fragSrc) {
    let gl, prog, vao, dead=false;
    const shaders=[], textures=new Map(), locs=new Map();
    function destroy() {
      if (!gl || dead) return;
      dead=true;
      textures.forEach(tex=>gl.deleteTexture(tex)); textures.clear(); locs.clear();
      if (vao) gl.deleteVertexArray(vao);
      if (prog) { gl.useProgram(null); gl.deleteProgram(prog); }
      // 每幕独占画布。立即归还上下文，避免连续翻页触发浏览器的活动数量上限。
      if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    try {
      gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:true});
      if (!gl) return null;
      prog=gl.createProgram();
      for (const [type,src] of [[gl.VERTEX_SHADER,FULLSCREEN_VS],[gl.FRAGMENT_SHADER,fragSrc]]) {
        const s=gl.createShader(type); shaders.push(s);
        gl.shaderSource(s,src); gl.compileShader(s);
        if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(prog,s);
      }
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      vao=gl.createVertexArray(); gl.useProgram(prog);
    } catch (err) {
      destroy();
      console.warn('画面已改用平面绘制：',err.message);
      return null;
    } finally { shaders.forEach(s=>gl.deleteShader(s)); }
    function u(name) {
      if (!locs.has(name)) locs.set(name,gl.getUniformLocation(prog,name));
      return locs.get(name);
    }
    function uploadTex(img,unit=0,opts={}) {
      if (local || !img || dead || gl.isContextLost()) return false;
      try {
        if (!textures.has(unit)) textures.set(unit,gl.createTexture());
        const target=gl.TEXTURE_2D, filter=opts.nearest ? gl.NEAREST : gl.LINEAR;
        gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(target,textures.get(unit));
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,filter); gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,filter);
        gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
        return gl.getError()===gl.NO_ERROR;
      } catch { return false; }
    }
    function draw() {
      if (dead) return;
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.useProgram(prog); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES,0,3); gl.bindVertexArray(null);
    }
    return {gl,prog,vao,u,uploadTex,draw,destroy};
  }
  const glowFS=`#version 300 es
    precision highp float;
    in vec2 vUv; out vec4 color;
    uniform vec4 pulse; uniform vec3 warm,cool;
    ${GLSL_NOISE}
    void main(){
      vec2 uv=vec2(vUv.x,1.-vUv.y);
      float n=vnoise(uv*5.+vec2(pulse.x*.13,0.));
      float r=length(uv-pulse.zw);
      float a=pulse.y*(.5+.5*n)*(.20*exp(-8.*r)+.035*exp(-3.*abs(r-.4)));
      color=vec4(mix(warm,cool,n)*a,a);
    }`;
  function createStagePair(container) {
    function layer(name,z) {
      const node=document.createElement('canvas'); node.className=name;
      node.style.cssText=`position:absolute;inset:0;width:100%;height:100%;z-index:${z};touch-action:none;pointer-events:${z===3?'auto':'none'}`;
      container.append(node); return node;
    }
    const glCanvas=layer('glCanvas',1), fxCanvas=layer('fxCanvas',3), glowCanvas=layer('glowCanvas',4);
    glowCanvas.style.mixBlendMode='screen'; glowCanvas.style.display='none';
    let glow, enabled=false;
    function enableProceduralGlow(flag) {
      if (flag && glow===undefined) glow=initQuadGL(glowCanvas,glowFS);
      enabled=!!(flag && glow);
      glowCanvas.style.display=enabled?'block':'none'; return enabled;
    }
    function renderProceduralGlow(t,intensity=.65,fx=.5,fy=.42,colA=[1,.85,.58],colB=[.56,.9,.8]) {
      if (!enabled) return;
      const {gl,prog,u}=glow;
      if (glowCanvas.width!==glCanvas.width) glowCanvas.width=glCanvas.width;
      if (glowCanvas.height!==glCanvas.height) glowCanvas.height=glCanvas.height;
      gl.useProgram(prog); gl.uniform4f(u('pulse'),t,clamp(intensity),fx,fy);
      gl.uniform3fv(u('warm'),colA); gl.uniform3fv(u('cool'),colB); glow.draw();
    }
    function destroy() {
      enabled=false; glow?.destroy(); glow=null;
      for (const el of [glCanvas,fxCanvas,glowCanvas]) { el.remove(); el.width=el.height=1; }
    }
    return {glCanvas,fxCanvas,glowCanvas,enableProceduralGlow,renderProceduralGlow,destroy};
  }
  function loadImageSafe(src) {
    return new Promise(resolve=>{
      if (!src) { resolve({img:null,ok:false}); return; }
      const img=new Image();
      const finish=ok=>{ img.onload=img.onerror=null; resolve({img:ok?img:null,ok}); };
      if (!local) img.crossOrigin='anonymous';
      img.decoding='async'; img.onload=()=>finish(img.naturalWidth>0 && img.naturalHeight>0);
      img.onerror=()=>finish(false); img.src=src;
    });
  }
  async function loadSceneMedia(scene) {
    const [raw,art,alt]=await Promise.all([scene.raw,scene.art,scene.rawAlt].map(loadImageSafe));
    return {rawImg:raw.img,artImg:art.img,rawAltImg:alt.img,rawOk:raw.ok,artOk:art.ok,rawAltOk:alt.ok,canUseWebGLTextures:!local};
  }
  window.CINEMA.shaders={FULLSCREEN_VS,GLSL_NOISE,clamp,lerp,smoothstep,hash1,fbm1,drawCover,drawPlaceholder,initQuadGL,createStagePair,loadSceneMedia,loadImageSafe};
})();
