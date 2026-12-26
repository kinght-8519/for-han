(() => {
  'use strict';
  const M = (window.__MOBIUS_ENGINE__ = window.__MOBIUS_ENGINE__ || {});
  const PI = Math.PI, TAU = 2 * PI, HALF = .19, SIZE = 2048;
  const clamp = x => Math.max(0, Math.min(1, x));
  const mix = (a,b,t) => a + (b-a)*t;
  function ramp(a,b,x) {
    const t = clamp((x-a)/(b-a));
    return t*t*(3-2*t);
  }

  // 从各原片/成图中心正方形按面积平均采样：每行 4×4 个 RGB 三元组。
  // 离线照片只进显示用底片，供其余模块读取的色板始终保持来源干净。
  const swatches = {
    S01A_P006_torn_whitehorse: 'w4p0nWRnuYCSo4WL26J4aTMrpG5Un2lX1Z1zk2dUsnVluXdm2J1ty4pZok8/cRsc',
    S01A_P006_raw: 'oYdpo5F1qKCZws/Ip5iSoaOQZ4iVeF9YiIV8po59pol2pXpvc3xvppmGpm5qmkVT',
    S01B_P006_4panel_manga: 'u7WosKSYoIh/wK2stLKnr5SHrJOIvrOt1dPOvLOtpIh4w7ivvriyp5yTo5SLwbax',
    S04_P013_starry_waterfall: 'XkA/Zk9YYkZNXWWWv4RpvIaEimp0dW6Oz5l9zIx/rXp3uo+cx6Chz6mssKfNxKSx',
    S04_P013_day_waterfall: 'g2VHemFZflxIr6mXv5Rvv4x4kW5gmo2L7MORy5F7rX1owJmOy7Gl2Lenv73GyrKr',
    S04_P013_raw: 'l4RuWEU/gHh5ub7AqJN+qX9ve2VipK2tvq2XrYJzj2tepY5/vbOtxbavu73Au62o',
    S08B_U01_spring_train: '266cuLG+u7TByq20mIN7enN3qpmKyKKU0KKOtIZ1u4uAt5GG3b+6rpOSuJCXs4mN',
    S08B_U01_raw: 'u52KsqaJuqiTopyhlYiEdm9mnJqGuKWZt5iUmHVwrol/oIiAxLu5oJCOpYqKkHh7',
    S06_P020_P021_kiss_origami: '3r2f1LOZ07Wb17WbqoJqlXdmiXBgqYV1rYt5rZiMs6OXvpGBupmCtZaBtpeAvJuH',
    S06_P020_raw: 'p5+Pqpt6qJ2FZ11Ma2lhZVRIfmtgNi4reWFGn3loso6EemFUurOfhWxZk5aWhZKW',
    S06_P021_raw: 'XE8+PjYxjY2JqKKUZVZCimthlXdtdGVZkIVxjZOYoIR4opqRY1tOc4CIqZuUvbSp',
    S08C_U02_shrimp_feast: 'OSIaYTsld0s2m2tRLBsWZD4ou1cr35FPtYdzmFA1vV4t1IA0tHtklFE4ij4nznI/',
    S08C_U02_raw: 'PDQyYldEhXx2rqieFhIRTkEsqXdlyY1yppSIhFpJmFo6r2gzuqCYkWtgbzcvzY5l',
    S08A_P050_huxi_cape: 'uY9ib0cshlo1k2ZQnGI5eEs3qnJJzJBugT0ss3xilXRl3bqsiks41LOxoY2Qs5uT',
    S08A_P050_raw: 'MzgpeXNkTEdCWUQ4JCYcelRBU0I3tI13VTkzcWZnhH5/wKSVflhX5OLuh4WJ39zf',
    S09_P008_P055_uniform_thread: 'rHJKxY1pv4hh47KBZX+L16d2vI1ws5N9sFhky66Jr31pl15MqWtLrnxipXpinXVY',
    S09_uniform_raw: 'EGSlAWevBGWqfI5+H3CaGmWZdGJCmYY1CmegSD9WelxrUXp7JluCnRAg7nl/UF1q',
    S02_P069_cinema_boom: 'tq+oz8jD5eHepp+Zo5yV1tDL5uLewrq0TDEnjF1IVEU9QDk0OCwmooJwelVEMikk',
    S02_P069_raw: 'Uh4QOy8rKiIdEAsIOx8Sk4J2o4J3KCEdLi4is6WTmX5wST41JyIURD80MzAsDA4N',
    S03_P117_caiyun_sea: '36N9sG1Tn2xSlGxTz5Fipm9Sp2ZIvH5h0aCA1pNyxJaBvY15zKWJwJ+SoYl+up6R',
    S03_P117_raw: 'WDoxcUo/cV5NgHxvqpqDfWNWeFpNn4Z3ysa9sI57ppeNpY+Dx8K7zbuwp6GYpKCZ',
    S05_P138_P139_escher_pillars: 'jHdpSU5ZjXhsppaHrYhon5SMSDMsp5aJrYhaq5iKoY9/saGUm4JqtaCQvqmUwa6e',
    S05_P138_raw: '6NvQYFtWhnhtyLmr6t7Tg3lvqJeLt6ma6t7UkYh/wrWow7mv6N7V3NDG1sm80ca8',
    S05_P139_raw: 'xrmvUEhDnIuAsaWbwLGlo5eNc2FZq6Sgh3puybyxu66jv7SrnI+FraCUysC2w7mw',
    S07_huaxuan_910days: 'iVUqOCwlKyYlISEji2c4Y0IoPysgZUI6cFM0fUgojlJCn2JUWjsoezIaTy8oZldb',
    S07_huaxuan_raw: 'LiwhMywhOC0oOTEoRT4zclZNkG9rgmtiWUA2jGBWgGtnjH58VCYeNCkmb3J0aXJz',
    S10_U03_rooftop_floating_city: '8Lp3zqeGsI1xsYdjxppXp4BPlHJDpYE7uIlR1aF7wo9nsIFMwI9fg1w+ZUcyvYlX',
    S10_U03_raw: 'q6Oap6WaioiCnJKEfIhbeXxTd3hJf4NFenpbwKqNmo10mpB5nZCBgHFkYVRKnJGB'
  };
  const names = Object.keys(swatches);
  // 正片与原片穿插；第十二格从墙心起飞，最终落在环的下弧。
  const order = [15,5,11,2,20,7,17,9,24,3,13,1,19,6,21,26,0,25,8,27,22,12,4,16,23,10,18,14];
  const local = location.protocol === 'file:';
  const source = img => img?.currentSrc || img?.src || '';
  const key = img => source(img).split(/[?#]/)[0].split('/').pop().replace(/\.[^.]+$/, '');
  function safe(img) {
    if (local || !source(img)) return false;
    try {
      const url = new URL(source(img),document.baseURI);
      return /^https?:$/.test(url.protocol) && url.origin === location.origin;
    } catch { return false; }
  }
  function canvas(n) {
    const c = document.createElement('canvas'); c.width = c.height = n; return c;
  }
  function colors(i) {
    const rgb = atob(swatches[names[order[i%28]]]);
    return Array.from(rgb,c => c.charCodeAt(0));
  }
  function paintColors(c,bytes,x,y,n) {
    const tile = canvas(4), g = tile.getContext('2d'), a = g.createImageData(4,4);
    for (let j=0;j<16;j++) {
      a.data.set(bytes.slice(3*j,3*j+3),4*j); a.data[4*j+3] = 255;
    }
    g.putImageData(a,0,0); c.drawImage(tile,x,y,n,n);
  }
  function crop(c,img,x,y,w,h,aspect) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    const sw = Math.min(iw,ih*aspect), sh = Math.min(ih,iw/aspect);
    c.drawImage(img,(iw-sw)/2,(ih-sh)*.48,sw,sh,x,y,w,h);
  }
  function gradient(g,stops) {
    stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s)); return g;
  }
  // 齿孔、乳剂层、潜影边码只曝光一次；大底片给开场单格保留 768 像素。
  function print(c,rect,img,i,aspect) {
    const [x,y,n] = rect;
    c.save(); c.translate(x,y); c.scale(n/256,n/256);
    c.beginPath(); c.rect(0,0,256,256); c.clip();
    c.fillStyle = gradient(c.createLinearGradient(0,0,210,256),['#46312a','#171315','#0c0c0f','#2c211e','#151316']);
    c.fillRect(0,0,256,256);
    c.fillStyle = '#08070a'; c.fillRect(2,24,252,208);
    if (img) crop(c,img,5,27,246,202,aspect*246/202);
    else {
      c.save(); c.beginPath(); c.rect(5,27,246,202); c.clip();
      paintColors(c,colors(i),5,5,246); c.restore();
    }
    c.fillStyle = gradient(c.createRadialGradient(121,121,21,128,128,165),['#ffc88006','#ffc8800c','#150a0b67']);
    c.fillRect(5,27,246,202);
    c.strokeStyle = '#ffdaa752'; c.lineWidth = .8; c.strokeRect(4.7,26.7,246.6,202.6);
    c.fillStyle = '#e8b576b0'; c.font = 'bold 6px monospace';
    const number = String(i===11 ? 1 : i<11 ? i+2 : i+1).padStart(2,'0');
    c.fillText(number+'  ▸',8,7); c.fillText('35',238,7); c.fillText(number+'A',232,254);
    if (i===11) c.fillText('2024   04   25',36,7);
    for (let k=0;k<39;k++) c.fillRect(8+1.7*k,250,k%3 ? .55 : 1.2,3.2);
    c.lineWidth = 1.2;
    for (const yy of [14,242]) {
      c.fillStyle = gradient(c.createLinearGradient(0,yy-6,0,yy+6),['#8a725b','#f2dbaf','#bca07e']);
      c.strokeStyle = '#ffda9d6b'; c.beginPath();
      for (let k=0;k<8;k++) {
        const xx = 8+k*32;
        if (c.roundRect) c.roundRect(xx,yy-5,16,10,2.3); else c.rect(xx,yy-5,16,10);
      }
      c.fill(); c.stroke();
    }
    c.fillStyle = '#efd5a9a8'; c.fillRect(0,0,256,1.4); c.fillRect(0,254.6,256,1.4);
    c.restore();
  }

  // 与吊坠共用截面基底。u=1 要落在 u=0 的对边，不能先取模丢掉奇偶性。
  function sampleRibbonSurface(u,v) {
    const turn = Math.floor(u), t = u-turn, a = TAU*t;
    const p = a*.5+1.01+.21*Math.sin(a-1.12), r = .89+.046*Math.sin(p)**4;
    const frame = M.geometry?.bandFrame?.(t), x = Math.cos(a), y = Math.sin(a);
    const center = frame?.center || [r*x,r*y,0];
    const w = frame?.widthDir || [x*Math.cos(p),y*Math.cos(p),Math.sin(p)];
    const s = (turn%2 ? -HALF : HALF)*v;
    return [center[0]+s*w[0],center[1]+s*w[1],center[2]+s*w[2]];
  }
  function camera(s) {
    const m = s.modelMat, a = s.viewProj, w = s.width, h = s.height;
    const scale = Math.min(w*.34,h*.2035);
    if (!a) return (x,y,z)=>[w*.5+x*scale,h*.436-y*scale,-z,1];
    const p = new Float64Array(16);
    if (m) {
      for (let i=0;i<16;i+=4) for (let j=0;j<4;j++)
        p[i+j] = a[j]*m[i]+a[4+j]*m[i+1]+a[8+j]*m[i+2]+a[12+j]*m[i+3];
    } else p.set(a);
    return (x,y,z)=>{
      const d = Math.max(.001,p[3]*x+p[7]*y+p[11]*z+p[15]);
      return [(1+(p[0]*x+p[4]*y+p[8]*z+p[12])/d)*w*.5,
        (1-(p[1]*x+p[5]*y+p[9]*z+p[13])/d)*h*.5,(p[2]*x+p[6]*y+p[10]*z+p[14])/d,d];
    };
  }
  // 保持弧长：从近直线增加圆心角，同步缩小曲率半径；尾段撤去镜头前的抬升量。
  function sections(s,r,twist) {
    const project = camera(s), bend = mix(.075,1,ramp(.26,.77,r));
    const roll = ramp(.22,.85,twist), lift = 1-ramp(.68,1,r);
    // 窄屏给弯向观众的前缘留出透视余量。以弧的包围盒中心为轴收拢。
    const zoom = .27+.23*ramp(.56,.76,s.width/s.height);
    const scale = 1+zoom*lift-.21*Math.sin(PI*ramp(.27,.77,r))**2;
    const turn = (s.width>s.height ? 1.27 : .44)*(1-bend);
    const offset = .902*Math.cos(PI*bend*.5)**2/bend;
    const dx = Math.cos(turn)*offset, dy = Math.sin(turn)*offset;
    const tilt = (.08+.24*bend)*lift, ct = Math.cos(tilt), st = Math.sin(tilt);
    return u=>{
      if (r>=1 && roll===1) return [project(...sampleRibbonSurface(u,1)),project(...sampleRibbonSurface(u,-1))];
      const a = TAU*u, theta = PI+(a-PI)*bend+turn;
      const phi = a*.5+1.01+.21*Math.sin(a-1.12), angle = mix(PI,phi,roll);
      const radius = mix(.902,.89+.046*Math.sin(phi)**4,bend)/bend;
      const ripple = (1-bend)*Math.sin(2*a-5*r), width = HALF*(1+.10*lift);
      function edge(v) {
        const d = radius+v*width*Math.cos(angle)+.125*ripple;
        const x = d*Math.cos(theta)+dx, y = d*Math.sin(theta)+dy;
        const z = v*width*Math.sin(angle)+.28*ripple+.28*lift*(1-bend)*Math.cos(a);
        return project(scale*x,scale*(y*ct-z*st),scale*(y*st+z*ct));
      }
      return [edge(1),edge(-1)];
    };
  }
  function layout(w,h) {
    const ratio = w/h, cols = ratio<.81 ? 5 : ratio<1.43 ? 7 : 9;
    const rows = ratio<.63 ? 9 : ratio<1.19 ? 7 : 5;
    const tw = Math.max(w/cols,.87*h/rows)*1.018, th = Math.max(h/rows,tw/1.28)*1.018;
    const cells = [], max = Math.hypot(cols-1,rows-1)/2;
    for (let y=-(rows>>1);y<=rows>>1;y++) for (let x=-(cols>>1);x<=cols>>1;x++) {
      cells.push({x,y,d:Math.hypot(x,y)/max,rank:w>h ? x+.29*y : y+.43*x});
    }
    cells.sort((a,b)=>a.rank-b.rank);
    for (let i=0;i<16;i++) cells[Math.floor((i+.5)*cells.length/16)].id = i;
    const mid = cells[cells.length>>1], lower = cells.find(cell=>cell.id===11);
    lower.id = mid.id; mid.id = 11;
    let extra = 16;
    cells.forEach((cell,i)=>{
      cell.id ??= extra++; cell.to = cell.id<16 ? cell.id : Math.floor(i*16/cells.length);
    });
    return {cells,tw,th};
  }
  function rect(i) {
    if (i===11) return [0,0,768];
    let slot = i>11 ? i-1 : i;
    slot += slot<15 ? 3*(1+Math.floor(slot/5)) : 9;
    return [256*(slot%8),256*Math.floor(slot/8),256];
  }
  function lerpPoint(x,y,q,f) {
    return [mix(x,q[0],f),mix(y,q[1],f),q[2],mix(1,q[3],f)];
  }
  // 图集右下角留一枚柔光印章，用在开场背光和胶片边缘的琥珀色晕光。
  const halo = [1792,1792,256];
  function backlight(quads,cx,cy,w,h,alpha) {
    if (alpha>.001) quads.push({tile:halo,flat:[cx-w/2,cy-h/2,w,h],alpha,light:0,z:10});
  }
  function compose(s,grid) {
    const {width:w,height:h,time=0} = s, wall = clamp(s.wallProgress??1), r = clamp(s.ribbonProgress??0);
    const section = r>0 && sections(s,r,s.twistProgress??r), quads = [];
    const {tw,th} = grid, opacity = clamp(s.opacity??1);
    const size = Math.min(w*.74,h*1.22), settle = ramp(.065,.55,wall);
    for (const {x,y,d,id,to} of grid.cells) {
      const hero = id===11, lead = id<16;
      const born = hero ? 1 : ramp(.16+.42*d,.405+.415*d,wall);
      const join = ramp(.015+.065*(1-d),.31+.08*(1-d),r);
      const alpha = opacity*born*(lead ? 1 : 1-ramp(.10,.33,r));
      if (alpha<.002) continue;
      const drift = Math.sin(time*1.3+x*.61+y*.46);
      const k = hero ? (size/tw)**(1-settle) : mix(.44,1,born);
      // 相邻格呼吸时共用少量黑边，最小重叠量覆盖彼此的中心漂移。
      const extent = k*(1+.018*settle+.007*drift);
      const ww = tw*extent, hh = hero ? th*extent*mix(Math.min(1,.74*h*tw/(size*th)),1,settle) : th*extent;
      const cx = w*.5+tw*x*mix(.74,1,born)+tw*.004*drift;
      const cy = h*.5+th*y*mix(.74,1,born)+th*.005*drift;
      const light = .28*Math.sin(PI*born)+.024*(1+drift);
      const tile = rect(id);
      if (hero) backlight(quads,cx,cy,ww*2.35,hh*2.45,.46*opacity*(1-settle));
      if (!join) {
        // 横幅特写单独收窄片窗，保留上下两行齿孔；人物始终等比，落墙时回到完整底片。
        const crop = hero ? hh*tw/(ww*th) : 1;
        if (crop<.9999) {
          const edge=27/256, trim=(.5-edge)*(1-crop);
          for (const [top,bottom,v0,v1] of [[0,edge,0,edge],[edge,1-edge,edge+trim,1-edge-trim],[1-edge,1,1-edge,1]]) {
            quads.push({tile,alpha,light,flat:[cx-ww/2,cy+(top-.5)*hh,ww,(bottom-top)*hh],v0,v1,z:-2});
          }
        } else quads.push({tile,alpha,light,flat:[cx-ww/2,cy-hh/2,ww,hh],z:hero ? -2 : d});
        continue;
      }
      const steps = lead ? 10 : 1;
      let a,b;
      for (let j=0;j<=steps;j++) {
        const t = j/steps, u = (to+t)/16, [top,bottom] = section(u);
        const px = cx+(t-.5)*ww, py = cy-hh/2;
        const c = lerpPoint(px,py,top,join), e = lerpPoint(px,py+hh,bottom,join);
        if (j) {
          const z = (a[2]+b[2]+c[2]+e[2])*.25+(lead ? 0 : 2);
          const sweep = Math.pow(Math.max(0,Math.cos(TAU*(u-time*.14)+.6)),22);
          if (lead && j===steps/2) {
            const span = 3*Math.max(.055*Math.min(w,h),Math.hypot(c[0]-e[0],c[1]-e[1]));
            backlight(quads,(c[0]+e[0])/2,(c[1]+e[1])/2,span,span,(.15+.16*sweep)*alpha*join);
          }
          quads.push({tile,alpha,light:mix(light,.028+.32*sweep,join),a,b,c,e,z,l:(j-1)/steps,r:t});
        }
        a=c; b=e;
      }
    }
    return quads.sort((a,b)=>b.z-a.z);
  }

  // 两个后端共用同一组透视采样点。局部仿射的对角线留半像素出血，避免黑缝。
  function patch(g,sheet,x,y,w,h,a,b,c,flip) {
    const ux=b[0]-a[0], uy=b[1]-a[1], vx=c[0]-a[0], vy=c[1]-a[1];
    const area = Math.abs(ux*vy-uy*vx);
    if (area<.04) return;
    const pad = Math.min(.18,.68*Math.hypot(vx,vy)/area);
    g.save(); g.transform(ux,uy,vx,vy,a[0],a[1]);
    g.beginPath(); g.moveTo(-pad,0); g.lineTo(1+pad,0); g.lineTo(-pad,1+pad); g.closePath(); g.clip();
    if (flip) g.transform(-1,0,0,-1,1,1);
    g.drawImage(sheet,x,y,w,h,-pad,0,1+2*pad,1); g.restore();
  }
  function draw2d(g,sheet,quads) {
    g.save(); g.setTransform(1,0,0,1,0,0); g.imageSmoothingEnabled=true;
    for (const q of quads) {
      const [x,y,n] = q.tile;
      g.globalAlpha = q.alpha;
      if (q.flat) {
        const {v0=0,v1=1}=q;
        g.drawImage(sheet,x,y+n*v0,n,n*(v1-v0),...q.flat);
        g.globalAlpha = q.alpha*q.light; g.fillStyle = '#ffdaa0'; g.fillRect(...q.flat);
        continue;
      }
      const {a,b,c,e,l,r} = q, sx=x+n*l, sw=n*(r-l);
      patch(g,sheet,sx,y,sw,n,a,c,b,false); patch(g,sheet,sx,y,sw,n,e,b,c,true);
      g.globalAlpha = q.alpha*q.light;
      g.beginPath(); g.moveTo(a[0],a[1]); g.lineTo(c[0],c[1]); g.lineTo(e[0],e[1]); g.lineTo(b[0],b[1]); g.closePath();
      g.fillStyle = '#ffdfb8'; g.fill();
      g.globalAlpha = q.alpha*(.43+q.light); g.lineWidth = 1+q.light*3; g.strokeStyle = '#ffe3b2';
      g.beginPath(); g.moveTo(a[0],a[1]); g.lineTo(c[0],c[1]); g.moveTo(b[0],b[1]); g.lineTo(e[0],e[1]); g.stroke();
    }
    g.restore();
  }

  // 顶点保留齐次 w，背面仍然沿同一条乳剂层读取；远近排序兼顾半透明过渡。
  const vertex = `#version 300 es
    layout(location=0) in vec3 point;
    layout(location=1) in vec2 tex;
    layout(location=2) in vec3 film;
    out vec2 uv; out vec3 info;
    void main(){ gl_Position=vec4(point.xy*point.z,0.,point.z); uv=tex; info=film; }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform sampler2D photos;
    in vec2 uv; in vec3 info; out vec4 color;
    void main(){
      vec4 sampleColor=texture(photos,uv);
      vec3 rgb=sampleColor.rgb;
      float rim=1.-smoothstep(0.,max(.006,fwidth(info.z)*1.5),min(info.z,1.-info.z));
      rgb=mix(rgb,vec3(1.,.86,.66),info.y);
      rgb+=rim*vec3(.62,.49,.32);
      float opacity=sampleColor.a*info.x;
      color=vec4(rgb*opacity,opacity);
    }`;
  function renderer(gl) {
    const program=gl.createProgram(), vao=gl.createVertexArray(), buffer=gl.createBuffer(), tex=gl.createTexture();
    const data = new Float32Array(224*6*8);
    function destroy() {
      gl.deleteBuffer(buffer); gl.deleteVertexArray(vao); gl.deleteTexture(tex); gl.deleteProgram(program);
    }
    for (const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type); gl.shaderSource(shader,src); gl.compileShader(shader);
      gl.attachShader(program,shader); gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) { destroy(); return null; }
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
    for (const [loc,n,offset] of [[0,3,0],[1,2,12],[2,3,20]]) {
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,n,gl.FLOAT,false,32,offset);
    }
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER,null);
    let uploaded = -1;
    function draw(sheet,version,quads,w,h) {
      let count=0;
      function put(p,t,v,q) {
        const [x,y,n] = q.tile;
        data[count++]=2*p[0]/w-1; data[count++]=1-2*p[1]/h; data[count++]=p[3];
        data[count++]=(x+1+t*(n-2))/SIZE; data[count++]=(y+1+v*(n-2))/SIZE;
        data[count++]=q.alpha; data[count++]=q.light; data[count++]=v;
      }
      for (const q of quads) {
        let {a,b,c,e,l=0,r=1} = q;
        if (q.flat) {
          const [x,y,u,v] = q.flat;
          a=[x,y,0,1]; b=[x,y+v,0,1]; c=[x+u,y,0,1]; e=[x+u,y+v,0,1];
        }
        const {v0=0,v1=1}=q;
        put(a,l,v0,q); put(b,l,v1,q); put(c,r,v0,q); put(c,r,v0,q); put(b,l,v1,q); put(e,r,v1,q);
      }
      const target=gl.TEXTURE_2D;
      gl.viewport(0,0,w,h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(target,tex);
      if (uploaded!==version) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(target,gl.TEXTURE_MAX_LEVEL,5);
        gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet); gl.generateMipmap(target);
        uploaded=version;
      }
      gl.useProgram(program); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,count);
      gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES,0,count/8);
      gl.disable(gl.BLEND); gl.bindTexture(target,null); gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER,null); gl.useProgram(null);
    }
    return {draw,destroy};
  }

  function createController(gl,ctx) {
    // 图集只在换片时改写，优先在内存里冲印，避开 GPU 首次绘制齿孔和字形时的管线停顿。
    const sheet=canvas(SIZE), g=sheet.getContext('2d',{willReadFrequently:true}), palette=canvas(512);
    const glow=g.createRadialGradient(1920,1920,0,1920,1920,128);
    g.fillStyle=gradient(glow,['#ffcc81','#ffba6590','#ffa95540','#ff95490f','#ff944400']);
    g.fillRect(...halo,256);
    const allowGL = !local && gl && ctx?.canUseWebGLTextures!==false;
    let gpu=null, grid, width, height, version=0, dirty=true, dead=false, paletteDirty=true;
    let photos=[], slots=[], printed=[], pending=[], batch=0, solo=false;
    // 与载入原片并行预热混合管线，避免第一张真正上屏后再等待驱动编译。
    if (allowGL) {
      gpu=renderer(gl);
      gpu?.draw(canvas(1),0,[{tile:halo,flat:[0,0,1,1],alpha:0,light:0}],1,1);
    }
    function setPhotos(list) {
      if (dead) return;
      const images=[], seen=new Set();
      for (const item of list||[]) {
        const img=item?.img || item, id=source(img)||img;
        if (!img || seen.has(id) || img.complete===false || !(img.naturalWidth??img.width) || !(img.naturalHeight??img.height)) continue;
        if (allowGL && !safe(img)) continue;
        images.push(img); seen.add(id);
      }
      if (images.length===photos.length && images.every((img,i)=>img===photos[i])) return;
      photos=images;
      const known=new Map(), other=[];
      for (const img of images) {
        const k=key(img);
        if (names.includes(k)) known.set(k,img); else other.push(img);
      }
      const previous=slots;
      slots=order.map(i=>known.get(names[i]));
      for (let i=0;i<28;i++) if (!slots[i]) slots[i]=other.shift() || images[i%images.length];
      slots.push(...other);
      slots[11]=known.get(names[1]) || images[0];
      dirty=true;
      if (slots.slice(0,16).some((img,i)=>img!==previous[i])) {
        paletteDirty=true;
        if (images.length>1 && palette.revision) buildAtlasCanvas();
      }
    }
    function buildAtlasCanvas() {
      if (dead || !paletteDirty) return palette;
      paletteDirty=false;
      palette.revision=(palette.revision||0)+1;
      const c=palette.getContext('2d',{willReadFrequently:true}); palette.safeToRead=true; palette.palette=[];
      for (let i=0;i<16;i++) {
        const x=(i%4)*128, y=(i>>2)*128, bytes=colors(i), rgb=[0,0,0];
        bytes.forEach((n,j)=>rgb[j%3]+=n/16);
        palette.palette.push(rgb.map(Math.round));
        if (safe(slots[i])) crop(c,slots[i],x,y,128,128,1);
        else paintColors(c,bytes,x,y,128);
      }
      return palette;
    }
    function render(target,state) {
      if (dead || !state || state.opacity<=0) return;
      const {width:w,height:h}=state;
      if (!(w>0 && h>0)) return;
      const useGL=allowGL && target===gl && state.canUseWebGLTextures!==false;
      if (useGL && gl.isContextLost()) return;
      const draw=useGL ? null : target?.drawImage ? target : ctx?.drawImage ? ctx : null;
      if (!useGL && !draw) return;
      if (w!==width || h!==height) {
        width=w; height=h; grid=layout(w,h); printed=[]; dirty=true;
      }
      // 首张只洗印墙心。接下来的三帧由近及远预热，整批完工后才更新一次纹理和各级缩略图。
      // 定帧、拖动和慢加载赶上涟漪时同步冲完余片，杜绝采到未曝光的空格。
      const warm=state.prewarm && state.wallProgress<.24;
      const single=warm && photos.length<=1;
      if (dirty || single!==solo) {
        solo=single; dirty=false;
        pending=grid.cells.filter(({id})=>(!solo||id===11) &&
          (!(id in printed)||printed[id]!==slots[id%slots.length])).sort((a,b)=>a.d-b.d);
        batch=Math.ceil(pending.length/3);
        g.imageSmoothingQuality='high';
      }
      if (pending.length) {
        for (const {id} of pending.splice(0,warm ? batch : pending.length)) {
          const img=slots[id%slots.length];
          print(g,rect(id),img,id,grid.tw/grid.th); printed[id]=img;
        }
        if (!pending.length) version++;
      }
      const quads=compose(state,grid);
      if (useGL) {
        gpu ||= renderer(gl);
        gpu?.draw(sheet,version,quads,w,h);
      } else draw2d(draw,sheet,quads);
    }
    function destroy() {
      if (dead) return;
      dead=true; gpu?.destroy(); gpu=null; sheet.width=sheet.height=1;
      photos=[]; slots=[]; printed=[]; pending=[]; grid=null;
    }
    return {setPhotos,buildAtlasCanvas,render,destroy};
  }
  M.wallRibbon = {createController,sampleRibbonSurface};
})();
