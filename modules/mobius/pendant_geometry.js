(() => {
  'use strict';
  const M = (window.__MOBIUS_ENGINE__ = window.__MOBIUS_ENGINE__ || {});
  const { PI, sin, cos, sqrt, hypot } = Math, TAU = 2 * PI;
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const scale = (a, t) => [a[0]*t, a[1]*t, a[2]*t];
  const offset = (p, d, t) => [p[0]+d[0]*t, p[1]+d[1]*t, p[2]+d[2]*t];
  const sub = (a, b) => offset(a, b, -1);
  const unit = a => scale(a, 1 / (hypot(...a) || 1));
  const pair = (a, x, b, y) => offset(scale(a, x), b, y);
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  // 列向量，右手系；屏幕像素以左上为原点，深度仍在裁剪归一化空间。
  function mat4Perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), k = far === Infinity ? 0 : near / (near - far);
    return new Float32Array([f/aspect,0,0,0, 0,f,0,0, 0,0,2*k-1,-1, 0,0,2*near*(k-1),0]);
  }
  function mat4LookAt(eye, target = [0, 0, 0], up = Y) {
    const d = sub(eye, target), z = dot(d,d) ? unit(d) : Z;
    let right = cross(up, z);
    if (dot(right,right) < 1e-12) right = cross(Math.abs(z[0]) < .9 ? X : Y, z);
    const x = unit(right), y = cross(z, x);
    return new Float32Array([x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0,
      -dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
  }
  function mat4Mul(a, b) {
    const m = new Float32Array(16);
    for (let j=0; j<16; j+=4) for (let i=0; i<4; i++) {
      m[i+j] = a[i]*b[j] + a[i+4]*b[j+1] + a[i+8]*b[j+2] + a[i+12]*b[j+3];
    }
    return m;
  }
  function mat4RotateX(r) {
    const c = cos(r), s = sin(r);
    return new Float32Array([1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1]);
  }
  function mat4RotateY(r) {
    const c = cos(r), s = sin(r);
    return new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]);
  }
  function mat4RotateZ(r) {
    const c = cos(r), s = sin(r);
    return new Float32Array([c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1]);
  }
  function projectPoint(p, m, width, height) {
    const row = i => m[i]*p[0] + m[i+4]*p[1] + m[i+8]*p[2] + m[i+12];
    const w = row(3), inv = w ? 1/w : 0;
    const x = row(0)*inv, y = row(1)*inv, z = row(2)*inv;
    return {x:(1+x)*width/2, y:(1-y)*height/2, z,
      visible:w>0 && Math.abs(x)<=1 && Math.abs(y)<=1 && Math.abs(z)<=1};
  }

  function mesh() { return {positions:[], normals:[], uvs:[], indices:[]}; }
  function pack(m) {
    if (m.positions.length/3 > 65535) throw new RangeError('吊坠子网格索引超界');
    for (const key of Object.keys(m)) {
      m[key] = key === 'indices' ? new Uint16Array(m[key]) : new Float32Array(m[key]);
    }
    return m;
  }
  function vertex(m, p, n, u, v) {
    m.positions.push(...p); m.normals.push(...n); m.uvs.push(u,v);
  }
  function bridge(m, a, b, count, closed = true) {
    for (let i=0; i<count; i++) {
      const j = closed ? (i+1)%count : i+1;
      m.indices.push(a+i,a+j,b+i, a+j,b+j,b+i);
    }
  }

  // 环心和横截面标架。局部加速让窄边转入斜扣下方，一周角增量恰为 π。
  function bandFrame(u) {
    const t = TAU*u, a = t-1.12, phi = .5*t+1.01+.21*sin(a);
    const c = cos(t), s = sin(t), cp = cos(phi), sp = sin(phi);
    // 外轮廓基本不动，向内收环心。窄边迎向镜头时加高棱脊，补足翻面处的银量。
    const dPhi = .5+.21*cos(a), turn = sp**4, dTurn = 4*sp**3*cp*dPhi;
    const r = .852+.036*turn;
    return {
      center:[r*c,r*s,0], widthDir:[c*cp,s*cp,sp],
      c,s,cp,sp,r,dPhi, dr:.036*dTurn,
      half:.168+.018*s*s, dHalf:.036*s*c,
      rise:1.5+.9*turn, dRise:.9*dTurn,
      // 银面分界随脊线游走，三段宽窄交替；背面由同一截面中心反演得到。
      crest:-.103*cos(3*t+.48), dCrest:.309*sin(3*t+.48)
    };
  }

  // 从侧棱到顶脊的三段三次曲线：圆边、微弧切面、窄倒角。连接处共切。
  const profile = [
    [0,0, 0,.019, .032,.030, .105,.035],
    [.105,.035, .251,.045, .795,.0551, .94,.058],
    [.94,.058, .98,.0588, .986,.060, 1,.060]
  ];
  function section(v) {
    const sign = v < 0 ? -1 : 1, q = 1-Math.abs(v);
    const k = q < .375 ? 0 : q < .75 ? 1 : 2;
    const t = k===2 ? (q-.75)*4 : q/.375-k, s = 1-t, b = profile[k];
    const val = i => s*s*s*b[i]+3*s*t*(s*b[i+2]+t*b[i+4])+t*t*t*b[i+6];
    const der = i => s*s*(b[i+2]-b[i])+2*s*t*(b[i+4]-b[i+2])+t*t*(b[i+6]-b[i+4]);
    const x = val(0), f = clamp(Math.min(x/.006, (1-x)/.016), 0, 1);
    return {sign,x,h:val(1),dx:der(0),dh:der(1),finish:sign>0 ? f*f*(3-2*f) : 0};
  }
  function surface(frame, cut, side) {
    const {c,s,cp,sp,r,dPhi,dr,half,dHalf,rise,dRise,crest,dCrest} = frame;
    const {sign,x,h,dx,dh,finish} = cut;
    const w = side*(sign*half*(1-x)+crest*x), b = side*h*rise;
    const radial = w*cp-b*sp, z = w*sp+b*cp, radius = r+radial;
    // 宽、厚与偏脊均随环角变动，求导时保留三项，防止倒角处的反光断开。
    const dw = side*(sign*dHalf*(1-x)+x*dCrest), db = side*h*dRise;
    const drad = dr+dw*cp-db*sp-z*dPhi;
    const tangent = unit([c*drad-s*radius, s*drad+c*radius, dw*sp+db*cp+radial*dPhi]);
    const vx = side*(half-sign*crest)*dx, vy = -side*sign*dh*rise, vr = vx*cp-vy*sp;
    const normal = unit(cross([c*vr,s*vr,vx*sp+vy*cp], tangent));
    return {pos:[c*radius,s*radius,z], normal, tangent, finish};
  }
  // 延拓至 u∈[1,2] 可采另一半表面；不能将 u 对 1 取模，否则厚带会跳面。
  function sampleBandSurface(u, v) {
    return surface(bandFrame(u), section(clamp(v,-1,1)), 1);
  }
  function buildBand() {
    const m = {...mesh(), tangents:[], finishMask:[]};
    const rows = 320, half = 32, stride = 2*half+1;
    const cuts = Array.from({length:half+1}, (_,j) => section(2*j/half-1));
    for (let i=0; i<=rows; i++) {
      const start = i*stride, frame = bandFrame(i/rows);
      for (let j=0; j<stride; j++) {
        // 末行错半圈复制首行，法线、切线和双饰面值也逐位一致。
        const src = i===rows ? (j+half)%(2*half) : j===2*half ? start : -1;
        if (src>=0) {
          for (const a of [m.positions,m.normals,m.tangents]) a.push(a[3*src],a[3*src+1],a[3*src+2]);
          m.finishMask.push(m.finishMask[src]); m.uvs.push(i/rows,j/(2*half));
        } else {
          const p = surface(frame, cuts[j%half], j<half ? 1 : -1);
          vertex(m, p.pos, p.normal, i/rows, j/(2*half));
          m.tangents.push(...p.tangent); m.finishMask.push(p.finish);
        }
      }
      if (i) bridge(m,start-stride,start,stride-1,false);
    }
    return pack(m);
  }

  // 圆角矩形的二维截线，点同时携带解析外法线。退化到胶囊或圆时去掉重合点。
  function rounded(w, h, r, n) {
    const path = [];
    for (let i=0; i<4; i++) {
      const x = (i===0 || i===3 ? 1 : -1)*(w-r), y = (i<2 ? 1 : -1)*(h-r);
      for (let j=0; j<=n; j++) {
        if (j===n && (i%2 ? h===r : w===r)) continue;
        const a = (i+j/n)*PI/2, c = cos(a), s = sin(a);
        path.push([x+r*c,y+r*s,c,s]);
      }
    }
    return path;
  }
  // 在两个正交轴张成的平面内沿闭曲线扫掠银丝或方管，绕序统一朝外。
  function sweep(m, center, u, v, path, cut) {
    const axis = cross(u,v), start = m.positions.length/3, size = cut.length;
    path.forEach(([x,y,nx,ny],i) => {
      const p = offset(offset(center,u,x),v,y), e = pair(u,nx,v,ny);
      cut.forEach(([a,b,na,nb],j) => {
        vertex(m, offset(offset(p,axis,a),e,b), pair(axis,na,e,nb), i/path.length,j/size);
      });
      bridge(m,start+i*size,start+((i+1)%path.length)*size,size);
    });
  }
  function eye(m, center, radius, wire) {
    sweep(m,center,X,Y,rounded(radius,radius,radius,16),rounded(wire,wire,wire,4));
  }
  // 椭球用于圆头爪钉和焊颈，极点单独扇合，避免退化三角形。
  function bead(m, center, u, v, rx, ry, rz, n=12) {
    const h = n/2, first = m.positions.length/3;
    vertex(m,offset(center,Z,-rz),[0,0,-1],.5,0);
    for (let j=1; j<h; j++) {
      const a = PI*(j/h-.5), z = sin(a), d = cos(a);
      for (let i=0; i<n; i++) {
        const x = d*cos(TAU*i/n), y = d*sin(TAU*i/n);
        const p = offset(offset(offset(center,u,x*rx),v,y*ry),Z,z*rz);
        vertex(m,p,unit(offset(pair(u,x/rx,v,y/ry),Z,z/rz)),i/n,j/h);
      }
      if (j>1) bridge(m,first+1+(j-2)*n,first+1+(j-1)*n,n);
    }
    const last = m.positions.length/3;
    vertex(m,offset(center,Z,rz),Z,.5,1);
    for (let i=0; i<n; i++) {
      const j = (i+1)%n;
      m.indices.push(first,first+1+j,first+1+i, last,last-n+i,last-n+j);
    }
  }

  // 斜扣局部坐标：横向、沿扣向上、离开银面的高度。石序由下而上。
  const angle = 26*PI/180, along = [sin(angle),cos(angle),0], across = [cos(angle),-sin(angle),0];
  const mount = (x,y,z) => offset(pair(across,x,along,y),Z,z);
  const middle = .958, pitch = .070, gemR = .034;
  const arch = 5*pitch-.004, depth = .227, rim = .030, seatZ = depth+rim+.019;
  const leftAngle = -41.5*PI/180, leftDir = [sin(leftAngle),cos(leftAngle),0];
  const leftEye = scale(leftDir,1.16), rightEye = scale(along,middle+arch+rim+.111);
  function sampleGemCenter(idx) {
    return {pos:mount(0,middle+(idx-4.5)*pitch,seatZ), normal:Z.slice()};
  }
  function buildBail() {
    const m = mesh();
    // 两端整弧绕回背板，内腔半深 .197，容纳穿过斜扣的半扭转厚边。
    const bend = .062, path = rounded(arch,depth,bend,12);
    sweep(m,scale(along,middle),along,Z,path,rounded(.0944,rim,.014,5));
    // 双道银边与扣肩同心，石腰两侧各留 .008，露出切面的轮廓。
    const rail = rounded(arch+rim,depth+rim,bend+rim,12);
    for (const side of [-1,1]) {
      sweep(m,mount(side*.064,middle,0),along,Z,rail,rounded(.022,.015,.011,4));
      for (let j=0; j<=10; j++) {
        // 中段两石共爪；端爪向内收，钉脚加长到弧形扣肩，钉头搭住冠缘。
        const end = j===0 || j===10;
        const x = side*(end ? .028 : .021), y = middle+(j-5)*pitch+(5-j)*(end ? .0016 : 0);
        bead(m,mount(x,y,seatZ-(end ? .022 : .008)),across,along,.011,.013,end ? .034 : .019);
      }
    }
    eye(m,rightEye,.131,.022);
    const leftAcross = [leftDir[1],-leftDir[0],0];
    eye(m,leftEye,.131,.022);
    // 焊颈沿左眼半径伸入环体和圆丝，转到侧面仍相连。
    bead(m,scale(leftDir,.989),leftAcross,leftDir,.038,.061,.044,24);
    return pack(m);
  }

  function buildGems() {
    const m = {...mesh(), gemIndex:[]}, centers = [];
    for (let i=0; i<10; i++) {
      const center = sampleGemCenter(i).pos;
      centers.push(center);
      // 每一刻面独享顶点；台面、星面、主面、腰面和亭面在公共边精确相接。
      const point = (j,r,h) => {
        const a = j*PI/8 + .115*sin(i*2.4);
        return [r*cos(a),r*sin(a),h];
      };
      function facet(...points) {
        const first = m.positions.length/3;
        const n = unit(cross(sub(points[1],points[0]),sub(points[2],points[0])));
        for (const p of points) {
          vertex(m,offset(center,p,gemR),n,.5+.5*p[0],.5+.5*p[1]);
          m.gemIndex.push(i);
        }
        for (let k=2; k<points.length; k++) m.indices.push(first,first+k-1,first+k);
      }
      const ring = (r,z) => Array.from({length:16},(_,j)=>point(j,r,z));
      const table = ring(.56,.36), star = ring(.80,.04+.32*(1-.8*cos(PI/8))/.44);
      const high = ring(1,.04), low = ring(1,-.035), tip = [0,0,-.86];
      const pavilion = ring(.72,-.86+.825*.72*cos(PI/8));
      facet(...table.filter((_,j)=>j%2===0));
      for (let j=0; j<16; j++) {
        const next = (j+1)%16, prev = (j+15)%16;
        facet(low[j],low[next],high[next],high[j]);
        if (j%2) continue;
        facet(table[j],star[next],table[(j+2)%16]);
        facet(table[j],star[prev],high[j],star[next]);
        facet(star[next],high[j],high[next]);
        facet(star[prev],high[prev],high[j]);
        facet(tip,pavilion[next],low[j],pavilion[prev]);
        facet(pavilion[next],low[next],low[j]);
        facet(pavilion[prev],low[j],low[prev]);
      }
    }
    return {...pack(m), centers};
  }

  function makeChain() {
    const link = mesh(), hook = mesh(), count = 26;
    const wire = rounded(.0085,.0085,.0085,2);
    sweep(link,[0,0,0],X,Y,rounded(.030,.066,.030,5),wire);
    // 首节扣进更粗的吊眼，放宽内孔并将俯仰支点移到首节中心。
    sweep(hook,[0,0,0],X,Y,rounded(.036,.069,.036,5),wire);
    pack(link); pack(hook);
    const len = link.positions.length, faces = link.indices.length;
    const positions = new Float32Array(2*count*len), normals = new Float32Array(positions.length);
    const indices = new Uint16Array(2*count*faces), result = {positions,normals,indices};
    for (let k=0; k<2*count; k++) for (let i=0; i<faces; i++) {
      indices[k*faces+i] = link.indices[i]+k*len/3;
    }
    // 每帧刚体变换同一节母模；两端锚点固定，弧长等距，邻节绕切线错转直角。
    function buildLinks(swayX=0, swayY=0, time=0) {
      const sx = clamp(swayX,-1,1), sy = clamp(swayY,-1,1);
      for (let side=0; side<2; side++) {
        const sign = side ? 1 : -1, anchor = side ? rightEye : leftEye;
        const a = 3.5, q = a*(side ? 2.49 : 2.22);
        const base = Math.asinh(q/a), y0 = hypot(q,a);
        const yaw = -.16*sx+.013*sin(time*1.57+sign*.3), tilt = .15*sy+.014*sin(time*1.36+sign);
        const cy = cos(yaw), syaw = sin(yaw);
        let pivot = 0;
        for (let k=0; k<count; k++) {
          const ct = k ? cos(tilt) : 1, st = k ? sin(tilt) : 0;
          const t = q+.161+k*.111, den = hypot(t,a);
          const x = sign*a*(Math.asinh(t/a)-base), y = den-y0, up = syaw*x+cy*y;
          if (!k) pivot = up;
          const px = anchor[0]+cy*x-syaw*y, py = anchor[1]+pivot+ct*(up-pivot), pz = st*(up-pivot);
          const tx = (cy*sign*a-syaw*t)/den, ty = (syaw*sign*a+cy*t)/den;
          const twist = (k%2 ? 0 : PI/2)+sign*.35+.035*sin(time*1.51);
          const c = cos(twist), s = sin(twist);
          const ux = c*ty, uy = -c*tx*ct-s*st, uz = -c*tx*st+s*ct;
          const vx = tx, vy = ty*ct, vz = ty*st;
          const wx = uy*vz-uz*vy, wy = uz*vx-ux*vz, wz = ux*vy-uy*vx;
          const start = (side*count+k)*len, shape = k ? link : hook;
          const p = shape.positions, n = shape.normals;
          for (let i=0; i<len; i+=3) {
            const j = start+i;
            positions[j]   = px+ux*p[i]+vx*p[i+1]+wx*p[i+2];
            positions[j+1] = py+uy*p[i]+vy*p[i+1]+wy*p[i+2];
            positions[j+2] = pz+uz*p[i]+vz*p[i+1]+wz*p[i+2];
            normals[j]   = ux*n[i]+vx*n[i+1]+wx*n[i+2];
            normals[j+1] = uy*n[i]+vy*n[i+1]+wy*n[i+2];
            normals[j+2] = uz*n[i]+vz*n[i+1]+wz*n[i+2];
          }
        }
      }
      return result;
    }
    return {leftAnchor:leftEye.slice(),rightAnchor:rightEye.slice(),buildLinks};
  }
  function buildPendantMeshes() {
    return {band:buildBand(),bail:buildBail(),gems:buildGems(),chain:makeChain()};
  }
  M.geometry = {buildPendantMeshes,bandFrame,sampleBandSurface,sampleGemCenter,projectPoint,
    mat4Perspective,mat4LookAt,mat4Mul,mat4RotateX,mat4RotateY,mat4RotateZ};
})();
