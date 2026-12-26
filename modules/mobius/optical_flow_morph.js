(() => {
  'use strict';
  const M = (window.__MOBIUS_ENGINE__ = window.__MOBIUS_ENGINE__ || {});
  const TAU = Math.PI * 2, STRIDE = 24, STEPS = 8, SECTIONS = 256;
  const clamp = x => Math.max(0, Math.min(1, x));
  const frac = x => x - Math.floor(x);
  const mix = (a, b, f) => a + (b - a) * f;
  function smooth(a, b, t) {
    const f = clamp((t - a) / (b - a));
    return f * f * (3 - 2 * f);
  }
  // 全片 11.5 秒，凝银占 0.54～0.84。用绝对片时反求粒子轨迹，拖动也能逐帧回放。
  const beat = i => (7.740 + .09 * i - 6.21) / 3.45;
  const identity = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
  function compose(m, a = identity, b = identity) {
    for (let i = 0; i < 16; i++) {
      const r = i & 3, c = i & 12;
      m[i] = a[r]*b[c] + a[r+4]*b[c+1] + a[r+8]*b[c+2] + a[r+12]*b[c+3];
    }
  }

  // 图集仅信任胶片模块标记过的干净画布。本地版用同一格的预采样照片色。
  const swatches = ['ddac79','efc694','e59957','f1ae88','6885aa','7694a7','eab889','cf965e',
    'f5c998','517aa1','f2cbaa','de805a','ac8074','e3a774','93a9c6','d5b497'];
  function sampler(atlas) {
    const colors = Array.isArray(atlas) ? atlas : atlas?.palette || swatches;
    const palette = Array.from({length:16}, (_, i) => {
      const c = colors[i % colors.length] ?? swatches[i];
      if (typeof c !== 'string') return c;
      const n = parseInt(c.replace('#',''), 16);
      return [n >> 16, n >> 8 & 255, n & 255];
    });
    const w = atlas?.width, h = atlas?.height;
    const pixels = atlas?.safeToRead === true && w && h && atlas.getContext('2d')?.getImageData(0, 0, w, h).data;
    return (u, v, data, p) => {
      const cell = Math.floor(u * 16);
      const x = ((cell % 4 + frac(u * 16)) * w * .25) | 0;
      const y = (((cell >> 2) + (1 - v) * .5) * h * .25) | 0;
      const offset = (x + y * w) * 4;
      const valid = pixels && pixels[offset+3] > 0;
      for (let k = 0; k < 3; k++) data[p+k] = (valid ? pixels[offset+k] : palette[cell][k]) / 255;
      return Math.round(54*data[p] + 183*data[p+1] + 18*data[p+2]);
    };
  }

  // 四组非共轴平面波的解析旋度。每项 k·c=0，故任意时刻散度之和为零。
  // 在胶片物质坐标上存余弦、正弦两组系数，时间相位留给顶点端，省去逐帧差分。
  const modes = [
    [2.2,3.7,-1.6,  .111,-.066,0], [-4.5,2.8,4.8, .0768,0,.072],
    [7.1,-6.4,5.2,  0,.0416,.0512], [9.6,8.8,14.7, -.0264,.0288,0]
  ];
  // 凝银期间镜头正对环心。沿厚带两面取内外轮廓，保留扭转时的宽窄与真实深度。
  // 只采一次，和光流分片预热；末截面直接复用首截面，避免莫比乌斯反边接缝。
  function* seedFilm(geometry) {
    const edges = new Float32Array((SECTIONS+1)*6);
    for (let i=0; i<SECTIONS; i++) {
      if (!(i%32)) yield;
      let lo=Infinity, hi=-Infinity;
      for (let j=0; j<8; j++) {
        const u=i/SECTIONS+(j>>2), v=(j%4)*.5-1;
        const pos=geometry.sampleBandSurface(u,v).pos;
        const r=pos[0]*pos[0]+pos[1]*pos[1];
        if (r<lo) { lo=r; edges.set(pos,i*6); }
        if (r>hi) { hi=r; edges.set(pos,i*6+3); }
      }
    }
    edges.copyWithin(SECTIONS*6,0,6);
    return edges;
  }
  function* seedField(geometry, atlas, gems, count) {
    const data = new Float32Array(count * STRIDE);
    const photo = sampler(atlas), rank = new Uint8Array(count), bins = new Uint16Array(256);
    const ribbon = M.wallRibbon?.sampleRibbonSurface;
    // 低差异点列，没有整齐的经纬线；色值分桶只统计一次，最亮的 15% 均分给十颗石头。
    for (let i = 0; i < count; i++) {
      if (i && !(i % 512)) yield;
      const p = i * STRIDE, u = frac(.5 + i * .75487766624669);
      const v = 1.999 * (frac(.5 + i * .56984029099805) - .5);
      const q = ribbon?.(u, v);
      const pos = q?.pos || q || geometry.sampleBandSurface(u,v).pos;
      data.set(pos, p);
      data[p+3] = frac((i+1) * .4142135623731);
      data[p+7] = u; data[p+11] = v;
      rank[i] = photo(u, v, data, p+8);
      bins[rank[i]]++;
      for (const m of modes) {
        const a = m[0]*pos[0] + m[1]*pos[1] + m[2]*pos[2];
        const c = Math.cos(a), s = Math.sin(a);
        for (let j = 0; j < 3; j++) {
          data[p+12+j] += c * m[3+j];
          data[p+16+j] += s * m[3+j];
        }
      }
    }
    let sum = 0;
    for (let b = 255; b >= 0; b--) { const n = bins[b]; bins[b] = sum; sum += n; }
    for (let i = 0; i < count; i++) {
      if (!(i % 384)) yield;
      const p = i * STRIDE, u = data[p+7], v = data[p+11], seed = data[p+3];
      const order = bins[rank[i]]++, star = order < count * .15;
      const lane = Math.sin(3*TAU*u + 2*v*Math.cos(Math.PI*u));
      const drift = .82 + .15*v*Math.sin(Math.PI*u + .47) + .075*lane + .065*v*v + .035*seed;
      let end, arrival, turn, finish = 0;
      if (star) {
        const index = order % 10;
        end = gems[index];
        turn = frac(Math.atan2(end[1], end[0]) / TAU - u - .12) + .12;
        // 主束沿音头逐颗收尖，少量余丝在下一颗点亮前归位。
        arrival = beat(index) + .010*(seed-.46) + .018*smooth(.76,1,seed);
      } else {
        turn = drift;
        const dest = u + turn;
        // 厚银带由两面拼成，保留几何模块的两周延拓；单周接口仍按反边接缝采样。
        const target = geometry.bandFrame ? geometry.sampleBandSurface(dest % 2, v)
          : geometry.sampleBandSurface(frac(dest), (Math.floor(dest)&1) ? -v : v);
        end = target.pos; finish = target.finish || 0;
        arrival = .755 + .065*seed + .026*lane;
      }
      // 终点先逆转至随动系，沿周向输运时插值截面，避免扭带从环心抄近路。
      const a = TAU * turn, c = Math.cos(a), s = Math.sin(a);
      data[p+4] = c*end[0] + s*end[1]; data[p+5] = c*end[1] - s*end[0];
      data[p+6] = end[2]; data[p+7] = a;
      data[p+15] = arrival; data[p+19] = star ? 1 : 0;
      const ridge = Math.cos(23*v + 4*Math.cos(TAU*u)) * .5 + .5;
      data[p+20] = .55 + .85*ridge + .34*seed;
      data[p+21] = (.023 + .049*seed + .019*ridge) * (star ? .56 : 1);
      data[p+22] = .5 + .5*lane;
      data[p+23] = finish;
    }
    // 让最细的一层轮廓光最后落笔，防止大束密集暗丝吞掉银边。
    let last = count - 1;
    for (let i = count - 1; i >= 0; i--) {
      if (data[i*STRIDE+3] < .976) continue;
      for (let k=0; k<STRIDE; k++) {
        const a=i*STRIDE+k, b=last*STRIDE+k, temp=data[a];
        data[a]=data[b]; data[b]=temp;
      }
      last--;
    }
    return data;
  }

  const vertex = `#version 300 es
  precision highp float;
  layout(location=0) in vec4 birth;
  layout(location=1) in vec4 goal;
  layout(location=2) in vec4 dye;
  layout(location=3) in vec4 fieldC;
  layout(location=4) in vec4 fieldS;
  layout(location=5) in vec4 strand;
  uniform mat4 mvp;
  uniform vec2 viewport;
  uniform float progress, scale, release;
  uniform vec2 clasp;
  out vec4 tint;
  out vec2 uv;
  vec2 spin(vec2 p, float a) {
    float c=cos(a), s=sin(a);
    return vec2(c*p.x-s*p.y,s*p.x+c*p.y);
  }
  vec3 path(float t) {
    float star=fieldS.w, age=clamp(t/fieldC.w,0.,1.);
    float drift=smoothstep(0.,1.,age);
    float focus=smoothstep(.32,1.,age);
    float lift=smoothstep(0.,.43,age)*(1.-smoothstep(.54,1.,age));
    float phi=5.7*t+.38*dye.w;
    vec3 curl=cos(phi)*fieldC.xyz-sin(phi)*fieldS.xyz;
    vec3 r=mix(birth.xyz,goal.xyz,focus)+curl*lift*strand.x;
    r.xy+=birth.xy*(.09+.13*dye.w*dye.w+.055*strand.z)*lift;
    float angle=goal.w*drift;
    if(star>.5) {
      // 在随动系里分别收束角度和半径，避免跨过环心抄直线；到石心时两项误差均为零。
      float k=1.-smoothstep(.56,1.,age), guide=smoothstep(.42,.82,age);
      float arc=k*(.58+.21*dye.w+.09*strand.z);
      angle=mix(angle,goal.w-arc,guide);
      r.xy=mix(r.xy,goal.xy*(1.+k*(.16+.07*dye.w)),guide);
      r.z+=.12*lift;
    }
    r.xy=spin(r.xy,angle);
    return r;
  }
  void main() {
    float lag=float(gl_VertexID/2)/${STEPS}.;
    float side=float(gl_VertexID%2)*2.-1.;
    float star=fieldS.w, seed=birth.w, v=dye.w;
    float t=progress-lag*strand.y*smoothstep(0.,.14,progress);
    vec3 p=path(t);
    vec4 a=mvp*vec4(p,1.);
    vec4 b=mvp*vec4(path(t-.0016),1.);
    vec2 vel=(a.xy*b.w-b.xy*a.w)*viewport;
    vec2 n=vec2(-vel.y,vel.x)*inversesqrt(max(dot(vel,vel),.00000001));
    float glint=smoothstep(.974,.993,seed);
    float width=(1.12+1.35*glint-.19*star)*scale*(1.-.69*lag);
    a.xy+=2.*side*n*width*a.w/viewport;
    gl_Position=a;
    // 内圈先冷凝，外围长尾还带着底片暖色。主片时刻 .68 对应这里的 .4667。
    float rim=smoothstep(1.01,1.26,length(p.xy));
    float melt=smoothstep(.256,.465,t-.171*rim+.108*star+.037*(strand.z-.5));
    float beam=.5+.5*sin(9.*v+4.*p.y-10.*t+2.*strand.z);
    float caustic=pow(beam,5.)*(1.-.35*strand.w);
    vec3 warm=dye.rgb*vec3(.94,.84,.77)+vec3(.24,.135,.072);
    vec3 silver=mix(vec3(.43,.55,.70),vec3(.749,.816,.902),.48+.52*strand.z);
    silver=mix(silver,vec3(.965,.980,1.),min(1.,.35+caustic+.60*star));
    vec3 ink=mix(warm,silver,melt);
    float life=smoothstep(.003,.12,t)*(1.-smoothstep(fieldC.w-.025,fieldC.w+.017,t));
    float fade=mix(release,1.,star)*(1.-smoothstep(.8,1.,progress));
    // 让出斜扣正面，防止过境丝束盖住已点亮的托帕石。
    float slot=abs(dot(p.xy,vec2(-clasp.y,clasp.x)));
    float gap=smoothstep(.25,.412,t)*step(0.,dot(p.xy,clasp))*(1.-smoothstep(.74,1.60,slot));
    float opacity=.068+.092*strand.z+.12*caustic+.58*glint;
    opacity*=mix(1.,1.26-.44*rim,melt)*mix(1.-.983*gap,.72-.49*gap,star);
    float vignette=1.-smoothstep(.90,1.,abs(a.x/a.w));
    ink=mix(ink,mix(vec3(1.,.825,.565),vec3(.97,.98,1.),melt),glint*.91);
    tint=vec4(ink,opacity*life*fade*vignette*(1.-lag*lag));
    uv=vec2(side,lag);
  }`;
  const fragment = `#version 300 es
  precision mediump float;
  in vec4 tint;
  in vec2 uv;
  out vec4 pixel;
  void main() {
    float r=abs(uv.x);
    float core=1.-smoothstep(.04,.46,r);
    float edge=1.-smoothstep(.04,1.,r);
    float alpha=tint.a*(.76*core+.24*edge)*(1.-uv.y);
    pixel=vec4(tint.rgb*alpha,alpha);
  }`;

  // 一条双边三角带承载银液。角向相位全部在顶点端求值，两侧异速起伏，
  // 横截面上用游动的明暗反射带、菲涅耳细边和窄焦线表现弯月形液面。
  const filmVertex = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 edge;
  uniform mat4 mvp;
  uniform vec2 clasp;
  uniform float progress;
  out vec4 wave;
  out float cover;
  void main() {
    float t=progress, v=float(gl_VertexID%2);
    float a=float((gl_VertexID/2)%${SECTIONS})*6.28318530718/${SECTIONS}.;
    float f=a-4.7*t;
    float swell=cos(2.*f+.54*sin(3.*a-9.*t));
    float run=sin(5.*f+.62*sin(3.*a+7.*t));
    float ripple=sin(11.*a-33.*t+.93*run)+.44*cos(23.*a-57.*t);
    float peak=smoothstep(-.71,.96,swell+.26*run+.13*ripple);
    float liquid=1.-smoothstep(.49,.84,t);
    float delta=.019*run+.012*ripple+(2.*v-1.)*(.018+.035*peak+.008*sin(17.*f+2.*v));
    vec3 p=edge;
    p.xy+=normalize(edge.xy)*delta*liquid;
    gl_Position=mvp*vec4(p,1.);
    float slot=abs(dot(p.xy,vec2(-clasp.y,clasp.x)));
    float open=mix(smoothstep(.64,1.72,slot),1.,step(dot(p.xy,clasp),0.));
    cover=open*smoothstep(.252,.478,t+.066*(peak-.57))*liquid;
    wave=vec4(v,peak,.115*run+.048*ripple,.5+.5*cos(7.*a-21.*t+1.7*ripple));
  }`;
  const filmFragment = `#version 300 es
  precision mediump float;
  in vec4 wave;
  in float cover;
  out vec4 pixel;
  void main() {
    float v=wave.x, peak=wave.y, d=min(v,1.-v);
    float x=v+wave.z*(.45+2.*v*(1.-v));
    float aa=clamp(fwidth(v),.009,.12);
    float rim=1.-smoothstep(.009,.055+aa,d);
    float glint=1.-smoothstep(.005,.021+aa,abs(x-.69-.06*wave.w));
    float trough=smoothstep(.011,.106,abs(x-.54-.045*wave.w));
    float pool=1.-smoothstep(.02,.42,abs(x-.32));
    float light=clamp(.20+.52*peak+.34*pool+.13*wave.w,0.,1.);
    vec3 c=mix(vec3(.749,.816,.902),vec3(.965,.980,1.),light);
    c=mix(vec3(.32,.45,.63),c,.35+.65*trough);
    c=mix(c,vec3(1.),max(glint,rim));
    float opacity=cover*(.25+.39*peak+.20*pool+.09*wave.w+.19*glint+.19*rim);
    float alpha=min(.95,opacity)*smoothstep(0.,.5*aa,d);
    pixel=vec4(c*alpha,alpha);
  }`;

  // 斜扣的十个闪点共用一次绘制。星芒在屏幕空间衍射，中心随模型投影。
  const sparkVertex = `#version 300 es
  precision highp float;
  uniform mat4 mvp;
  uniform vec2 viewport;
  uniform float scale;
  uniform vec4 jewels[10];
  out vec2 q;
  out float power;
  void main() {
    vec4 gem=jewels[gl_InstanceID];
    vec4 p=mvp*vec4(gem.xyz,1.);
    vec2 side=vec2(float(gl_VertexID%2),float(gl_VertexID/2))*2.-1.;
    power=gem.w;
    p.xy+=side*scale*power*54.*p.w/viewport;
    gl_Position=p;
    float a=.18+.55*float(gl_InstanceID);
    q=mat2(cos(a),sin(a),-sin(a),cos(a))*side;
  }`;
  const sparkFragment = `#version 300 es
  precision mediump float;
  in vec2 q;
  in float power;
  out vec4 pixel;
  void main() {
    vec2 d=abs(q);
    float r=length(d);
    vec2 w=max(vec2(.011),.53*fwidth(q));
    float rays=exp(-d.x/w.x-d.y*3.2)+exp(-d.y/w.y-d.x*4.4);
    float fine=exp(-abs(d.x-d.y)/w.x-r*7.);
    float halo=exp(-r*6.);
    float a=min(1.,1.55*rays+.64*fine+.45*halo)*(1.-smoothstep(.67,1.,r))*power;
    vec3 prism=mix(vec3(.52,.80,1.),vec3(.86,.77,1.),smoothstep(-.12,.12,q.y));
    pixel=vec4(mix(vec3(.985,.998,1.),prism,smoothstep(.04,.42,r))*a,a);
  }`;
  function makeProgram(gl, vs, fs) {
    const program = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, code); gl.compileShader(shader);
      gl.attachShader(program, shader); gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error('银丝绘制程序链接失败：' + log);
    }
    const info = {program};
    for (const key of ['mvp','viewport','scale','progress','release','jewels','clasp']) {
      info[key] = gl.getUniformLocation(program, key);
    }
    return info;
  }
  function gpuPainter(gl) {
    const flow = makeProgram(gl, vertex, fragment), spark = makeProgram(gl, sparkVertex, sparkFragment);
    const film = makeProgram(gl,filmVertex,filmFragment);
    const filmVao = gl.createVertexArray(), filmBuffer = gl.createBuffer();
    gl.bindVertexArray(filmVao); gl.bindBuffer(gl.ARRAY_BUFFER,filmBuffer);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    const vao = gl.createVertexArray(), buffer = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (let j = 0; j < 6; j++) {
      gl.enableVertexAttribArray(j);
      gl.vertexAttribPointer(j, 4, gl.FLOAT, false, STRIDE*4, j*16);
      gl.vertexAttribDivisor(j, 1);
    }
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    const jewels = new Float32Array(40);
    let uploaded;
    return {
      setFilm(edges) {
        gl.bindBuffer(gl.ARRAY_BUFFER,filmBuffer); gl.bufferData(gl.ARRAY_BUFFER,edges,gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER,null);
      },
      draw(data, m, w, h, scale, t, release, gems, flash, clasp) {
        if (gl.isContextLost()) return;
        if (uploaded !== data) {
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
          gl.bindBuffer(gl.ARRAY_BUFFER, null); uploaded = data;
        }
        gl.viewport(0,0,w,h);
        gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        const use = info => {
          gl.useProgram(info.program); gl.uniformMatrix4fv(info.mvp,false,m);
          gl.uniform2f(info.viewport,w,h); gl.uniform1f(info.scale,scale);
        };
        gl.bindVertexArray(vao); use(flow);
        gl.uniform1f(flow.progress,t); gl.uniform1f(flow.release,release); gl.uniform2fv(flow.clasp,clasp);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(STEPS+1),data.length/STRIDE);
        if (t>.22 && t<.84) {
          gl.bindVertexArray(filmVao); gl.useProgram(film.program);
          gl.uniformMatrix4fv(film.mvp,false,m); gl.uniform1f(film.progress,t); gl.uniform2fv(film.clasp,clasp);
          gl.drawArrays(gl.TRIANGLE_STRIP,0,2*(SECTIONS+1));
        }
        gl.bindVertexArray(null);
        if (flash.some(v => v > 0)) {
          use(spark);
          for (let i=0; i<10; i++) { jewels.set(gems[i],4*i); jewels[4*i+3]=flash[i]; }
          gl.uniform4fv(spark.jewels,jewels);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,10);
        }
        gl.disable(gl.BLEND); gl.useProgram(null);
      },
      destroy() {
        uploaded = null;
        gl.deleteProgram(flow.program); gl.deleteProgram(spark.program);
        gl.deleteBuffer(buffer); gl.deleteVertexArray(vao);
        gl.deleteProgram(film.program); gl.deleteBuffer(filmBuffer); gl.deleteVertexArray(filmVao);
      }
    };
  }

  function canvasPainter(ctx, data, m, w, h, scale, t, release, gems, flash) {
    ctx.save(); ctx.setTransform(1,0,0,1,0,0);
    let px, py;
    function project(x,y,z) {
      const k = 1/(m[3]*x + m[7]*y + m[11]*z + m[15]);
      px = .5*w*(1+k*(m[0]*x + m[4]*y + m[8]*z + m[12]));
      py = .5*h*(1-k*(m[1]*x + m[5]*y + m[9]*z + m[13]));
    }
    // 同一随动系、旋度和终点。按近似色相与亮度合笔，保留组内真实均色。
    const stride = STRIDE * Math.max(1, data.length / (3000*STRIDE));
    const tail = smooth(0,.14,t), fade = 1-smooth(.8,1,t);
    const groups = [], xy = new Float32Array(6);
    for (let p=0; p<data.length; p+=stride) {
      const seed=data[p+3], v=data[p+11], arrival=data[p+15], star=data[p+19];
      const lag=data[p+21]*tail, lane=data[p+22], glint=smooth(.974,.993,seed);
      const alpha=smooth(.003,.12,t)*(1-smooth(arrival-.025,arrival+.017,t-lag*.21))*fade*(star?1:release);
      if (alpha < .002) continue;
      const melt=smooth(.256,.465,t-.108*v*v+.108*star+.037*(lane-.5));
      const steel=.73+.16*lane+.09*Math.sin(9*v-10*t)+.19*star;
      const r=clamp(mix(data[p+8]*.94+.24,steel+.09*glint,melt));
      const g=clamp(mix(data[p+9]*.84+.135,steel+.058,melt));
      const b=clamp(mix(data[p+10]*.77+.072,steel+.14,melt));
      const bright=alpha*(.24+.15*lane+.46*glint+.12*star);
      const width=scale*(1+.91*glint+.36*star);
      const key=(r*3.99|0)+4*(g*3.99|0)+16*(b*3.99|0)+64*(bright*6|0);
      const group=groups[key] ||= {path:new Path2D(), n:0, r:0,g:0,b:0, width:0,alpha:0};
      group.n++; group.r+=r; group.g+=g; group.b+=b;
      group.width+=width; group.alpha+=bright;
      for (let j=0; j<3; j++) {
        const at=t-lag*j*.38, age=clamp(at/arrival), drift=smooth(0,1,age);
        const f=smooth(.32,1,age), lift=smooth(0,.43,age)*(1-smooth(.54,1,age));
        const phi=5.7*at+.38*v, c=Math.cos(phi)*lift*data[p+20], s=Math.sin(phi)*lift*data[p+20];
        const spread=(.09+.13*v*v+.055*lane)*lift;
        let x=mix(data[p],data[p+4],f)+c*data[p+12]-s*data[p+16]+spread*data[p];
        let y=mix(data[p+1],data[p+5],f)+c*data[p+13]-s*data[p+17]+spread*data[p+1];
        const z=mix(data[p+2],data[p+6],f)+c*data[p+14]-s*data[p+18]+.12*lift*star;
        let angle=data[p+7]*drift;
        if (star) {
          const k=1-smooth(.56,1,age), blend=smooth(.42,.82,age), d=1+k*(.16+.07*v);
          angle=mix(angle,data[p+7]-k*(.58+.21*v+.09*lane),blend);
          x=mix(x,data[p+4]*d,blend); y=mix(y,data[p+5]*d,blend);
        }
        const cos=Math.cos(angle), sin=Math.sin(angle);
        project(x*cos-y*sin,x*sin+y*cos,z);
        xy[j*2]=px; xy[j*2+1]=py;
      }
      // 三个轨迹点反解贝塞尔控制点，避免长弧折线和大量逐段描边。
      group.path.moveTo(xy[0],xy[1]);
      group.path.quadraticCurveTo(2*xy[2]-.5*(xy[0]+xy[4]),2*xy[3]-.5*(xy[1]+xy[5]),xy[4],xy[5]);
    }
    for (const group of groups) {
      if (!group) continue;
      const k=255/group.n;
      ctx.strokeStyle=`rgb(${group.r*k|0},${group.g*k|0},${group.b*k|0})`;
      ctx.lineWidth=group.width/group.n;
      ctx.globalAlpha=.88*group.alpha/group.n;
      ctx.stroke(group.path);
    }
    ctx.globalCompositeOperation='lighter';
    for (let i=0; i<10; i++) {
      if (!flash[i]) continue;
      project(...gems[i]);
      ctx.save(); ctx.translate(px,py); ctx.rotate(.18+.55*i);
      ctx.globalAlpha=flash[i]; ctx.scale(scale*flash[i],scale*flash[i]);
      const glow=ctx.createRadialGradient(0,0,0,0,0,18);
      glow.addColorStop(0,'#fff'); glow.addColorStop(.22,'#b3dfff6b'); glow.addColorStop(1,'#bedfff00');
      ctx.fillStyle=glow; ctx.fillRect(-18,-18,36,36);
      for (let k=0; k<8; k++) {
        ctx.fillStyle=k%2?'#c9ccff99':'#ebf8ff';
        ctx.beginPath(); ctx.moveTo(-.9,0); ctx.lineTo(0,k%2?8:22); ctx.lineTo(.9,0);
        ctx.fill(); ctx.rotate(Math.PI/4);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function createController(gl, geometry = M.geometry, paletteOrAtlas) {
    const gpu = gl?.drawArraysInstanced ? gpuPainter(gl) : null;
    const mvp = new Float32Array(16), flash = new Float32Array(10);
    const gems = Array.from({length:10}, (_, i) => geometry.sampleGemCenter(i).pos);
    // 用石心间距作遮罩单位，随排镶的实际倾角与尺寸留出反光槽。
    const dx = gems[9][0]-gems[0][0], dy = gems[9][1]-gems[0][1];
    const unit = 9/(dx*dx+dy*dy || 1);
    const clasp = new Float32Array([dx*unit,dy*unit]);
    let filmJob = gpu && seedFilm(geometry);
    let field, job, revision, handle, destroyed = false;
    // 胶片尚在卷曲时利用帧间空隙建场；直接跳到凝银帧则当场补齐剩余分片。
    function prepare(idle) {
      if (destroyed) return;
      if (revision !== paletteOrAtlas?.revision) {
        revision = paletteOrAtlas?.revision;
        field = job = null;
      }
      if (field) return;
      job ||= seedField(geometry, paletteOrAtlas, gems, gpu ? 12000 : 3000);
      const start = idle && performance.now();
      do {
        if (filmJob) {
          const step = filmJob.next();
          if (step.done) { gpu.setFilm(step.value); filmJob = null; }
          continue;
        }
        const step = job.next();
        if (step.done) { field = step.value; job = null; return; }
      } while (!idle || (idle.timeRemaining() > 1 && performance.now() - start < 4));
      handle = window.requestIdleCallback(prepare,{timeout:65});
    }
    handle = window.requestIdleCallback?.(prepare,{timeout:65});
    return {
      render(target, state) {
        const t = clamp(state.flowProgress || 0);
        if (destroyed || t <= 0 || t >= 1) return;
        const w = state.width, h = state.height;
        if (!w || !h) return;
        prepare();
        compose(mvp, state.viewProj, state.modelMat);
        const scale = Math.max(.8, Math.min(w*.68,h*.407)/300);
        const release = 1 - smooth(.6,1,state.solidifyProgress ?? state.solidify ?? t);
        for (let i=0; i<10; i++) {
          const dt=t-beat(i);
          flash[i]=smooth(-.010,0,dt)*(1-smooth(0,.036,dt));
        }
        if (gpu && !target?.beginPath) gpu.draw(field,mvp,w,h,scale,t,release,gems,flash,clasp);
        else if (target?.beginPath) canvasPainter(target,field,mvp,w,h,scale,t,release,gems,flash);
      },
      destroy() {
        if (destroyed) return;
        if (handle !== undefined) window.cancelIdleCallback?.(handle);
        destroyed = true; gpu?.destroy(); field = job = filmJob = null; paletteOrAtlas = null;
      }
    };
  }
  M.opticalFlow = { createController };
})();
