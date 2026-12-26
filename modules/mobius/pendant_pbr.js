(() => {
  'use strict';
  const M = (window.__MOBIUS_ENGINE__ = window.__MOBIUS_ENGINE__ || {});
  const clamp = x => Math.min(1, Math.max(0, x));
  const identity = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  const eye = [0,0,6];

  // 物件坐标固定银沙和切面；摄影棚留在世界坐标，灯带随把玩滑过棱线。
  const vertex = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 normal;
  layout(location=2) in float tag;
  uniform mat4 model, vp;
  out vec3 P, W, N;
  out float material;
  void main(){
    vec4 world=model*vec4(position,1.);
    P=position; W=world.xyz; N=mat3(model)*normal; material=tag;
    gl_Position=vp*world;
  }`;

  // 灯箱用有软边的角域光源逼近，粗糙度决定反射卷积的宽度。
  const studio = `#version 300 es
  precision highp float;
  in vec3 P, W, N;
  in float material;
  uniform vec3 camera;
  uniform vec4 cue;
  out vec4 frag;
  const vec3 cool=vec3(.84,.93,1.10), warm=vec3(1.19,.87,.59);
  float sat(float x){return clamp(x,0.,1.);}
  float sq(float x){return x*x;}
  float strip(float d,float h,float blur){
    return 1.-smoothstep(max(0.,h-blur),h+blur,abs(d));
  }
  float seed(vec3 p){
    p=fract(p*vec3(.1031,.11369,.13787));
    p+=dot(p,p.yzx+19.19);
    return fract((p.x+p.y)*p.z);
  }
  vec3 room(vec3 r,float rough){
    vec3 d=normalize(r+W*.155+vec3(.042*sin(cue.x*.47),.023*cos(cue.x*.39),0.));
    float b=.009+1.43*sq(rough);
    float y=d.y+.17*d.x-.08*d.z, x=d.x-.18*d.y;
    float front=smoothstep(-.46,.52,d.z);
    vec3 c=mix(vec3(.042,.046,.064),vec3(.49,.53,.63),.5+.5*d.y);
    c+=vec3(1.02,1.04,1.10)*front*(.15+1.34*strip(x-.16,.48,b+.25));
    c+=vec3(3.55,3.68,3.86)*strip(y-.68,.216,b+.103)*strip(x,.87,b);
    c+=cool*3.9*strip(x-.765,.094,b+.026)*strip(y+.16,.90,b);
    c+=vec3(1.01,1.,.99)*(.38+2.36*strip(y-.21,.32,b+.16))*strip(x+.858,.163,b+.10);
    c+=vec3(1.66,1.69,1.78)*strip(y+.715,.191,b+.16);
    c+=cool*(.32+1.68*strip(x+.15,.72,b))*strip(y+.36,.057,b+.027);
    // 两块带弧度的遮光板在左肩、右下折面相交；窄灯紧贴板沿，保留炭黑内芯。
    float cut=y+.095-.14*d.z+.072*x*x, side=x+.547-.10*sq(y-.18);
    float wide=strip(x+.12,.805,b+.065), tall=strip(y-.11,.59,b+.092);
    float flag=max(strip(cut,.102,b+.034)*wide,strip(side,.073,b+.022)*tall);
    float polish=1.-smoothstep(.115,.37,rough);
    vec3 black=vec3(.008,.011,.019)+vec3(.029,.032,.043)*sat(5.*abs(cut));
    c=mix(c,black,flag*(.32+.68*polish));
    float blade=strip(cut+.128,.018,b)*wide+strip(side-.103,.016,b)*tall;
    return c+cool*(4.6*blade*polish);
  }
  vec3 develop(vec3 c){
    c=max(vec3(0.),.48*c);
    return pow(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.),vec3(.45455));
  }
  void expose(vec3 c,float grazing,float part){
    float s=cue.y;
    float arrival=.225+.30*sat(.49-.41*P.y+.12*P.x)+part;
    arrival=mix(arrival,.024+.06*part,grazing);
    float a=smoothstep(arrival,arrival+.35,s);
    float rim=4.*a*(1.-a);
    vec3 rgb=develop(c+rim*mix(warm,cool,s)*(.48+1.7*grazing));
    frag=vec4(rgb*a,a);
  }`;

  const silver = studio + `
  uniform sampler2D atlas;
  uniform bool hasAtlas;
  uniform float memory;
  uniform int piece;
  uniform mat4 model;
  uniform vec3 stones[10];
  vec3 ggx(vec3 n,vec3 v,vec3 l,float rough,vec3 f0){
    vec3 h=normalize(v+l);
    float nv=max(.001,dot(n,v)), nl=max(.0,dot(n,l)), nh=sat(dot(n,h));
    float a2=sq(rough*rough), den=nh*nh*(a2-1.)+1.;
    float D=a2/(3.14159265*den*den);
    float G=.5/max(.0001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
    vec3 F=f0+(1.-f0)*pow(1.-sat(dot(v,h)),5.);
    return F*min(6.,D*G*nl*.21);
  }
  vec3 film(vec3 r){
    // 沿环切向滑片，反射方向控制卷曲和视差。掠视时保留白亮银边。
    vec2 radial=normalize(P.xy);
    vec3 local=transpose(mat3(model))*r;
    float slide=dot(local.xy,vec2(-radial.y,radial.x));
    float u=fract(atan(P.y,P.x)/6.2831853+.5+.033*slide+.007*cue.x)*13.;
    float frame=floor(u);
    vec2 t=vec2(fract(u),.5+.41*dot(radial,local.xy)+.06*slide);
    vec2 grid=vec2(mod(frame,4.),floor(frame*.25));
    vec2 uv=(grid+clamp(t,.023,.977))*.25;
    vec3 ink=vec3(.24+.40*seed(vec3(grid,1.))+.31*strip(t.y-.54+.27*slide,.11,.21));
    if(hasAtlas) ink=textureLod(atlas,uv,1.45).rgb;
    float l=dot(ink,vec3(.30,.59,.11));
    float gate=strip(t.x-.5,.416,.081)*strip(t.y-.5,.335,.095);
    float perf=strip(abs(t.y-.5)-.428,.019,.021)*strip(fract(t.x*7.)-.5,.17,.093);
    return (vec3(1.,.51,.16)*(.12+1.48*l*l)+.41*ink)*gate+warm*perf*.24;
  }
  void main(){
    vec3 v=normalize(camera-W), n=normalize(N);
    if(dot(n,v)<0.) n=-n;
    float edge=1.-sat(dot(n,v));
    float frost=smoothstep(.25,.75,material);
    float rough=mix(.078,.372,frost);
    vec3 r=reflect(-v,n);
    // 先在光滑法线上估算像素覆盖，避免微粒自身将镜面反射过度模糊。
    float footprint=length(fwidth(P));
    float blur=min(.148,.35*length(fwidth(r)));
    float grain=0., brush=0., flash=0.;
    vec3 key=normalize(vec3(-.34+.08*sin(.53*cue.x),.66,.73));
    vec3 rim=normalize(vec3(.88,-.25,.45));
    if(frost>0.){
      // 圆柱坐标的长颗粒顺着环带，短颗粒锁在物件上。远景逐级收掉亚像素噪声。
      float fine=1.-smoothstep(.004,.015,footprint);
      vec3 cell=floor(P*137.);
      vec3 grit=vec3(seed(cell),seed(cell.zxy+43.1),seed(cell.yzx+8.61))-.5;
      vec3 streak=floor(vec3(atan(P.y,P.x)*39.,length(P.xy)*188.,P.z*188.));
      brush=(seed(streak)-.5)*(.64+.36*fine);
      grain=(grit.x+.65*grit.y)*(.69+.31*fine);
      vec3 slope=mat3(model)*grit;
      vec3 facet=normalize(n+slope*.83);
      n=normalize(n+slope*frost*(.034+.067*fine));
      r=reflect(-v,n);
      vec3 fill=normalize(vec3(-.54,-.55,.64));
      float glint=pow(sat(dot(facet,normalize(v+key))),132.)+
                  pow(sat(dot(facet,normalize(v+rim))),150.)+
                  pow(sat(dot(facet,normalize(v+fill))),122.);
      flash=glint*(.24+9.4*smoothstep(.59,.96,grit.z+.5))*(.57+.43*fine);
    }
    vec3 f0=vec3(.97,.965,.95);
    vec3 fresnel=mix(f0,vec3(1.),pow(edge,5.));
    vec3 env=room(r,sqrt(sq(rough)+.16*blur));
    vec3 c=env*fresnel;
    c+=ggx(n,v,key,rough,f0)+cool*.7*ggx(n,v,rim,rough,f0);
    if(frost>0.){
      vec3 silk=vec3(.70,.751,.86)*(.49+.65*sat(dot(n,key))+.18*sat(dot(n,rim)));
      vec3 sand=(.195*c+.75*silk)*(1.+.81*grain+.47*brush);
      c=mix(c,sand+cool*flash,frost);
    }
    if(piece==0){
      vec3 rail=stones[9]-stones[0];
      vec3 off=P-stones[0];
      float contact=length(off-rail*sat(dot(rail,off)/max(.0001,dot(rail,rail))));
      c*=.33+.67*smoothstep(.082,.27,contact);
      if(memory>0.){
        float sweep=strip(r.y+.17*r.x-.19*sin(.68*cue.x+3.*P.x),.36,.36);
        float veil=memory*(1.-frost)*(1.-edge*edge)*(.54+.46*sweep);
        // 暗板和刀锋高光仍在底下可见，暖光主要停留在中间调。
        float density=smoothstep(.01,.39,c.g)*(1.-.68*smoothstep(1.8,5.,c.g));
        vec3 reflected=film(r)*1.56+vec3(.35,.16,.043)*sweep;
        c+=veil*((.16+.84*density)*reflected-.58*density*c);
      }
    } else if(piece==1){
      vec3 rail=stones[9]-stones[0];
      vec3 off=P-stones[0];
      float u=clamp(dot(rail,off)/max(.0001,dot(rail,rail)),-.049,1.049);
      float pitch=length(rail)/9.;
      float seat=length((off-u*rail).xy)/pitch;
      float inset=1.-smoothstep(.50,.73,seat);
      float z=off.z/pitch;
      c*=1.-.96*inset*smoothstep(-1.02,-.41,z)*(1.-smoothstep(-.245,.05,z));
    }
    c+=cool*(.17*edge*edge+1.09*pow(edge,8.));
    expose(c,smoothstep(.36,.99,edge),piece==2?.105:0.);
  }`;

  // 白托帕石：冠部空气界面、亭部两次反射和出射光的微色散。
  const gem = studio + `
  uniform mat4 model;
  uniform vec3 stones[10];
  vec3 pavilion(vec2 hit,float phase){
    float a=atan(hit.y,hit.x+.000001)+phase;
    a=(floor(a*1.27323954)+.5)*.78539816-phase;
    return normalize(mat3(model)*vec3(cos(a),sin(a),-1.14));
  }
  void main(){
    int i=clamp(int(material+.5),0,9);
    vec3 p=P-stones[i], n=normalize(N), v=normalize(camera-W);
    if(dot(v,n)<0.) n=-n;
    float k=float(i), lit=smoothstep(.19,.72,cue.z-k);
    float selected=1.-step(.45,abs(cue.w-k));
    float nv=sat(dot(n,v)), eta=1.63;
    float F=mix(sq((eta-1.)/(eta+1.)),1.,pow(1.-nv,5.));
    vec3 through=refract(-v,n,1./eta);
    // 从台面入射点沿折射方向估算落在亭部的扇区。旋转时，亮暗刻面跨过台面。
    float pitch=length(stones[9]-stones[0])/9.;
    mat3 inv=transpose(mat3(model));
    vec2 hit=p.xy/pitch+.34*(inv*through).xy;
    float phase=.39269908-.115*sin(k*2.4);
    vec3 bounce=reflect(through,pavilion(hit,phase));
    vec3 exitRay=reflect(bounce,pavilion(hit+.56*(inv*bounce).xy,phase+.19635));
    vec3 crown=reflect(-v,n);
    vec3 surface=room(crown,.073);
    vec3 inner=room(bounce,.083)*.20+room(exitRay,.062)*.86;
    vec3 slit=normalize(vec3(.41+.09*sin(cue.x*.6),.79,.55));
    float split=dot(exitRay,slit)+.04*sin(2.*k);
    vec3 delta=(vec3(split)-vec3(.519,.54,.562))*30.;
    vec3 spectrum=exp(-delta*delta);
    float blaze=pow(sat(dot(exitRay,normalize(vec3(-.5,.41,.79)))),30.)+pow(sat(dot(crown,slit)),36.);
    float fire=pow(sat(.5+.5*sin(cue.x*1.83+6.*dot(bounce,slit)+k*2.36)),12.);
    float path=smoothstep(-.32,.36,dot(bounce,slit)+.26*split);
    float table=smoothstep(.97,.995,abs(dot(n,normalize(model[2].xyz))));
    float girdle=smoothstep(.398,.489,length(p.xy)/pitch);
    vec3 c=mix(inner*vec3(.91,.978,1.11),surface,F)+.055*surface;
    c*=mix(.088,1.53,path)*(.08+.92*lit);
    c+=lit*(spectrum*.28+cool*(.045+blaze*5.6+fire*(.22+path)+table*(.36+1.7*path)));
    c*=1.-.76*girdle;
    c+=selected*lit*vec3(1.,.91,.78)*(.28+.45*fire);
    expose(c,.45+.54*(1.-nv),.04);
  }`;

  // 给每颗石头画一张朝镜头的小光片。测试深度，背面与遮挡处没有透墙星芒。
  const flareVertex = `#version 300 es
  precision highp float;
  uniform mat4 vp,model;
  uniform vec3 stones[10],camera;
  uniform vec2 resolution;
  uniform vec4 cue;
  out vec2 q;
  flat out float strength;
  void main(){
    int i=gl_InstanceID;
    float k=float(i), age=cue.z-k;
    vec3 center=stones[i];
    float pitch=length(stones[9]-stones[0])/9.;
    vec4 world=model*vec4(center+vec3(0.,0.,.31*pitch),1.);
    vec4 clip=vp*world;
    vec4 other=vp*(world+vec4(1.47*pitch*length(model[0].xyz),0.,0.,0.));
    float radius=length((other.xy/other.w-clip.xy/clip.w)*resolution)*.5;
    float face=dot(normalize(model[2].xyz),normalize(camera-world.xyz));
    float chosen=1.-step(.4,abs(cue.w-k));
    float attack=1.-smoothstep(.0,.39,abs(age-.5));
    float wink=pow(max(0.,cos(cue.x*1.83-k*2.4)),54.);
    float pulse=.88+.12*sin(cue.x*3.7);
    strength=max(.17*wink+.79*attack,chosen*pulse)*
      smoothstep(.18,.49,face)*smoothstep(.22,.49,age)*smoothstep(.24,.64,cue.y);
    int j=gl_VertexID;
    q=vec2((j==0||j==3||j==5)?-1.:1.,(j==0||j==1||j==3)?-1.:1.);
    clip.xy+=q*max(6.,radius)*(.84+1.93*chosen*pulse+.34*attack)*2.*clip.w/resolution;
    gl_Position=clip;
  }`;
  const flareFragment = `#version 300 es
  precision highp float;
  in vec2 q;
  flat in float strength;
  out vec4 frag;
  void main(){
    vec2 p=abs(mat2(.991,-.133,.133,.991)*q);
    float d=length(p);
    float halo=.21*exp(-d*5.)+.73*exp(-d*17.);
    // 由有符号光片坐标求像素宽度，星心跨像素时保持连续；四臂向末端收针。
    vec2 w=max(fwidth(q)*.55,vec2(.007+.028*exp(-d*7.)));
    vec2 radial=p/w;
    float rays=exp(-p.x*3.15-radial.y*radial.y)+.80*exp(-p.y*4.15-radial.x*radial.x);
    float a=min(1.,strength*(halo+1.63*rays))*(1.-smoothstep(.69,1.,d));
    frag=vec4(mix(vec3(1.,.975,.93),vec3(.69,.84,1.),smoothstep(.045,.39,d))*a,a);
  }`;

  function createRenderer(gl, meshes = M.geometry.buildPendantMeshes()) {
    const buffers = [], arrays = [], programs = [];
    const atlas = gl.createTexture();
    let uploaded = false, closed = false;
    function destroy() {
      if (closed) return;
      closed = true;
      for (const b of buffers) gl.deleteBuffer(b);
      for (const a of arrays) gl.deleteVertexArray(a);
      for (const p of programs) gl.deleteProgram(p);
      gl.deleteTexture(atlas);
    }
    function program(vs, fs) {
      const id = gl.createProgram(); programs.push(id);
      for (const [type, text] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader,text); gl.compileShader(shader);
        gl.attachShader(id,shader); gl.deleteShader(shader);
        if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      }
      gl.linkProgram(id);
      if (!gl.getProgramParameter(id,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(id));
      const u = {id};
      for (let i=0; i<gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS); i++) {
        const name = gl.getActiveUniform(id,i).name;
        u[name.replace(/\[0\]$/,'')] = gl.getUniformLocation(id,name);
      }
      return u;
    }
    function mesh(data, dynamic=false) {
      const vao = gl.createVertexArray(); arrays.push(vao); gl.bindVertexArray(vao);
      const bind = (target, data, usage) => {
        const b = gl.createBuffer(); buffers.push(b);
        gl.bindBuffer(target,b); gl.bufferData(target,data,usage); return b;
      };
      const attr = (loc, array, size) => {
        const b = bind(gl.ARRAY_BUFFER,array,dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,size,gl.FLOAT,false,0,0); return b;
      };
      const pos = attr(0,data.positions,3), norm = attr(1,data.normals,3);
      const tag = data.gemIndex || data.finishMask;
      if (tag) attr(2,tag,1);
      bind(gl.ELEMENT_ARRAY_BUFFER,data.indices,gl.STATIC_DRAW);
      gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER,null);
      const type = data.indices.BYTES_PER_ELEMENT===4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      return {
        update(next) {
          gl.bindBuffer(gl.ARRAY_BUFFER,pos); gl.bufferSubData(gl.ARRAY_BUFFER,0,next.positions);
          gl.bindBuffer(gl.ARRAY_BUFFER,norm); gl.bufferSubData(gl.ARRAY_BUFFER,0,next.normals);
          gl.bindBuffer(gl.ARRAY_BUFFER,null);
        },
        draw() {
          gl.bindVertexArray(vao);
          if (!tag) gl.vertexAttrib1f(2,0);
          gl.drawElements(gl.TRIANGLES,data.indices.length,type,0);
        }
      };
    }
    let metal, crystal, star, band, bail, gems, links;
    const centers = new Float32Array(30);
    try {
      meshes.gems.centers.forEach((p,i)=>centers.set(p,3*i));
      metal = program(vertex,silver); crystal = program(vertex,gem); star = program(flareVertex,flareFragment);
      band = mesh(meshes.band); bail = mesh(meshes.bail); gems = mesh(meshes.gems);
      links = mesh(meshes.chain.buildLinks(0,0,0),true);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,atlas);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
      gl.bindTexture(gl.TEXTURE_2D,null);
    } catch (err) { destroy(); throw err; }

    function setReflectionAtlas(source, allowUpload) {
      uploaded = false;
      if (closed || allowUpload!==true || !source || !/^https?:$/.test(location.protocol) || source.safeToRead===false) return false;
      if (source instanceof HTMLImageElement) {
        if (!source.complete || !source.naturalWidth || new URL(source.currentSrc||source.src,location.href).origin!==location.origin) return false;
      } else if (!(source instanceof HTMLCanvasElement) || !source.width || !source.height) return false;
      gl.activeTexture(gl.TEXTURE0);
      const flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
      try {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        gl.bindTexture(gl.TEXTURE_2D,atlas);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
        gl.generateMipmap(gl.TEXTURE_2D);
        uploaded = true;
      } catch (_) { /* 画布来源在加载途中变化时，保留程序胶片。 */ }
      finally { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flip); gl.bindTexture(gl.TEXTURE_2D,null); }
      return uploaded;
    }

    function render(s) {
      const solid = clamp(s.solidify ?? 1), t = s.time || 0;
      if (closed || solid<=0 || gl.isContextLost()) return;
      const width = s.width || gl.drawingBufferWidth, height = s.height || gl.drawingBufferHeight;
      links.update(meshes.chain.buildLinks(s.swayX||0,s.swayY||0,t));
      gl.viewport(0,0,width,height);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW); gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,atlas);
      const setup = u => {
        gl.useProgram(u.id);
        gl.uniformMatrix4fv(u.model,false,s.modelMat || identity);
        gl.uniformMatrix4fv(u.vp,false,s.viewProj);
        gl.uniform3fv(u.camera,s.camPos || eye); gl.uniform3fv(u.stones,centers);
        gl.uniform4f(u.cue,t,solid,s.gemLit ?? 10,s.activeGem ?? -1);
      };
      setup(metal);
      gl.uniform1i(metal.atlas,0); gl.uniform1i(metal.hasAtlas,uploaded);
      gl.uniform1f(metal.memory,clamp(s.memoryGlow || 0));
      setup(crystal);
      function surfaces() {
        gl.useProgram(metal.id);
        gl.uniform1i(metal.piece,0); band.draw();
        gl.uniform1i(metal.piece,1); bail.draw();
        gl.uniform1i(metal.piece,2); links.draw();
        gl.useProgram(crystal.id); gems.draw();
      }
      // 凝固期先求最近深度，防止前后壁的半透明银重复累加。保留导演的背景。
      if (solid<1) {
        gl.colorMask(false,false,false,false); surfaces(); gl.colorMask(true,true,true,true);
        gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      }
      surfaces();
      gl.bindVertexArray(null); gl.disable(gl.CULL_FACE);
      gl.depthMask(false); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
      gl.blendFuncSeparate(gl.ONE,gl.ONE,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      setup(star); gl.uniform2f(star.resolution,width,height);
      gl.drawArraysInstanced(gl.TRIANGLES,0,6,10);
      gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.bindTexture(gl.TEXTURE_2D,null); gl.useProgram(null);
    }
    return {render,setReflectionAtlas,destroy};
  }

  // 降级路径同样使用真实网格，保留侧视厚度、前后遮挡、链节扭转和十颗独立切石。
  const caches = new WeakMap();
  function renderCanvas2DFallback(ctx,s) {
    const solid = clamp(s.solidify ?? 1);
    if (!solid) return;
    const w = s.width || ctx.canvas.width, h = s.height || ctx.canvas.height;
    const scale = Math.min(1.6,1200/Math.max(w,h));
    const width = Math.max(1,Math.round(w*scale)), height = Math.max(1,Math.round(h*scale));
    let cache = caches.get(ctx);
    if (!cache) {
      const canvas = document.createElement('canvas');
      cache = {canvas, g:canvas.getContext('2d'), meshes:s.meshes || M.geometry.buildPendantMeshes()};
      caches.set(ctx,cache);
    }
    const {canvas,g} = cache, meshes = s.meshes || cache.meshes;
    if (!cache.img || canvas.width!==width || canvas.height!==height) {
      canvas.width=width; canvas.height=height;
      cache.img=g.createImageData(width,height); cache.depth=new Float32Array(width*height);
    }
    const color=cache.img.data, z=cache.depth, m=s.modelMat || identity, a=s.viewProj;
    color.fill(0); z.fill(Infinity);
    const t=s.time || 0, light=.041*Math.sin(.47*t), lit=s.gemLit ?? 10;
    const glow=clamp(s.memoryGlow || 0), active=s.activeGem ?? -1;
    const unit=1/Math.hypot(m[0],m[1],m[2]);
    function draw(mesh,part) {
      const {positions:p,normals:n,indices:idx,finishMask:f,gemIndex:id}=mesh;
      const count=p.length/3;
      if (!cache.v || cache.v.length<count*6) cache.v=new Float32Array(count*6);
      const v=cache.v;
      for (let i=0,j=0; i<p.length; i+=3,j+=6) {
        const X=p[i],Y=p[i+1],Z=p[i+2];
        const x=m[0]*X+m[4]*Y+m[8]*Z+m[12],y=m[1]*X+m[5]*Y+m[9]*Z+m[13],d=m[2]*X+m[6]*Y+m[10]*Z+m[14];
        const iw=1/(a[3]*x+a[7]*y+a[11]*d+a[15]);
        v[j]=(.5+.5*(a[0]*x+a[4]*y+a[8]*d+a[12])*iw)*width;
        v[j+1]=(.5-.5*(a[1]*x+a[5]*y+a[9]*d+a[13])*iw)*height;
        v[j+2]=(a[2]*x+a[6]*y+a[10]*d+a[14])*iw;
        const nx=(m[0]*n[i]+m[4]*n[i+1]+m[8]*n[i+2])*unit;
        const ny=(m[1]*n[i]+m[5]*n[i+1]+m[9]*n[i+2])*unit;
        const nz=(m[2]*n[i]+m[6]*n[i+1]+m[10]*n[i+2])*unit;
        const r=2*nz*(ny+.18*nx)+.16*y+light, q=2*nz*nx+.14*x;
        const frost=f ? f[i/3] : 0;
        let silver=178+53*r+27*q+62*clamp(1-Math.abs(q-.68)*5)+83*clamp(1-Math.abs(r+.64)*3.1);
        silver-=143*clamp(1-Math.abs(r+.07)*7.4)+98*clamp(1-Math.abs(q+.48)*8);
        silver+=(195-silver)*.65*frost+47*(1-Math.abs(nz))**4;
        let warmth=part===0 ? glow*(1-frost)*(25+19*Math.sin(13*Math.atan2(Y,X)+t*.51)) : 0;
        if (id) {
          const k=id[i/3];
          silver=(194+70*Math.sin(11*q+9*r+k*2.9+t*.7))*(.57+.62*clamp(lit-k));
          warmth=active===k ? 50 : -12;
        }
        v[j+3]=silver; v[j+4]=warmth; v[j+5]=frost;
      }
      for (let j=0;j<idx.length;j+=3) {
        const A=idx[j]*6,B=idx[j+1]*6,C=idx[j+2]*6;
        const x=v[A],y=v[A+1],bx=v[B],by=v[B+1],cx=v[C],cy=v[C+1];
        const den=(by-cy)*(x-cx)+(cx-bx)*(y-cy);
        if (den>=-1e-6) continue;
        const l=Math.max(0,Math.ceil(Math.min(x,bx,cx)-.5)), r=Math.min(width-1,Math.max(x,bx,cx)-.5);
        const top=Math.max(0,Math.ceil(Math.min(y,by,cy)-.5)), bottom=Math.min(height-1,Math.max(y,by,cy)-.5);
        for (let py=top;py<=bottom;py++) for (let px=l;px<=r;px++) {
          const u=((by-cy)*(px+.5-cx)+(cx-bx)*(py+.5-cy))/den;
          const b=((cy-y)*(px+.5-cx)+(x-cx)*(py+.5-cy))/den, c=1-u-b;
          if (u<0 || b<0 || c<0) continue;
          const at=py*width+px, d=u*v[A+2]+b*v[B+2]+c*v[C+2];
          if (d>=z[at] || d< -1 || d>1) continue;
          z[at]=d;
          let lum=u*v[A+3]+b*v[B+3]+c*v[C+3];
          const warm=u*v[A+4]+b*v[B+4]+c*v[C+4];
          const frost=u*v[A+5]+b*v[B+5]+c*v[C+5];
          if (frost>.05) lum+=frost*((Math.imul(at^at>>>7,1597334677)>>>24)-120)*.39;
          const alpha=clamp((solid-.26+.2*clamp((lum-160)/100))*1.85);
          color[4*at]=lum+warm; color[4*at+1]=lum+3; color[4*at+2]=lum+10-warm; color[4*at+3]=255*alpha;
        }
      }
    }
    draw(meshes.band,0); draw(meshes.bail,1); draw(meshes.gems,2);
    draw(meshes.chain.buildLinks(s.swayX||0,s.swayY||0,t),3);
    g.putImageData(cache.img,0,0);
    // 选中的星芒也遵循深度遮挡；在同一张离屏底片上叠光，避免污染外层画布状态。
    if (m[10]*unit>.18 && (active>=0 || lit<10) && solid>.24) {
      const mat=M.geometry.mat4Mul(a,m);
      for (let i=0;i<10;i++) {
        const intensity=i===active ? .93 : clamp(1-Math.abs(lit-i-.5)*2.2);
        if (!intensity) continue;
        const [X,Y,Z]=meshes.gems.centers[i];
        const p=M.geometry.projectPoint([X,Y,Z+.022],mat,width,height);
        if (!p.visible || p.z>z[Math.floor(p.y)*width+Math.floor(p.x)]) continue;
        const end=M.geometry.projectPoint([X+.22,Y,Z+.022],mat,width,height);
        const r=Math.max(6,Math.hypot(end.x-p.x,end.y-p.y));
        g.save(); g.translate(p.x,p.y); g.rotate(-.076); g.globalCompositeOperation='lighter';
        g.globalAlpha=intensity*clamp((solid-.24)*2.5);
        const halo=g.createRadialGradient(0,0,0,0,0,r);
        halo.addColorStop(0,'#fff9eb'); halo.addColorStop(.24,'#daeaff45'); halo.addColorStop(1,'#b8d6ff00');
        g.fillStyle=halo; g.fillRect(-r,-r,2*r,2*r);
        g.beginPath();
        for (let j=0;j<8;j++) {
          const d=j%2 ? Math.max(1,r*.045) : j%4 ? .64*r : r;
          g.lineTo(d*Math.cos(j*Math.PI/4),d*Math.sin(j*Math.PI/4));
        }
        g.closePath(); g.fill(); g.restore();
      }
    }
    ctx.drawImage(canvas,0,0,w,h);
  }
  M.pbr = {createRenderer,renderCanvas2DFallback};
})();
