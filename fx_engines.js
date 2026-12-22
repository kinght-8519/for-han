/* ==================== fx_shared_header.js ==================== */
/* ============================================================================
 * 《再见绘梨》私人放映厅 II — 核心 WebGL2 + Canvas 2D 奇幻引擎共享底座与调度器
 * 双重加载防跨域机制：
 *   1) HTTP/HTTPS 环境下优先启用 WebGL2 纹理 GLSL Shader 满血渲染；
 *   2) file:// 直开或 texImage2D 触发 SecurityError 时自动无缝降级为
 *      高 DPI Canvas 2D 像素级撕纸/擦雾/观片镜/灼孔 + WebGL2 纯程序化无纹理光效叠加，
 *      零报错、零外部 CDN、60fps 流畅运行。
 * 核心 4 大视觉引擎由本地 Codex SOTA 号池 (gpt-6.3-astra) 生成。
 * ============================================================================ */
(() => {
  "use strict";

  const FULLSCREEN_VS = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

  const GLSL_NOISE = `
vec2 coverUV(vec2 uv, float cAsp, float iAsp) {
  vec2 p = uv - 0.5;
  if (cAsp > iAsp) {
    p.y *= iAsp / max(0.001, cAsp);
  } else {
    p.x *= cAsp / max(0.001, iAsp);
  }
  return p + 0.5;
}
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(13.7, 7.3);
    a *= 0.5;
  }
  return v;
}
`;

  // 纯程序化无纹理 WebGL2 氛围光效 Shader（file:// 降级模式下仍可叠加真正 GPU 光柱与胶片呼吸微光）
  const PROCEDURAL_GLOW_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform float uTime;
uniform float uIntensity;
uniform vec2 uFocus;
uniform vec3 uColorA;
uniform vec3 uColorB;
${GLSL_NOISE}
void main() {
  vec2 uv = vUv;
  float n = fbm(uv * 3.2 + vec2(uTime * 0.08, -uTime * 0.05));
  float diag = uv.x * 0.72 + (1.0 - uv.y) * 0.68;
  float ray = pow(max(0.0, sin(diag * 11.0 - uTime * 0.45 + n * 2.4) * 0.5 + 0.5), 4.0);
  float beamMask = smoothstep(0.0, 0.85, 1.0 - uv.y * 0.75) * smoothstep(0.0, 0.6, uv.x + 0.2);
  float dist = length(uv - uFocus);
  float halo = exp(-dist * dist * 6.5);
  float sparkle = pow(hash21(floor(uv * 160.0) + floor(uTime * 6.0)), 34.0) * 0.55;
  vec3 col = uColorA * (ray * beamMask * 0.14 + halo * 0.16) + uColorB * (n * 0.05 + sparkle);
  float alpha = clamp((ray * beamMask * 0.22 + halo * 0.20 + sparkle * 0.4) * uIntensity, 0.0, 0.45);
  fragColor = vec4(col * alpha, alpha);
}`;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(a, b, x) {
    const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function hash1(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function fbm1(x, seed = 1) {
    let val = 0;
    let amp = 0.55;
    let freq = 1.0;
    for (let i = 0; i < 4; i++) {
      const xi = Math.floor(x * freq + seed * 17.3 + i * 11.1);
      const xf = x * freq + seed * 17.3 + i * 11.1 - xi;
      const u = xf * xf * (3 - 2 * xf);
      const a = hash1(xi) * 2 - 1;
      const b = hash1(xi + 1) * 2 - 1;
      val += (a + (b - a) * u) * amp;
      freq *= 2.13;
      amp *= 0.5;
    }
    return clamp(val, -1, 1);
  }

  function drawCover(ctx, img, w, h, zoom = 1, ox = 0, oy = 0) {
    if (!ctx || !img || !img.naturalWidth || !img.naturalHeight || w <= 0 || h <= 0) {
      return false;
    }
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const scale = Math.max(w / iw, h / ih) * zoom;
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (w - dw) * 0.5 + ox;
    const dy = (h - dh) * 0.5 + oy;
    ctx.drawImage(img, dx, dy, dw, dh);
    return true;
  }

  function drawPlaceholder(ctx, w, h, scene, tag) {
    if (!ctx || w <= 0 || h <= 0) return;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#14141c");
    grad.addColorStop(0.5, "#1d1a24");
    grad.addColorStop(1, "#0d0d12");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 胶片参考十字与齿孔装饰
    ctx.strokeStyle = "rgba(229, 193, 133, 0.22)";
    ctx.lineWidth = 1;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 14, h * 0.5);
    ctx.lineTo(w * 0.5 + 14, h * 0.5);
    ctx.moveTo(w * 0.5, h * 0.5 - 14);
    ctx.lineTo(w * 0.5, h * 0.5 + 14);
    ctx.stroke();

    ctx.fillStyle = "rgba(229, 193, 133, 0.78)";
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(String(tag || (scene && scene.code) || "35MM FRAME"), w * 0.5, h * 0.44);
    ctx.fillStyle = "rgba(236, 231, 222, 0.85)";
    ctx.font = '500 15px "Noto Serif SC", serif';
    ctx.fillText(String((scene && scene.title) || "等待同步 SOTA 成图"), w * 0.5, h * 0.55);
    ctx.fillStyle = "rgba(168, 143, 99, 0.75)";
    ctx.font = '11px "Noto Sans SC", sans-serif';
    ctx.fillText("运行 sync_sota_assets.py 即可载入高分成图", w * 0.5, h * 0.62);
  }

  function initQuadGL(canvas, fragSrc) {
    if (!canvas) return null;
    let gl = null;
    try {
      gl = canvas.getContext("webgl2", {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
      });
    } catch (_e) {
      return null;
    }
    if (!gl) return null;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(sh) || "shader compile error";
        gl.deleteShader(sh);
        throw new Error(log);
      }
      return sh;
    };

    let prog = null;
    let vs = null;
    let fs = null;
    let vao = null;
    const textures = new Map();
    const locCache = new Map();

    try {
      vs = compile(gl.VERTEX_SHADER, FULLSCREEN_VS);
      fs = compile(gl.FRAGMENT_SHADER, fragSrc);
      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) || "program link error");
      }
      vao = gl.createVertexArray();
    } catch (err) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      if (prog) gl.deleteProgram(prog);
      if (vao) gl.deleteVertexArray(vao);
      console.warn("[EriFXShared] WebGL2 shader fallback:", err.message);
      return null;
    }

    gl.deleteShader(vs);
    gl.deleteShader(fs);

    function u(name) {
      if (!locCache.has(name)) {
        locCache.set(name, gl.getUniformLocation(prog, name));
      }
      return locCache.get(name);
    }

    function uploadTex(source, unit = 0, opts = {}) {
      if (!source) return false;
      try {
        let tex = textures.get(unit);
        if (!tex) {
          tex = gl.createTexture();
          textures.set(unit, tex);
        }
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opts.nearest ? gl.NEAREST : gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, opts.nearest ? gl.NEAREST : gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        const glErr = gl.getError();
        if (glErr !== gl.NO_ERROR && glErr !== gl.INVALID_ENUM) {
          return false;
        }
        return true;
      } catch (_secErr) {
        // file:// CORS SecurityError 自动捕获并安全触发 Canvas2D 降级
        return false;
      }
    }

    function draw() {
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    }

    function destroy() {
      textures.forEach((tex) => gl.deleteTexture(tex));
      textures.clear();
      if (vao) gl.deleteVertexArray(vao);
      if (prog) gl.deleteProgram(prog);
      locCache.clear();
    }

    return { gl, prog, vao, u, uploadTex, draw, destroy };
  }

  // file:// 降级模式下挂载在 Canvas 2D 与 FX 层之间的纯程序化无纹理 WebGL2 氛围光效层
  function createProceduralGlowLayer(canvas) {
    const quad = initQuadGL(canvas, PROCEDURAL_GLOW_FS);
    if (!quad) return null;
    const { gl, prog, u, draw, destroy } = quad;
    return {
      render(t, intensity, fx, fy, colA, colB) {
        if (canvas.width <= 0 || canvas.height <= 0) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(prog);
        gl.uniform1f(u("uTime"), t);
        gl.uniform1f(u("uIntensity"), clamp(intensity, 0, 1.4));
        gl.uniform2f(u("uFocus"), fx, 1.0 - fy);
        gl.uniform3f(u("uColorA"), colA[0], colA[1], colA[2]);
        gl.uniform3f(u("uColorB"), colB[0], colB[1], colB[2]);
        draw();
      },
      destroy,
    };
  }

  function createStagePair(container) {
    const glCanvas = document.createElement("canvas");
    const glowCanvas = document.createElement("canvas");
    const fxCanvas = document.createElement("canvas");

    glCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;";
    fxCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:auto;";
    glowCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:4;pointer-events:none;mix-blend-mode:screen;display:none;";

    container.appendChild(glCanvas);
    container.appendChild(fxCanvas);
    container.appendChild(glowCanvas);

    let procGlow = null;
    let glowEnabled = false;

    function enableProceduralGlow(flag) {
      if (flag && !procGlow) {
        procGlow = createProceduralGlowLayer(glowCanvas);
      }
      glowEnabled = Boolean(flag && procGlow);
      glowCanvas.style.display = glowEnabled ? "block" : "none";
      return glowEnabled;
    }

    function renderProceduralGlow(t, intensity = 0.65, fx = 0.5, fy = 0.42, colA = [1.0, 0.85, 0.58], colB = [0.56, 0.90, 0.80]) {
      if (!glowEnabled || !procGlow) return;
      if (glowCanvas.width !== glCanvas.width || glowCanvas.height !== glCanvas.height) {
        glowCanvas.width = glCanvas.width;
        glowCanvas.height = glCanvas.height;
      }
      procGlow.render(t, intensity, fx, fy, colA, colB);
    }

    function destroy() {
      if (procGlow) {
        try { procGlow.destroy(); } catch (_e) {}
        procGlow = null;
      }
      if (glCanvas.parentNode) glCanvas.parentNode.removeChild(glCanvas);
      if (glowCanvas.parentNode) glowCanvas.parentNode.removeChild(glowCanvas);
      if (fxCanvas.parentNode) fxCanvas.parentNode.removeChild(fxCanvas);
    }

    return { glCanvas, glowCanvas, fxCanvas, enableProceduralGlow, renderProceduralGlow, destroy };
  }

  function loadImageSafe(src) {
    return new Promise((resolve) => {
      if (!src) {
        resolve({ img: null, ok: false });
        return;
      }
      const img = new Image();
      if (window.location.protocol !== "file:") {
        img.crossOrigin = "anonymous";
      }
      img.decoding = "async";
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        resolve({ img: ok ? img : null, ok });
      };
      img.onload = () => finish(img.naturalWidth > 0 && img.naturalHeight > 0);
      img.onerror = () => finish(false);
      img.src = src;
      if (img.complete && img.naturalWidth > 0) finish(true);
    });
  }

  async function loadSceneMedia(scene) {
    const isFileProto = window.location.protocol === "file:";
    const [rawRes, artRes, altRes] = await Promise.all([
      loadImageSafe(scene.raw),
      loadImageSafe(scene.art),
      scene.rawAlt ? loadImageSafe(scene.rawAlt) : Promise.resolve({ img: null, ok: false }),
    ]);

    return {
      rawImg: rawRes.img,
      artImg: artRes.img,
      rawAltImg: altRes.img,
      rawOk: rawRes.ok,
      artOk: artRes.ok,
      rawAltOk: altRes.ok,
      // file:// 下直接跳过纹理上传避免浏览器控制台输出跨域 SecurityError 噪音，自动启用 2D+程序化WebGL光效双擎
      canUseWebGLTextures: !isFileProto,
    };
  }

  window.EriFXShared = {
    GLSL_NOISE,
    clamp,
    lerp,
    smoothstep,
    fbm1,
    drawCover,
    drawPlaceholder,
    initQuadGL,
    createStagePair,
    createProceduralGlowLayer,
    loadSceneMedia,
  };
})();


/* ==================== engine1_torn_carousel.js ==================== */
(() => {
  'use strict';
  const S = window.EriFXShared;
  const { clamp, lerp, smoothstep, fbm1 } = S;
  const TAU = Math.PI * 2, GOLD = '#ffcf78', PAPER = '#f5efe2';
  const frag = `#version 300 es
  precision highp float;
  uniform sampler2D uRawTex, uArtTex;
  uniform vec2 uRes, uAspect;
  uniform float uTear, uTime, uBulbGlow, uFlip;
  out vec4 outColor;
  ${S.GLSL_NOISE}
  vec2 texUV(vec2 p, float aspect) {
    vec2 q = coverUV(p, uRes.x/uRes.y, aspect);
    q.y = mix(q.y, 1.0-q.y, uFlip);
    return q;
  }
  float seam(float y) {
    float n = fbm(vec2(y*5.2, 17.3))-.5;
    n += .32*(fbm(vec2(y*31., 8.7))-.5);
    n += .095*(fbm(vec2(y*172., 42.))-.5);
    return mix(-.19,1.19,uTear)+.24*(y-.5)+.088*n;
  }
  void main() {
    vec2 p = gl_FragCoord.xy/uRes;
    p.y = 1.-p.y;
    float px = max(1.,min(uRes.x,uRes.y)/850.);
    float d = (p.x-seam(p.y))*uRes.x/px;
    float grain = hash21(floor(gl_FragCoord.xy)+floor(uTime*18.))-.5;
    float pulp = fbm(vec2(d*.21,p.y*uRes.y/px*.61));
    float fiber = hash21(floor(vec2(d*.65,p.y*uRes.y/px*1.5)));
    float edge = d+1.8*(pulp-.5)+.85*(fiber-.5);
    float curl = exp(-abs(d-5.)*.095);
    vec2 rawUV = p+vec2(.004*curl,-.0015*curl);
    vec3 raw = texture(uRawTex,texUV(rawUV,uAspect.x)).rgb;
    vec3 art = texture(uArtTex,texUV(p,uAspect.y)).rgb;
    raw = mix(raw,vec3(dot(raw,vec3(.299,.587,.114))),.085);
    raw = raw*vec3(.961,.986,1.014)+vec3(.008,.012,.018)+grain*.029;
    float rim = exp(-4.8*p.y)*(.52+.48*cos((p.x-.5)*3.));
    art += vec3(1.,.57,.19)*rim*uBulbGlow*.21;
    float sd = (p.x-seam(p.y-7.*px/uRes.y))*uRes.x/px+6.;
    float shade = .29*exp(-abs(sd)*.055)+.17*exp(-abs(d)*.19);
    art *= 1.-shade;
    vec3 cotton = vec3(245.,239.,226.)/255.;
    cotton *= .94+.095*pulp+.055*fiber;
    vec3 col = mix(art,cotton*vec3(.79,.757,.70),smoothstep(-7.5,-6.3,edge));
    col = mix(col,cotton,smoothstep(-4.8,-3.5,edge+1.6*(fiber-.5)));
    col = mix(col,raw,smoothstep(2.7,4.3,edge+2.*(pulp-.5)));
    col += vec3(1.,.965,.88)*(.19*exp(-pow(abs(d-3.8)*.48,2.))+.055*curl);
    col *= 1.-.078*exp(-abs(d-10.)*.19);
    outColor = vec4(col,1.);
  }`;

  function createTornCarouselEngine({ container, scene, media, onTelemetry, onAction }) {
    let stage = S.createStagePair(container), gpu = null, base, fx, flip = 0;
    const { rawImg, artImg } = media;
    if (location.protocol !== 'file:' && media.canUseWebGLTextures && media.rawOk && media.artOk) {
      try {
        gpu = S.initQuadGL(stage.glCanvas, frag);
        if (!gpu || gpu.uploadTex(rawImg, 0) === false || gpu.uploadTex(artImg, 1) === false)
          throw Error('Texture unavailable');
        flip = +gpu.gl.getParameter(gpu.gl.UNPACK_FLIP_Y_WEBGL);
      } catch (_) {
        gpu?.destroy(); gpu = null;
        stage.destroy(); stage = S.createStagePair(container);
      }
    }
    if (!gpu) base = stage.glCanvas.getContext('2d');
    fx = stage.fxCanvas.getContext('2d');
    let w = 1, h = 1, dpi = 1, time = 0, tear = 0, target = 0, velocity = 0;
    let auto = null, knob = null, kc = null, unbindKnob = null, dead = false;
    let energy = 0, glow = 0, report = 0, dirty = true, seed = 601;
    const rnd = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    const sparks = [], dust = Array.from({ length: 160 }, (_, i) => ({
      x: rnd(), y: rnd(), phase: rnd()*TAU, rate: .045+rnd()*.115,
      size: .55+rnd()*1.85, mint: i%5 === 0, canopy: i%3 === 0
    }));
    const lights = Array.from({ length: 36 }, (_, i) => {
      const row = i%2, u = (i>>1)/17;
      return { x: .035+.93*u, y: .063+row*.076+(.102+.01*row)*Math.pow(2*u-1,2),
        at: .08+.84*i/35, phase: rnd()*TAU };
    });
    const backend = gpu ? 'webgl2' : 'canvas2d';
    const seam = y => w*(-.19+1.38*tear+.24*(y-.5)+.044*fbm1(y*5.2,17)
      +.014*fbm1(y*31,9)+.005*fbm1(y*172,42));
    const aspect = img => (img.naturalWidth || img.width)/(img.naturalHeight || img.height);
    function resize(width, height, dpr = window.devicePixelRatio || 1) {
      w = Math.max(1,width); h = Math.max(1,height); dpi = Math.max(1,dpr);
      for (const c of [stage.glCanvas,stage.fxCanvas]) {
        c.width = Math.round(w*dpi); c.height = Math.round(h*dpi);
        c.style.width = `${w}px`; c.style.height = `${h}px`;
      }
      base?.setTransform(dpi,0,0,dpi,0,0); fx.setTransform(dpi,0,0,dpi,0,0);
      dirty = true;
    }
    function drawGL() {
      const { gl, prog, u } = gpu, c = stage.glCanvas;
      gl.useProgram(prog); gl.viewport(0,0,c.width,c.height);
      gl.uniform1i(u('uRawTex'),0); gl.uniform1i(u('uArtTex'),1);
      gl.uniform2f(u('uRes'),c.width,c.height);
      gl.uniform2f(u('uAspect'),aspect(rawImg),aspect(artImg));
      gl.uniform1f(u('uTear'),tear); gl.uniform1f(u('uTime'),time);
      gl.uniform1f(u('uBulbGlow'),glow); gl.uniform1f(u('uFlip'),flip);
      gpu.draw();
    }
    function drawPaper() {
      const c = base, edge = new Path2D(), scale = Math.max(.75,Math.min(w,h)/850);
      const image = (ok,img,tag) => ok && img ? S.drawCover(c,img,w,h) : S.drawPlaceholder(c,w,h,scene,tag);
      c.clearRect(0,0,w,h); image(media.artOk,artImg,'ART');
      const warm = c.createLinearGradient(0,0,0,h*.49);
      warm.addColorStop(0,`rgba(255,181,77,${glow*.22})`); warm.addColorStop(1,'#ffb54d00');
      c.fillStyle = warm; c.fillRect(0,0,w,h*.49);
      for (let i=0;i<64;i++) {
        const y = i/63;
        edge[i ? 'lineTo':'moveTo'](seam(y),y*h);
      }
      const sheet = new Path2D(edge);
      sheet.lineTo(w*1.5,h); sheet.lineTo(w*1.5,0); sheet.closePath();
      c.save(); c.fillStyle = PAPER;
      for (const [blur,x,y,a] of [[24,-9,8,.32],[8,-5,4,.33],[3,-2,2,.19]]) {
        c.shadowColor = `rgba(29,17,9,${a})`; c.shadowBlur = blur*scale*dpi;
        c.shadowOffsetX = x*scale*dpi; c.shadowOffsetY = y*scale*dpi; c.fill(sheet);
      }
      c.restore(); c.save(); c.clip(sheet); image(media.rawOk,rawImg,'RAW');
      c.fillStyle = 'rgba(124,162,197,.075)'; c.fillRect(0,0,w,h); c.restore();
      c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
      for (const [width,color,dx] of [[14,'#c7bba6',-1],[11,PAPER,0],[3,'#fffdf5',4]]) {
        c.save(); c.translate(dx*scale,0); c.strokeStyle = color;
        c.lineWidth = width*scale; c.stroke(edge); c.restore();
      }
      c.strokeStyle = '#fffaf0bb'; c.lineWidth = .65*scale; c.beginPath();
      for (let i=0;i<360;i++) {
        const y = i/360, j = Math.floor(y*63), n = fbm1(i*2.7,23);
        const x = lerp(seam(j/63),seam((j+1)/63),y*63-j);
        c.moveTo(x-3*scale,y*h); c.lineTo(x-(6+4*n)*scale,y*h+n*2);
      }
      c.stroke(); c.restore();
    }
    function star(c,x,y,r,color,alpha) {
      c.save(); c.translate(x,y); c.globalAlpha = clamp(alpha,0,1); c.fillStyle = color;
      c.beginPath(); c.moveTo(0,-r); c.lineTo(r*.15,-r*.15); c.lineTo(r*.8,0);
      c.lineTo(r*.15,r*.15); c.lineTo(0,r); c.lineTo(-r*.15,r*.15);
      c.lineTo(-r*.8,0); c.lineTo(-r*.15,-r*.15); c.closePath(); c.fill(); c.restore();
    }
    function overlay() {
      const c = fx, s = clamp(Math.min(w,h)/650,.62,1.6);
      c.clearRect(0,0,w,h);
      if (glow <= 0.005 && !sparks.length) return;
      c.save(); c.globalCompositeOperation = 'lighter';
      for (const b of lights) {
        const d = tear-b.at, a = smoothstep(-.018,.012,d);
        const flash = Math.exp(-Math.abs(d-.009)*76), x = b.x*w, y = b.y*h;
        const r = s*(2.8+1.1*b.y+flash*2.5), halo = r*(6+flash*3);
        const g = c.createRadialGradient(x,y,0,x,y,halo);
        g.addColorStop(0,'#fff4c9'); g.addColorStop(.18,'#ffc05799'); g.addColorStop(1,'#ff931000');
        c.globalAlpha = glow * (.055+a*(.79+.09*Math.sin(time*3+b.phase)));
        c.fillStyle = g; c.fillRect(x-halo,y-halo,2*halo,2*halo);
        c.fillStyle = '#fff5ce'; c.beginPath(); c.arc(x,y,r,0,TAU); c.fill();
        star(c,x,y,r*(2.7+2.9*flash), '#fff8dd',a*.82+flash*.18);
      }
      for (const p of dust) {
        const q = (p.y+time*p.rate)%1, angle = q*TAU*2+p.phase+time*.35;
        const origin = p.canopy ? .25 : .22+.83*p.x;
        const y = origin-q*(p.canopy?.32:1.15);
        const x = (p.canopy ? p.x*w : seam(origin))+Math.sin(angle)*(.025+.12*q)*w
          +fbm1(q*4+p.phase+time*.12,71)*w*.13;
        const a = Math.sin(q*Math.PI)*(glow*.88)*(.72+.28*Math.cos(angle*3));
        star(c,x,y*h,p.size*s*(1.1+Math.abs(Math.sin(angle))),p.mint?'#a5ffdf':GOLD,a);
      }
      for (const p of sparks) star(c,p.x,p.y,p.life*8*s,p.color,p.life*1.6);
      c.restore();
    }
    function bind(canvas, circular) {
      let id = null, last = 0;
      const old = [canvas.style.touchAction,canvas.style.pointerEvents];
      canvas.style.touchAction = 'none'; canvas.style.pointerEvents = 'auto';
      function move(e) {
        if (e.pointerId !== id) return;
        const r = canvas.getBoundingClientRect(), x = (e.clientX-r.left)/r.width, y = (e.clientY-r.top)/r.height;
        const angle = Math.atan2(y-.5,x-.5);
        if (circular) {
          const delta = angle-last;
          if (e.type !== 'pointerdown') target = clamp(target+Math.atan2(Math.sin(delta),Math.cos(delta))/TAU,0,1);
          last = angle;
        } else {
          target = clamp(x-.174*(y-.5),0,1);
          for (let i=0;i<3 && sparks.length<80;i++) sparks.push({ x:x*w,y:y*h,
            vx:(rnd()-.5)*100,vy:-25-rnd()*90,life:.28+rnd()*.43,color:rnd()<.2?'#bbffed':GOLD });
        }
        auto = null;
      }
      function down(e) {
        if (id !== null || e.button !== 0) return;
        id = e.pointerId; canvas.setPointerCapture(id); move(e);
        onAction?.(circular?'crank':'tear');
      }
      const up = e => { if (id === e.pointerId) id = null; };
      const events = { pointerdown:down,pointermove:move,pointerup:up,pointercancel:up,lostpointercapture:up };
      for (const k in events) canvas.addEventListener(k,events[k]);
      return () => {
        for (const k in events) canvas.removeEventListener(k,events[k]);
        [canvas.style.touchAction,canvas.style.pointerEvents] = old;
      };
    }
    const unbindStage = bind(stage.fxCanvas,false);
    function mountCrankCanvas(canvas) {
      unbindKnob?.(); knob = canvas; kc = canvas?.getContext('2d');
      unbindKnob = canvas ? bind(canvas,true) : null;
      if (kc) drawKnob();
    }
    function drawKnob() {
      const c = kc, W = knob.clientWidth || 120, H = knob.clientHeight || 120;
      const a = tear*TAU-Math.PI/2, size = Math.min(W,H)/110;
      if (knob.width !== Math.round(W*dpi) || knob.height !== Math.round(H*dpi)) {
        knob.width = Math.round(W*dpi); knob.height = Math.round(H*dpi);
      }
      c.setTransform(dpi,0,0,dpi,0,0); c.clearRect(0,0,W,H); c.save();
      c.translate(W/2,H/2); c.scale(size,size);
      const ring = (r,color,l=0,end=TAU-Math.PI/2) => {
        c.beginPath(); c.arc(0,0,r,-Math.PI/2,end); c.fillStyle = c.strokeStyle = color;
        if (l) { c.lineWidth = l; c.stroke(); } else c.fill();
      };
      ring(51,'#251b16'); ring(49,'#937044',1); ring(46,'#513c26',3); ring(46,GOLD,3,a);
      for (let i=0;i<40;i++) {
        c.rotate(TAU/40); c.fillStyle = i%5?'#b38c52':'#ffe4a3';
        c.fillRect(-.65,-43,1.3,i%5?2:4);
      }
      c.rotate(a); c.fillStyle = '#906331';
      for (let i=0;i<24;i++) { c.rotate(TAU/24); c.fillRect(-3,-38,6,7); }
      const brass = c.createRadialGradient(-12,-14,1,0,0,36);
      ['#fff0b1','#d5a34e','#a16d31','#ebc47a','#70421f'].forEach((v,i)=>brass.addColorStop(i/4,v));
      ring(35,brass);
      for (let i=0;i<47;i++) ring(5+i*.61,i%2?'#fff5be33':'#623b2029',.45);
      ring(29,'#734920',1.5); ring(27,'#ffe5a2',.8); ring(8,'#74471e'); ring(6,brass);
      c.fillStyle = '#513018'; c.fillRect(13,-2,13,4); c.fillStyle = '#fff0be'; c.fillRect(13,1,13,1);
      c.translate(20,0); ring(8,'#53351e'); ring(6.5,brass); c.restore();
    }
    function update(dt,t) {
      if (dead) return;
      dt = clamp(dt > 1 ? dt/1000 : dt,0,.06); time += dt;
      if (auto) {
        auto.age += dt; target = lerp(auto.from,1,smoothstep(0,2.8,auto.age));
        if (auto.age >= 2.8) auto = null;
      }
      const prev = tear;
      for (let i=0;i<4;i++) {
        velocity += ((target-tear)*170-velocity*21)*dt/4;
        tear = clamp(tear+velocity*dt/4,0,1);
      }
      dirty ||= prev !== tear; glow = smoothstep(.06,.94,tear);
      energy = lerp(energy,clamp(Math.abs(velocity)*.72+sparks.length/100,0,1),1-Math.exp(-dt*9));
      for (let i=sparks.length-1;i>=0;i--) {
        const p = sparks[i]; p.x += p.vx*dt; p.y += p.vy*dt; p.life -= dt;
        if (p.life <= 0) sparks.splice(i,1);
      }
      if ((report -= dt) <= 0) { report = .08; onTelemetry?.(getState()); }
    }
    function render() {
      if (dead) return;
      if (gpu) drawGL(); else if (dirty) drawPaper();
      dirty = false; overlay(); if (kc) drawKnob();
    }
    function setParam(k,v) {
      if ((k === 'tear' || k === 'progress' || k === 'tearTarget') && Number.isFinite(+v)) {
        auto = null; target = clamp(+v,0,1);
      }
    }
    function trigger(k) {
      if (k === 'autoReveal') auto = { from:tear,age:0 };
      else if (k === 'reset') { auto = null; target = 0; sparks.length = 0; }
      else return;
      onAction?.(k);
    }
    function getState() {
      return { progress:tear,tear,tearTarget:target,energy,renderBackend:backend,
        statusText:tear>.965?'白马已现':tear<.08?'雨天的旋转木马':auto?'星灯次第亮起':'撕开时光的纸页' };
    }
    function destroy() {
      if (dead) return;
      dead = true; unbindStage(); unbindKnob?.(); gpu?.destroy(); stage.destroy();
      sparks.length = 0; knob = kc = null;
    }
    resize(container.clientWidth,container.clientHeight);
    glow = smoothstep(.06,.94,tear);
    return { resize,update,render,setParam,trigger,getState,mountCrankCanvas,destroy };
  }
  window.__ERI_ENGINE_TORN_CAROUSEL__ = createTornCarouselEngine;
})();

/* ==================== engine2_starry_waterfall.js ==================== */
(() => {
  'use strict';
  const S = window.EriFXShared;
  const { clamp, lerp, smoothstep, fbm1 } = S;
  const TAU = Math.PI * 2;

  const FRAG = `#version 300 es
  precision highp float;
  uniform sampler2D uDayTex, uStarTex;
  uniform vec2 uSize, uAspect;
  uniform float uProgress, uTime, uFlip;
  out vec4 fragColor;
  ${S.GLSL_NOISE}
  vec2 texUV(vec2 p) {
    return vec2(p.x, mix(p.y, 1.0 - p.y, uFlip));
  }
  float riftX(float y, float t) {
    float wave = (fbm(vec2(y * 4.4 - t * 0.55, 7.1)) - 0.5) * 0.09;
    wave += (fbm(vec2(y * 16.0 - t * 1.4, 21.3)) - 0.5) * 0.024;
    // 从右侧瀑布起点向左侧推进：初段立即把右侧日间激流化为星河瀑布
    return mix(1.14, -0.14, uProgress) - 0.14 * (y - 0.5) + wave;
  }
  void main() {
    vec2 uv = vec2(gl_FragCoord.x / uSize.x, 1.0 - gl_FragCoord.y / uSize.y);
    float cAsp = uSize.x / max(1.0, uSize.y);
    float rx = riftX(uv.y, uTime);
    float d = rx - uv.x; // < 0 (uv.x > rx) revealed starry waterfall on right, > 0 day waterfall on left
    float rippleBand = exp(-d * d * 240.0) * smoothstep(0.01, 0.08, uProgress) * smoothstep(0.99, 0.92, uProgress);
    float flow = fbm(vec2(uv.x * 14.0, uv.y * 10.0 - uTime * 2.2)) - 0.5;
    vec2 refractUV = uv + vec2(flow * 0.012, -abs(flow) * 0.016) * rippleBand;

    vec3 dayCol = texture(uDayTex, texUV(coverUV(refractUV, cAsp, uAspect.x))).rgb;
    vec3 starCol = texture(uStarTex, texUV(coverUV(refractUV, cAsp, uAspect.y))).rgb;

    float mask = 1.0 - smoothstep(-0.024, 0.024, d);
    vec3 col = mix(dayCol, starCol, mask);

    // 流动的液态星光波纹裂带（银蓝 + 暖金焦散微光）
    float caustic = pow(max(0.0, sin(uv.y * 28.0 - uTime * 4.6 + flow * 7.5) * 0.5 + 0.5), 2.5);
    vec3 silverBlue = vec3(0.62, 0.90, 1.0);
    vec3 warmGold = vec3(1.0, 0.90, 0.65);
    vec3 riftGlow = mix(silverBlue, warmGold, 0.35 + 0.65 * caustic);
    col += riftGlow * rippleBand * (0.58 + 0.65 * caustic);

    // 星河已展露侧叠加极柔和的流动星瀑冷暖微光
    float starMask = mask * smoothstep(0.08, 0.65, uProgress);
    float cascadeZone = smoothstep(0.32, 0.92, uv.x) * (1.0 - smoothstep(0.55, 1.0, uv.y));
    float sheen = pow(fbm(vec2(uv.x * 18.0, uv.y * 6.0 - uTime * 1.1)), 2.2);
    col += mix(silverBlue, warmGold, 0.4) * starMask * cascadeZone * sheen * 0.14;

    fragColor = vec4(col, 1.0);
  }`;

  function createStarryWaterfallEngine({ container, scene, media, onTelemetry, onAction }) {
    const stage = S.createStagePair(container);
    const { glCanvas, fxCanvas } = stage;
    const fx = fxCanvas.getContext('2d');
    const dayImg = media.rawOk && media.rawImg ? media.rawImg : media.rawAltImg;
    const dayOk = Boolean(dayImg && dayImg.naturalWidth);
    const starImg = media.artImg;
    const starOk = Boolean(media.artOk && starImg && starImg.naturalWidth);

    let gpu = null;
    let base2d = null;
    let flip = 0;
    let dead = false;
    let w = 1, h = 1, dpr = 1, time = 0;
    let progress = 0, target = 0, velocity = 0;
    let energy = 0.18, reportTimer = 0;
    let seed = 413;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

    const imgAsp = (img) => (img && img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1.5);

    if (location.protocol !== 'file:' && media.canUseWebGLTextures && dayOk && starOk) {
      try {
        gpu = S.initQuadGL(glCanvas, FRAG);
        if (!gpu || gpu.uploadTex(dayImg, 0) === false || gpu.uploadTex(starImg, 1) === false) {
          throw new Error('tex unavailable');
        }
        flip = +gpu.gl.getParameter(gpu.gl.UNPACK_FLIP_Y_WEBGL);
      } catch (_e) {
        if (gpu) gpu.destroy();
        gpu = null;
      }
    }
    if (!gpu) {
      base2d = glCanvas.getContext('2d');
    }

    // 日间清爽激流水雾微粒（绝非下雨）
    const daySpray = Array.from({ length: 28 }, () => ({
      x: 0.56 + rnd() * 0.42,
      y: 0.05 + rnd() * 0.58,
      vx: -0.012 + (rnd() - 0.5) * 0.02,
      vy: 0.012 + rnd() * 0.025,
      r: 8 + rnd() * 18,
      ph: rnd() * TAU,
    }));

    // 星河瀑布：向下倾泻的细密银蓝/暖金星光水丝
    const filaments = Array.from({ length: 78 }, (_, i) => ({
      x: 0.48 + rnd() * 0.50,
      y: rnd(),
      vy: 0.22 + rnd() * 0.42,
      len: 0.045 + rnd() * 0.095,
      w: 0.65 + rnd() * 1.15,
      gold: i % 3 === 0,
      ph: rnd() * TAU,
    }));

    // 星河微光飞沫粒子
    const mistSparks = Array.from({ length: 64 }, (_, i) => ({
      x: 0.36 + rnd() * 0.62,
      y: 0.06 + rnd() * 0.84,
      vx: (rnd() - 0.55) * 0.026,
      vy: 0.015 + rnd() * 0.045,
      r: 0.7 + rnd() * 1.65,
      gold: i % 2 === 0,
      ph: rnd() * TAU,
    }));

    // 交互：手指水平/斜向滑动切换激流 <-> 星河，轻点也可柔和展开
    let ptrId = null;
    let ptrStart = null;
    let ptrMoved = 0;

    function normPt(e) {
      const b = fxCanvas.getBoundingClientRect();
      return {
        x: clamp((e.clientX - b.left) / Math.max(1, b.width), 0, 1),
        y: clamp((e.clientY - b.top) / Math.max(1, b.height), 0, 1),
      };
    }

    function onDown(e) {
      if (ptrId !== null || e.button !== 0) return;
      ptrId = e.pointerId;
      fxCanvas.setPointerCapture(ptrId);
      const p = normPt(e);
      ptrStart = p;
      ptrMoved = 0;
      target = clamp(1 - p.x - 0.10 * (p.y - 0.5), 0, 1);
      energy = Math.min(1, energy + 0.35);
    }

    function onMove(e) {
      if (ptrId !== e.pointerId) return;
      const p = normPt(e);
      if (ptrStart) {
        ptrMoved = Math.max(ptrMoved, Math.hypot((p.x - ptrStart.x) * w, (p.y - ptrStart.y) * h));
      }
      target = clamp(1 - p.x - 0.10 * (p.y - 0.5), 0, 1);
      energy = Math.min(1, energy + 0.15);
    }

    function onUp(e) {
      if (e.pointerId !== ptrId) return;
      ptrId = null;
      if (ptrMoved < 10) {
        target = progress < 0.35 ? 1.0 : 0.0;
      }
    }

    const evs = { pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: onUp, lostpointercapture: onUp };
    fxCanvas.style.touchAction = 'none';
    for (const [k, fn] of Object.entries(evs)) fxCanvas.addEventListener(k, fn);

    function riftPx(yn) {
      const wave = fbm1(yn * 4.4 - time * 0.55, 7) * 0.045 + fbm1(yn * 16 - time * 1.4, 21) * 0.012;
      return w * (lerp(1.14, -0.14, progress) - 0.14 * (yn - 0.5) + wave);
    }

    function drawGL() {
      const { gl, prog, u } = gpu;
      gl.useProgram(prog);
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      gl.uniform1i(u('uDayTex'), 0);
      gl.uniform1i(u('uStarTex'), 1);
      gl.uniform2f(u('uSize'), glCanvas.width, glCanvas.height);
      gl.uniform2f(u('uAspect'), imgAsp(dayImg), imgAsp(starImg));
      gl.uniform1f(u('uProgress'), progress);
      gl.uniform1f(u('uTime'), time);
      gl.uniform1f(u('uFlip'), flip);
      gpu.draw();
    }

    function draw2D() {
      const c = base2d;
      if (!c) return;
      c.clearRect(0, 0, w, h);
      if (dayOk) S.drawCover(c, dayImg, w, h);
      else S.drawPlaceholder(c, w, h, scene, 'DAY');

      if (progress > 0.005) {
        const edge = new Path2D();
        for (let i = 0; i <= 56; i++) {
          const yn = i / 56;
          edge[i ? 'lineTo' : 'moveTo'](riftPx(yn), yn * h);
        }
        const starRegion = new Path2D(edge);
        starRegion.lineTo(w * 1.3, h);
        starRegion.lineTo(w * 1.3, 0);
        starRegion.closePath();

        c.save();
        c.clip(starRegion);
        if (starOk) S.drawCover(c, starImg, w, h);
        else S.drawPlaceholder(c, w, h, scene, 'STARFALL');
        c.restore();

        // 流动的液态星光波纹裂带
        const bandAlpha = smoothstep(0.01, 0.08, progress) * smoothstep(0.99, 0.92, progress);
        if (bandAlpha > 0.01) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.lineCap = 'round';
          c.lineJoin = 'round';
          c.strokeStyle = `rgba(146, 226, 255, ${(0.34 * bandAlpha).toFixed(3)})`;
          c.lineWidth = 14;
          c.stroke(edge);
          c.strokeStyle = `rgba(255, 232, 168, ${(0.62 * bandAlpha).toFixed(3)})`;
          c.lineWidth = 3.2;
          c.stroke(edge);
          c.restore();
        }
      }
    }

    function drawOverlay() {
      fx.clearRect(0, 0, w, h);
      fx.save();

      // 1. 日间侧：清爽激流水雾微粒（极克制，仅在右上瀑布区轻柔飘动）
      const dayAmt = 1 - smoothstep(0.18, 0.82, progress);
      if (dayAmt > 0.02) {
        for (const s of daySpray) {
          const x = ((s.x + s.vx * time) % 1 + 1) % 1 * w;
          const y = ((s.y + s.vy * time) % 0.72) * h;
          const a = dayAmt * (0.045 + 0.03 * Math.sin(time * 1.4 + s.ph));
          const g = fx.createRadialGradient(x, y, 0, x, y, s.r);
          g.addColorStop(0, `rgba(235, 250, 255, ${a.toFixed(3)})`);
          g.addColorStop(1, 'rgba(235, 250, 255, 0)');
          fx.fillStyle = g;
          fx.beginPath();
          fx.arc(x, y, s.r, 0, TAU);
          fx.fill();
        }
      }

      // 2. 星河瀑布侧：向下倾泻的细密银蓝/暖金星光水丝 + 微光飞沫粒子
      const starAmt = smoothstep(0.14, 0.72, progress);
      if (starAmt > 0.01) {
        fx.globalCompositeOperation = 'lighter';
        for (const f of filaments) {
          const yn = (f.y + time * f.vy) % 1.08 - 0.06;
          const x = (f.x + Math.sin(yn * 9 + f.ph + time * 1.2) * 0.012) * w;
          // 仅在右侧已滑开的星河瀑布区域内显影
          if (x < riftPx(clamp(yn, 0, 1)) - 8) continue;
          const y0 = yn * h;
          const y1 = y0 + f.len * h;
          const edgeFade = smoothstep(0.45, 0.64, f.x) * Math.sin(clamp(yn, 0, 1) * Math.PI);
          const a = starAmt * edgeFade * (0.28 + 0.34 * Math.sin(time * 3.4 + f.ph));
          if (a <= 0.015) continue;
          const g = fx.createLinearGradient(x, y0, x - 3, y1);
          const rgb = f.gold ? '255, 230, 162' : '156, 224, 255';
          g.addColorStop(0, `rgba(${rgb}, 0)`);
          g.addColorStop(0.55, `rgba(${rgb}, ${a.toFixed(3)})`);
          g.addColorStop(1, `rgba(${rgb}, 0)`);
          fx.strokeStyle = g;
          fx.lineWidth = f.w;
          fx.beginPath();
          fx.moveTo(x, y0);
          fx.lineTo(x - 3.5, y1);
          fx.stroke();
        }

        for (const p of mistSparks) {
          const xn = ((p.x + p.vx * time + Math.sin(time * 1.5 + p.ph) * 0.012) % 1 + 1) % 1;
          const yn = (p.y + p.vy * time) % 1;
          const x = xn * w;
          if (x < riftPx(yn) - 6) continue;
          const y = yn * h;
          const tw = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(time * 4.2 + p.ph), 2);
          const a = starAmt * tw * smoothstep(0.32, 0.56, xn) * 0.62;
          if (a <= 0.02) continue;
          fx.fillStyle = p.gold
            ? `rgba(255, 232, 168, ${a.toFixed(3)})`
            : `rgba(176, 232, 255, ${a.toFixed(3)})`;
          fx.beginPath();
          fx.arc(x, y, p.r, 0, TAU);
          fx.fill();
        }
      }

      fx.restore();
    }

    function resize(width, height, ratio = window.devicePixelRatio || 1) {
      w = Math.max(1, width);
      h = Math.max(1, height);
      dpr = Math.max(0.5, Math.min(2, ratio));
      for (const c of [glCanvas, fxCanvas]) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
        c.style.width = `${w}px`;
        c.style.height = `${h}px`;
      }
      if (base2d) base2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      fx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (gpu) gpu.gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    }

    function update(dt, t) {
      if (dead) return;
      dt = clamp(dt > 1 ? dt / 1000 : dt, 0, 0.06);
      time = Number.isFinite(t) ? t : time + dt;
      for (let i = 0; i < 4; i++) {
        velocity += ((target - progress) * 140 - velocity * 19) * (dt / 4);
        progress = clamp(progress + velocity * (dt / 4), 0, 1);
      }
      energy = lerp(energy, clamp(0.16 + Math.abs(velocity) * 0.8 + progress * 0.25, 0.14, 1), 1 - Math.exp(-dt * 8));
      if ((reportTimer -= dt) <= 0) {
        reportTimer = 0.08;
        onTelemetry?.(getState());
      }
    }

    function render() {
      if (dead) return;
      if (gpu) {
        try {
          drawGL();
        } catch (_e) {
          gpu.destroy();
          gpu = null;
          base2d = glCanvas.getContext('2d');
          if (base2d) base2d.setTransform(dpr, 0, 0, dpr, 0, 0);
          draw2D();
        }
      } else {
        draw2D();
      }
      drawOverlay();
    }

    function setParam(k, v) {
      if ((k === 'progress' || k === 'tear') && Number.isFinite(+v)) {
        target = clamp(+v, 0, 1);
      }
    }

    function trigger(action) {
      if (action === 'fullWipe' || action === 'starfall') target = 1;
      else if (action === 'reFog' || action === 'reset' || action === 'rapids') target = 0;
      else return;
      onAction?.(action);
    }

    function getState() {
      return {
        progress,
        energy,
        statusText: progress > 0.6 ? '星河瀑布' : '激流瀑布',
        renderBackend: gpu ? 'webgl2' : 'canvas2d',
      };
    }

    function destroy() {
      if (dead) return;
      dead = true;
      for (const [k, fn] of Object.entries(evs)) fxCanvas.removeEventListener(k, fn);
      if (gpu) gpu.destroy();
      stage.destroy();
    }

    resize(container.clientWidth || 1, container.clientHeight || 1, window.devicePixelRatio || 1);
    return { resize, update, render, setParam, trigger, getState, destroy };
  }

  window.__ERI_ENGINE_STARRY_WATERFALL__ = createStarryWaterfallEngine;
  window.__ERI_ENGINE_RAIN_WIPE__ = createStarryWaterfallEngine;
})();


/* ==================== engine3_cinema_burn.js ==================== */
(() => {
  'use strict';
  const S = window.EriFXShared;
  const { clamp, lerp, smoothstep } = S;
  const TAU = Math.PI * 2, N = 2400, STRIDE = 10;
  const FRAG = `#version 300 es
  precision highp float;
  uniform sampler2D uRawTex, uArtTex;
  uniform vec2 uSize, uLens, uOrigin;
  uniform float uRawAsp, uArtAsp, uTime, uRadius, uBurn, uFlash, uReveal;
  out vec4 fragColor;
  ${S.GLSL_NOISE}
  vec3 art(vec2 p) {
    return texture(uArtTex,coverUV(p,uSize.x/uSize.y,uArtAsp)).rgb;
  }
  void main() {
    vec2 uv=vec2(gl_FragCoord.x/uSize.x,1.-gl_FragCoord.y/uSize.y);
    vec2 scale=uSize/min(uSize.x,uSize.y);
    float frame=floor(uTime*24.);
    vec2 gate=vec2(hash21(vec2(frame,7.)),hash21(vec2(13.,frame)))-.5;
    vec2 rawUV=(uv-.5)*.993+.5+gate*vec2(.0017,.0023);
    vec3 raw=texture(uRawTex,coverUV(rawUV,uSize.x/uSize.y,uRawAsp)).rgb;
    vec2 d=(uv-uLens)*scale;
    float r=length(d)/uRadius;
    float bevel=smoothstep(.72,1.,r);
    vec2 lensUV=uLens+(uv-uLens)/1.08;
    vec2 split=(uv-uLens)*(.0015+.022*bevel*bevel);
    vec3 glass=vec3(art(lensUV+split).r,art(lensUV).g,art(lensUV-split).b);
    glass*=vec3(1.17,1.105,1.015)*(1.-.12*r*r);
    glass+=vec3(1.,.84,.57)*(.032+.095*bevel);
    float mask=1.-smoothstep(.985,1.005,r);
    vec3 col=mix(raw*.78,glass,mask*(1.-smoothstep(.0,.25,uBurn)));
    vec3 clean=art(uv);
    if(uBurn>0. && uReveal<1.) {
      vec2 p=(uv-uOrigin)*scale;
      float dist=length(p);
      float reach=length(max(uOrigin,1.-uOrigin)*scale)+.32;
      float front=reach*pow(min(uBurn,1.),1.42);
      float n=fbm(p*6.5+vec2(.23,-.39)*uTime);
      float bubbles=fbm(p*27.-uTime*.62);
      float edge=dist-front+(.19*(n-.5)+.055*(bubbles-.5))*smoothstep(0.,.12,uBurn);
      float heat=.72+.48*bubbles;
      float charred=1.-smoothstep(.025,.095,edge);
      col=mix(col,vec3(.085,.029,.012)*(.6+n),charred);
      col=mix(col,clean,1.-smoothstep(-.018,-.009,edge));
      col+=vec3(1.,.19,.014)*exp(-abs(edge-.009)*36.)*heat;
      col+=vec3(1.,.51,.065)*exp(-abs(edge)*102.)*heat;
      col+=vec3(1.,.93,.73)*(1.-smoothstep(.002,.012,abs(edge)))*1.65;
    }
    col=mix(col,clean,uReveal);
    fragColor=vec4(mix(col,vec3(1.,.985,.94),uFlash),1.);
  }`;

  function createCinemaLoupeBurnEngine({ container, scene, media, onTelemetry, onAction }) {
    const stage = S.createStagePair(container);
    const { glCanvas, fxCanvas } = stage;
    const c = fxCanvas.getContext('2d'), rand = Math.random;
    const particles = new Float32Array(N * STRIDE);
    const dust = Array.from({ length: 65 }, () => [rand(), rand(), rand(), rand() * TAU]);
    const lens = { x: .52, y: .42 }, origin = { ...lens }, anchor = { ...lens };
    let w = 1, h = 1, m = 1, dpr = 1, time = 0, age = 0, charge = 0;
    let phase = 'loupe', alt = false, pointer = null, floating = true, latched = false;
    let gpu = null, dead = false, burst = false, radius = .205, intensity = 1;
    const raw = () => alt ? media.rawAltImg : media.rawImg;
    const valid = img => !!(img && (img.naturalWidth || img.videoWidth || img.width));
    const aspect = img => (img.naturalWidth || img.videoWidth || img.width) /
      (img.naturalHeight || img.videoHeight || img.height);
    const fallback = () => {
      if (gpu) gpu.destroy();
      gpu = null;
      glCanvas.style.display = 'none';
    };
    try {
      if (location.protocol !== 'file:' && media.canUseWebGLTextures && media.rawOk && media.artOk)
        gpu = S.initQuadGL(glCanvas, FRAG);
      if (!gpu || gpu.uploadTex(raw(), 0) === false || gpu.uploadTex(media.artImg, 1) === false)
        fallback();
    } catch (_) { fallback(); }

    function resize(width, height, ratio = 1) {
      w = Math.max(1, width); h = Math.max(1, height); m = Math.min(w, h);
      dpr = Math.max(.5, ratio);
      for (const canvas of [glCanvas, fxCanvas]) {
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      }
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (gpu) gpu.gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    }
    function ignite() {
      if (phase === 'burning' || phase === 'exploded') return;
      if (phase !== 'charging') Object.assign(origin, lens);
      phase = 'burning'; age = charge = 0; latched = burst = false;
      onAction?.('burn', { x: origin.x, y: origin.y });
    }
    function start(p) {
      if (phase !== 'loupe') return;
      Object.assign(origin, p); phase = 'charging'; charge = 0; latched = false;
    }
    function release() {
      if (phase !== 'charging') return;
      if (charge >= .95) latched = true;
      else { phase = 'loupe'; charge = 0; }
    }
    function trigger(action) {
      if (dead) return;
      switch (action) {
        case 'burnHoldStart': start(lens); break;
        case 'burnHoldEnd': release(); break;
        case 'triggerBurn': ignite(); break;
        case 'reset':
          phase = 'loupe'; age = charge = 0; burst = latched = false;
          floating = true; pointer = null; lens.x = .52; lens.y = .42;
          particles.fill(0); break;
        case 'toggleRawAlt':
          if (!alt && !valid(media.rawAltImg)) break;
          alt = !alt;
          try { if (gpu && gpu.uploadTex(raw(), 0) === false) fallback(); }
          catch (_) { fallback(); }
          onAction?.('toggleRawAlt');
          onTelemetry?.(getState());
          break;
      }
    }
    const point = e => {
      const b = fxCanvas.getBoundingClientRect();
      return { x: clamp((e.clientX - b.left) / b.width, 0, 1),
        y: clamp((e.clientY - b.top) / b.height, 0, 1) };
    };
    function down(e) {
      if (pointer !== null || e.button !== 0 || phase !== 'loupe') return;
      pointer = e.pointerId; floating = false;
      fxCanvas.setPointerCapture(pointer);
      Object.assign(lens, point(e)); Object.assign(anchor, lens); start(lens);
    }
    function move(e) {
      if (pointer !== e.pointerId || phase !== 'charging' || latched) return;
      Object.assign(lens, point(e));
      if (Math.hypot((lens.x - anchor.x) * w, (lens.y - anchor.y) * h) > 7) {
        Object.assign(anchor, lens); Object.assign(origin, lens); charge = 0;
      }
    }
    function up(e) { if (e.pointerId === pointer) { pointer = null; release(); } }
    const events = { pointerdown: down, pointermove: move, pointerup: up,
      pointercancel: up, lostpointercapture: up };
    fxCanvas.style.touchAction = 'none';
    for (const [k, fn] of Object.entries(events)) fxCanvas.addEventListener(k, fn);

    function detonate() {
      burst = true;
      for (let i = 0; i < particles.length; i += STRIDE) {
        const a = rand() * TAU, type = i / STRIDE % 10;
        const v = type < 3 ? .08 + rand() * .48 : .22 + rand() ** 2 * 1.8;
        particles.set([origin.x * w / m, origin.y * h / m, Math.cos(a) * v,
          Math.sin(a) * v - .16, 0, type < 3 ? 3 + rand() * 4 : .45 + rand() * 2.3,
          .5 + rand() * 2.7, a, (rand() - .5) * 19, type], i);
      }
    }
    const burn = () => phase === 'exploded' ? 1 : clamp(age / 1.18, 0, 1);
    const flash = () => phase === 'burning' ? Math.exp(-(((age - 1.08) / .115) ** 2)) : 0;
    function getState() {
      return { phase, charge, progress: burn(), rawMode: alt ? 'P101' : 'P102',
        energy: clamp(charge * .7 + flash() + (burst ? Math.exp(-Math.max(0, age - 1.08)) : 0), 0, 1),
        statusText: ({ loupe: '35mm 光学放大镜 · 长按引燃', charging: '胶片蓄热中',
          burning: '胶片熔穿 · 核爆', exploded: '余烬 · S02' })[phase],
        renderBackend: gpu ? 'webgl2' : 'canvas2d' };
    }
    function update(dt, t) {
      if (dead) return;
      dt = Math.max(0, dt || 0); time = Number.isFinite(t) ? t : time + dt;
      if (floating && phase === 'loupe') {
        lens.x = .52 + .019 * Math.sin(time * .53); lens.y = .42 + .013 * Math.sin(time * .71);
      }
      if (phase === 'charging' && (charge = Math.min(1, charge + dt)) >= 1) ignite();
      if (phase === 'burning' || phase === 'exploded') {
        age += dt;
        if (!burst && age >= 1.035) detonate();
        if (age >= 1.42) phase = 'exploded';
      }
      const p = particles;
      if (burst) for (let i = 0; i < p.length; i += STRIDE) {
        if ((p[i + 4] += dt) >= p[i + 5]) continue;
        const snow = p[i + 9] < 3, drag = Math.exp(-dt * (snow ? 2.2 : 1.6));
        p[i + 2] = p[i + 2] * drag + (snow ? .036 * Math.sin(time * 2 + i) * dt : 0);
        p[i + 3] = p[i + 3] * drag + dt * (snow ? .12 : .53);
        p[i] += p[i + 2] * dt; p[i + 1] += p[i + 3] * dt; p[i + 7] += p[i + 8] * dt;
      }
      onTelemetry?.(getState());
    }
    function drawGL() {
      const { gl, prog, u } = gpu;
      gl.useProgram(prog);
      gl.uniform1i(u('uRawTex'), 0); gl.uniform1i(u('uArtTex'), 1);
      gl.uniform2f(u('uSize'), glCanvas.width, glCanvas.height);
      gl.uniform2f(u('uLens'), lens.x, lens.y); gl.uniform2f(u('uOrigin'), origin.x, origin.y);
      const values = { uRawAsp: aspect(raw()), uArtAsp: aspect(media.artImg), uTime: time,
        uRadius: radius, uBurn: burn(), uFlash: flash(), uReveal: smoothstep(1.1, 1.28, age) };
      for (const k in values) gl.uniform1f(u(k), values[k]);
      gpu.draw();
    }
    function arc(x, y, r, color, width, a = 0, b = TAU) {
      c.beginPath(); c.arc(x, y, r, a, b); c.strokeStyle = color; c.lineWidth = width; c.stroke();
    }
    function cover(img, tag) {
      if (valid(img)) S.drawCover(c, img, w, h);
      else S.drawPlaceholder(c, w, h, scene, tag);
    }
    function draw2D(x, y, r) {
      if (age >= 1.18) return cover(media.artImg, 'S02');
      const f = Math.floor(time * 24);
      c.save(); c.translate(w * (.5 + .0008 * Math.sin(f * 71)), h * (.5 + .0011 * Math.sin(f * 43)));
      c.scale(1.007, 1.007); c.translate(-w / 2, -h / 2); cover(raw(), alt ? 'P101' : 'P102'); c.restore();
      c.fillStyle = '#06040338'; c.fillRect(0, 0, w, h);
      c.save(); c.globalAlpha = 1 - smoothstep(0, .3, age);
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip();
      c.translate(x, y); c.scale(1.08, 1.08); c.translate(-x, -y); cover(media.artImg, 'S02');
      c.fillStyle = '#ffdc8420'; c.fillRect(0, 0, w, h); c.restore();
      if (!age) return;
      const ox = origin.x * w, oy = origin.y * h;
      const reach = Math.hypot(Math.max(ox, w - ox), Math.max(oy, h - oy)) + m * .22;
      const path = new Path2D();
      for (let j = 0; j < 64; j++) {
        const a = j * TAU / 64, n = S.fbm1(4 * Math.cos(a) + time * .6, 17) + S.fbm1(5 * Math.sin(a) - time, 39);
        const q = Math.max(0, reach * burn() ** 1.42 + n * .055 * m * smoothstep(0, .16, age));
        path.lineTo(ox + q * Math.cos(a), oy + q * Math.sin(a));
      }
      path.closePath(); c.save(); c.lineJoin = 'round';
      for (const [color, width] of [['#291107', .11], ['#873008', .065], ['#ff7408', .035], ['#fff8d5', .012]]) {
        c.strokeStyle = color; c.lineWidth = m * width; c.shadowColor = color; c.shadowBlur = width * m * dpr; c.stroke(path);
      }
      c.shadowBlur = 0; c.clip(path); cover(media.artImg, 'S02'); c.restore();
    }
    function optics(x, y, r) {
      c.save(); c.globalAlpha = 1 - smoothstep(0, .55, age);
      const beam = c.createLinearGradient(0, 0, w, h);
      beam.addColorStop(0, '#ffeabb35'); beam.addColorStop(1, '#ffeabb00');
      c.fillStyle = beam; c.beginPath(); c.moveTo(-w * .1, 0); c.lineTo(w * .17, 0);
      c.lineTo(w, h * .82); c.lineTo(w * .42, h); c.fill();
      c.fillStyle = '#ffe9ba88';
      for (const [a, b, z, k] of dust) {
        c.beginPath(); c.arc(((a + time * .009) % 1) * w + 8 * Math.sin(k + time),
          ((b + time * .015) % 1) * h, .35 + z * 1.1, 0, TAU); c.fill();
      }
      arc(x, y, r * 1.035, '#101113', r * .105);
      arc(x, y, r * 1.074, '#a88b57', r * .016);
      arc(x, y, r * 1.01, '#d2b47a', r * .012);
      arc(x, y, r * .99, '#ff664aaa', 2, -.9, 1.5);
      arc(x, y, r * .99, '#5ceaffaa', 2, 2.2, 4.5);
      arc(x, y, r * .94, '#fff7dc99', r * .018, 3.8, 5.05);
      c.translate(x, y); c.strokeStyle = '#dec493'; c.lineWidth = 1;
      for (let j = 0; j < 60; j++) {
        c.beginPath(); c.moveTo(r * 1.023, 0); c.lineTo(r * (j % 5 ? 1.038 : 1.059), 0); c.stroke(); c.rotate(TAU / 60);
      }
      c.restore();
      if (charge > 0.14) {
        c.save(); c.shadowColor = '#ff7800'; c.shadowBlur = 18 * dpr;
        arc(origin.x * w, origin.y * h, r * 1.12, '#fff0b0', 2 + charge * 4, -TAU / 4, TAU * (charge - .25)); c.restore();
      }
    }
    function debris() {
      const p = particles;
      c.save();
      for (let i = 0; i < p.length; i += STRIDE) {
        const life = 1 - p[i + 4] / p[i + 5], k = p[i + 9], s = p[i + 6] * m / 800;
        if (life <= 0) continue;
        c.globalAlpha = Math.min(1, life * 3) * intensity;
        c.fillStyle = k < 3 ? '#ffc862' : k < 5 ? '#291911' : k < 7 ? '#ff9233' : '#fff3c6';
        const a = k < 7 ? p[i + 7] : Math.atan2(p[i + 3], p[i + 2]);
        const co = Math.cos(a) * dpr, si = Math.sin(a) * dpr;
        c.setTransform(co, si, -si, co, p[i] * m * dpr, p[i + 1] * m * dpr);
        c.fillRect(-s, -s / 2, s * (k < 3 ? 1 : k < 7 ? 3 : 1 + life * 6), s);
        if (k === 5 || k === 6) {
          c.fillStyle = '#fff2ae'; c.fillRect(-s, -s / 2, 3 * s, .22 * s);
          c.fillStyle = '#512409'; c.fillRect(0, 0, .4 * s, .35 * s);
        }
      }
      c.restore();
    }
    function render() {
      if (dead) return;
      c.clearRect(0, 0, w, h);
      const x = lens.x * w, y = lens.y * h, r = radius * m;
      if (gpu) { try { drawGL(); } catch (_) { fallback(); } }
      if (!gpu) draw2D(x, y, r);
      if (age < .55) optics(x, y, r);
      if (burst && age < 8.1) debris();
      if (flash() > .001) {
        c.save(); c.globalAlpha = flash() * (gpu ? .55 : 1); c.fillStyle = '#fffdf6'; c.fillRect(0, 0, w, h); c.restore();
      }
    }
    function setParam(k, v) {
      if (!Number.isFinite(+v)) return;
      if (k === 'radius' || k === 'loupeRadius') radius = clamp(+v, .08, .42);
      if (k === 'intensity') intensity = clamp(+v, 0, 1);
    }
    function destroy() {
      if (dead) return;
      dead = true;
      for (const [k, fn] of Object.entries(events)) fxCanvas.removeEventListener(k, fn);
      gpu?.destroy(); stage.destroy();
    }
    resize(container.clientWidth, container.clientHeight, window.devicePixelRatio || 1);
    return { resize, update, render, setParam, trigger, getState, destroy };
  }
  window.__ERI_ENGINE_CINEMA_BURN__ = createCinemaLoupeBurnEngine;
})();

/* ==================== engine4_collage_stage_v3.js ==================== */
(() => {
  'use strict';

  const S = window.EriFXShared;
  const TAU = Math.PI * 2;
  const { sin, cos, exp, hypot, abs, min, max } = Math;
  const { clamp, lerp, smoothstep } = S;
  const fract = x => x - Math.floor(x);
  const rand = i => fract(sin(i * 127.1 + 311.7) * 43758.5453);
  const pulse = x => 0.5 + 0.5 * sin(x);
  const envelope = x => sin(Math.PI * clamp(x, 0, 1));

  const FRAG = `#version 300 es
    precision highp float;
    uniform sampler2D uRaw, uArt;
    uniform vec2 uSize;
    uniform float uRawAsp, uArtAsp, uTear, uDpr;
    out vec4 color;
    ${S.GLSL_NOISE}

    float edge(float y) {
      float grain = fbm(vec2(y * 19.0, 8.7)) - 0.5;
      float fiber = vnoise(vec2(y * 173.0, 3.1)) - 0.5;
      return mix(-0.24, 1.24, uTear) + (0.5 - y) * 0.29
           + grain * 0.052 + fiber * 0.009;
    }

    void main() {
      vec2 uv = vec2(gl_FragCoord.x / uSize.x, 1.0 - gl_FragCoord.y / uSize.y);
      vec3 raw = texture(uRaw, coverUV(uv, uSize.x / uSize.y, uRawAsp)).rgb;
      if (uTear <= 0.0) { color = vec4(raw, 1.0); return; }
      vec3 art = texture(uArt, coverUV(uv, uSize.x / uSize.y, uArtAsp)).rgb;
      if (uTear >= 1.0) { color = vec4(art, 1.0); return; }
      float d = (uv.x - edge(uv.y)) * uSize.x / uDpr;
      float fiber = hash21(floor(gl_FragCoord.xy / uDpr));
      float aa = max(0.55, fwidth(d) * 0.55);
      float shadow = exp(-abs(d - 3.0) / 6.5) * 0.21;
      vec3 base = mix(art, raw * (1.0 - shadow), smoothstep(-aa, aa, d));
      float outer = 1.0 - smoothstep(2.2, 3.4, abs(d + 0.5) + fiber);
      float inner = 1.0 - smoothstep(0.5, 1.4, abs(d + 1.8));
      vec3 paper = vec3(1.0, 0.986, 0.952) * (0.94 + fiber * 0.06);
      base = mix(base, paper, outer * 0.88);
      color = vec4(mix(base, vec3(1.0, 0.998, 0.981), inner * 0.92), 1.0);
    }`;

  function createCollageStageEngine({ container, scene, media, onTelemetry, onAction }) {
    const stage = S.createStagePair(container);
    const { glCanvas, fxCanvas } = stage;
    const ctx = fxCanvas.getContext('2d');
    const layer = document.createElement('canvas');
    const c = layer.getContext('2d');
    const preset = scene.fxPreset || scene.id;
    const raw = media.raw || media.rawImg || media.rawImage;
    const art = media.art || media.artImg || media.artImage;
    const aspect = img => (img.naturalWidth || img.width) / (img.naturalHeight || img.height);
    const gold = '#ffda91', ivory = '#fff6e2', amber = '#ffac58';
    let w = 1, h = 1, dpr = 1, time = 0, tear = 0.0, tearTarget = 0.0;
    let energy = 0, brush = 0, px = 0.5, py = 0.5, drag = null, telTimer = 0;
    let quad = null, renderBackend = 'canvas2d', dead = false;

    function fallback() {
      if (quad) quad.destroy();
      quad = null;
      renderBackend = 'canvas2d';
      stage.enableProceduralGlow(true);
    }

    if (location.protocol !== 'file:' && media.canUseWebGLTextures && media.rawOk && media.artOk) {
      try {
        quad = S.initQuadGL(glCanvas, FRAG);
        if (!quad || !raw || !art) throw new Error();
        const { gl, prog, u } = quad;
        gl.useProgram(prog);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        if (quad.uploadTex(raw, 0) === false || quad.uploadTex(art, 1) === false) throw new Error();
        if (gl.getError() !== gl.NO_ERROR) throw new Error();
        gl.uniform1i(u('uRaw'), 0);
        gl.uniform1i(u('uArt'), 1);
        gl.uniform1f(u('uRawAsp'), aspect(raw));
        gl.uniform1f(u('uArtAsp'), aspect(art));
        renderBackend = 'webgl2';
      } catch (_) { fallback(); }
    } else fallback();

    function resize(width, height, ratio = 1) {
      w = max(1, width);
      h = max(1, height);
      dpr = max(0.5, ratio);
      for (const canvas of [glCanvas, fxCanvas, layer]) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        if (canvas !== layer) {
          canvas.style.width = `${w}px`;
          canvas.style.height = `${h}px`;
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function photo(img, ok, tag) {
      if (ok && img) S.drawCover(ctx, img, w, h);
      else S.drawPlaceholder(ctx, w, h, scene, tag);
    }

    function paper() {
      stage.renderProceduralGlow(time, energy * 0.12, px, py);
      if (tear >= 1) return photo(art, media.artOk, 'art');
      photo(raw, media.rawOk, 'raw');
      if (tear <= 0) return;
      const edge = new Path2D(), cut = new Path2D();
      cut.moveTo(-8, -8);
      for (let i = 0; i < 64; i++) {
        const y = i / 63;
        const grain = (S.fbm1(y * 19, 83) - 0.5) * 0.044;
        const x = w * (lerp(-0.24, 1.24, tear) + (0.5 - y) * 0.29 + grain);
        const v = x + (rand(i + 71) - 0.5) * 3.6;
        if (i) edge.lineTo(v, y * h);
        else edge.moveTo(v, 0);
        cut.lineTo(v, y * h);
      }
      cut.lineTo(-8, h + 8);
      cut.closePath();
      ctx.save();
      ctx.clip(cut);
      photo(art, media.artOk, 'art');
      ctx.restore();
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(38,25,14,.32)';
      ctx.shadowBlur = 10 * dpr;
      ctx.shadowOffsetX = 3 * dpr;
      ctx.strokeStyle = '#eee7d9';
      ctx.lineWidth = 5.2;
      ctx.stroke(edge);
      ctx.shadowColor = 'transparent';
      ctx.translate(-1.4, 0);
      ctx.strokeStyle = '#fffdf7';
      ctx.lineWidth = 2.1;
      ctx.stroke(edge);
      ctx.restore();
    }

    function glow(x, y, rx, ry, color, alpha, angle = 0) {
      if (alpha <= 0 || rx <= 0 || ry <= 0) return;
      c.save();
      c.translate(x * w, y * h);
      c.rotate(angle);
      c.scale(rx, ry);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, color);
      g.addColorStop(1, `${color}00`);
      c.globalAlpha = clamp(alpha, 0, 1);
      c.fillStyle = g;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }

    function dust(x, y, r, color, a) {
      glow(x, y, r * 3.5, r * 3.5, color, a * 0.25);
      glow(x, y, r, r, color, a);
    }

    function line(points, color, width, alpha) {
      c.beginPath();
      points.forEach(([x, y], i) => i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h));
      c.strokeStyle = color;
      c.globalAlpha = alpha;
      c.lineWidth = width;
      c.stroke();
      c.globalAlpha = 1;
    }

    function veil(x, y, rx, ry) {
      c.save();
      c.globalCompositeOperation = 'destination-out';
      c.translate(x * w, y * h);
      c.scale(rx * w, ry * h);
      const g = c.createRadialGradient(0, 0, 0.72, 0, 0, 1);
      g.addColorStop(0, '#000');
      g.addColorStop(1, '#0000');
      c.fillStyle = g;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }

    function each(n, fn) {
      for (let i = 0; i < n; i++) fn(i, rand(i + 1), rand(i + 97), rand(i + 271));
    }

    const atmospheres = {
      S01B() {
        // 四格横条竖排（1->2->3->4 逐格点亮推进，第 4 格底边白马破框处泛起纸尘金光）
        const sweep = clamp((tear - 0.14) * 5.0, 0, 4);
        each(4, i => {
          const y = i * 0.25;
          const p = clamp(sweep - i, 0, 1), a = envelope(p);
          glow(0.5, y + 0.125, w * 0.48, h * 0.12, gold, a * 0.11);
          glow(p, y + 0.245, w * 0.18, 2.5, ivory, a * 0.44);
        });
        each(28, (i, a, b, z) => {
          const p = fract(b + time * (0.018 + z * 0.018));
          dust(0.16 + a * 0.68 + sin(time * 0.3 + i) * 0.012, 0.96 - p * 0.22,
            0.8 + z, gold, envelope(p) * 0.52 * smoothstep(2.6, 3.8, sweep));
        });
      },

      S03() {
        each(74, (i, a, b, z) => {
          const y = 0.56 + b * 0.38, x = a + sin(time * 0.23 + i) * 0.012;
          if (x > 0.3 && x < 0.72 && y < 0.71) return;
          glow(x, y, 4 + z * 24, 0.5 + z, gold, 0.32 * pulse(time * 0.8 + i * 7));
        });
        each(10, (i, a, b, z) => {
          glow(fract(a + time * 0.006), 0.64 + b * 0.16, w * (0.12 + z * 0.17),
            7 + z * 15, '#ffe9ce', 0.047, sin(i) * 0.04);
        });
        veil(0.51, 0.46, 0.31, 0.35);
      },

      S05() {
        const dx = 0.8373 * w, len = hypot(dx, h), nx = -h / len, ny = dx / len;
        const axis = [[0.0818, 0], [0.9191, 1]], breath = pulse(time * 0.62);
        const g = c.createLinearGradient(w * 0.0818 - nx * 6, -ny * 6, w * 0.0818 + nx * 6, ny * 6);
        g.addColorStop(0, '#fff8e500');
        g.addColorStop(0.5, '#fff8e5');
        g.addColorStop(1, '#fff8e500');
        line(axis, g, 12, 0.09 + breath * 0.06);
        line(axis, ivory, 0.85, 0.39 + breath * 0.15);
        each(22, (i, a, b, z) => {
          const p = 0.08 + a * 0.84 + sin(time * 0.14 + i) * 0.012;
          const d = (0.012 + b * 0.087) * min(w, h) + sin(time * 0.3 + i) * 2;
          for (const s of [-1, 1]) dust(0.0818 + p * 0.8373 + s * nx * d / w,
            p + s * ny * d / h, 0.9 + z * 0.8, s > 0 ? gold : '#c6ceff', 0.32 + 0.16 * breath);
        });
      },

      S06() {
        each(35, (i, a, b, z) => {
          const p = fract(a + time * 0.014), s = i % 2 ? 1 : -1;
          const x = 0.5 + s * p * (0.28 + b * 0.21), y = 0.64 - p * (0.38 + z * 0.24);
          if (i >= 7) return dust(x, y, 1 + z, '#ead3ae', envelope(p) * 0.44);
          c.save();
          c.translate(x * w, y * h);
          c.scale(s * (0.6 + z), 0.6 + z);
          c.rotate(-0.28 + sin(time * 0.4 + i) * 0.12);
          c.globalAlpha = envelope(p) * 0.38;
          c.fillStyle = '#fffdfa';
          c.beginPath();
          c.moveTo(-10, -5);
          c.quadraticCurveTo(-3, -4, 0, 0);
          c.quadraticCurveTo(4, -8, 10, -7);
          c.lineTo(3, 1);
          c.lineTo(-3, 3);
          c.closePath();
          c.fill();
          c.restore();
        });
        for (const x of [0.28, 0.72]) veil(x, 0.52, 0.2, 0.25);
      },

      S07() {
        each(30, (i, a, b, z) => {
          const tier = i % 3, x = a * w, y = (0.08 + b * 0.4) * h;
          c.save();
          c.shadowColor = amber;
          c.shadowBlur = 9 * dpr;
          c.fillStyle = amber;
          c.globalAlpha = 0.035 + 0.105 * pulse(time * 0.49 - tier * TAU / 3);
          c.fillRect(x, y, 3 + z * 8, 5 + z * 10);
          c.restore();
        });
        each(3, i => {
          const path = Array.from({ length: 49 }, (_, k) => {
            const p = k / 48;
            return [0.5 + (i - 1) * 0.043 + sin(7 * p + time * 0.32 + i) * (0.018 + p * 0.12), 0.78 - p * 0.64];
          });
          line(path, amber, 0.55, 0.24);
          const [x, y] = path[Math.floor(fract(time * 0.045 + i / 3) * 48)];
          dust(x, y, 2, gold, 0.6);
        });
        veil(0.5, 0.42, 0.24, 0.27);
      },

      S08A() {
        each(32, (i, a, b, z) => {
          const x = a * 0.18 + sin(time * 0.19 + i) * 0.025;
          glow(i % 2 ? x : 1 - x, b, 12 + z * 32, 10 + z * 23, amber, 0.11 * pulse(time * 0.36 + i));
        });
        each(16, (i, a, b, z) => {
          const x = fract(a + time * 0.019) * 0.39, y = b * 0.32;
          line([[x, y], [x + 0.045, y - 0.018], [x + 0.09, y - 0.029]], gold, 0.48, 0.07 + z * 0.1);
        });
      },

      S08B() {
        each(28, (i, a, b, z) => {
          const p = fract(b + time * (0.014 + z * 0.014)), drift = sin(time * 0.39 + i) * 0.023;
          const x = i % 3 === 0 ? a : (i % 2 ? a * 0.18 : 1 - a * 0.18);
          const y = i % 3 === 0 ? p * 0.23 : p;
          glow(x + drift, y, 3 + z * 4, 1.6 + z * 2, '#ffd9e0', envelope(p) * 0.51, i + time * 0.32);
        });
      },

      S08C() {
        each(38, (i, a, b, z) => {
          const p = fract(b + time * 0.034);
          dust(0.69 + a * 0.28 + sin(i + time * 0.26) * 0.026, 0.97 - p * 0.57, 1 + z, amber, envelope(p) * 0.39);
        });
        each(18, (i, a, b, z) => {
          const p = fract(b + time * 0.009), x = a + sin(i + time * 0.2) * 0.012, y = 0.38 - p * 0.34;
          glow(x, y, 8 + z * 7, 10 + z * 8, amber, 0.15 * envelope(p));
          glow(x, y, 2 + z * 2, 3 + z * 3, gold, 0.67 * envelope(p));
        });
      },

      S09() {
        each(46, (i, a, b, z) => {
          const p = fract(a + time * 0.018);
          dust(p, 0.32 + p * 0.36 + (b - 0.5) * 0.26, 0.9 + z, ivory, 0.33 * envelope(p));
        });
        for (const y of [0.48, 0.56]) {
          const path = Array.from({ length: 81 }, (_, i) => {
            const x = i / 80, d = x - px;
            return [x, y + 0.012 * sin(x * 10 + time * 0.48 + y * 38) + brush * 0.024 * exp(-d * d * 60) * sin(d * 39 - time * 4)];
          });
          line(path, '#e63c50', 3, 0.055);
          line(path, '#e74a58', 0.72, 0.29 + pulse(time * 0.7) * 0.12);
        }
      },

      S10() {
        each(72, (i, a, b, z) => {
          const x = a + 0.012 * sin(time * 0.28 + i), y = fract(b - time * (0.006 + z * 0.012));
          if (x > 0.2 && x < 0.8 && y > 0.16 && y < 0.84) return;
          dust(x, y, 0.7 + z * 1.5, gold, 0.15 + pulse(time * 0.67 + i) * 0.25);
        });
        const a = 0.11 + pulse(time * 0.42) * 0.05;
        for (const x of [0, 1]) glow(x, 0.5, w * 0.2, h * 0.85, amber, a);
        for (const y of [0, 1]) glow(0.5, y, w * 0.8, h * 0.15, amber, a);
      }
    };

    function render() {
      if (dead) return;
      ctx.clearRect(0, 0, w, h);
      if (quad && quad.gl.isContextLost()) fallback();
      if (quad) {
        const { gl, prog, u } = quad;
        gl.useProgram(prog);
        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
        gl.uniform2f(u('uSize'), glCanvas.width, glCanvas.height);
        gl.uniform1f(u('uTear'), tear);
        gl.uniform1f(u('uDpr'), dpr);
        quad.draw();
      } else paper();
      const reveal = smoothstep(0.14, 0.72, tear);
      if (!reveal || !atmospheres[preset]) return;
      c.clearRect(0, 0, w, h);
      c.lineCap = 'round';
      atmospheres[preset]();
      ctx.save();
      ctx.globalAlpha = reveal * (0.86 + energy * 0.14);
      ctx.drawImage(layer, 0, 0, w, h);
      ctx.restore();
    }

    function update(dt, t) {
      const step = clamp(dt, 0, 0.1);
      time = Number.isFinite(t) ? t : time + step;
      tear = lerp(tear, tearTarget, 1 - exp(-step * (drag ? 15 : 4.6)));
      if (abs(tearTarget - tear) < 0.00015) tear = tearTarget;
      energy *= exp(-step * 2.1);
      brush *= exp(-step * 2.8);
      if ((telTimer -= step) <= 0) {
        telTimer = 0.08;
        if (onTelemetry) onTelemetry(getState());
      }
    }

    function setParam(k, v) {
      if (k === 'progress' && Number.isFinite(+v)) tearTarget = clamp(+v, 0, 1);
    }

    function trigger(name) {
      if (name === 'reset') tearTarget = 0;
      else if (name === 'reveal') tearTarget = 1;
      else if (name === 'burst') energy = 1;
      else return;
      if (onAction) onAction(name);
    }

    function pointer(e) {
      const r = fxCanvas.getBoundingClientRect();
      px = clamp((e.clientX - r.left) / max(1, r.width), 0, 1);
      py = clamp((e.clientY - r.top) / max(1, r.height), 0, 1);
      if (e.type === 'pointerdown') {
        if (drag || e.button !== 0) return;
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: tearTarget, moved: false };
        fxCanvas.setPointerCapture(e.pointerId);
        return;
      }
      if (preset === 'S09' && abs(py - 0.52) < 0.11) brush = 1;
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (hypot(dx, dy) >= 9) drag.moved = true;
      if (drag.moved) setParam('progress', drag.start + dx / max(1, r.width) + 0.29 * dy / max(1, r.height));
      if (e.type === 'pointermove') return;
      if (e.type === 'pointerup' && !drag.moved) trigger(tearTarget < 0.3 ? 'reveal' : 'burst');
      drag = null;
      if (fxCanvas.hasPointerCapture(e.pointerId)) fxCanvas.releasePointerCapture(e.pointerId);
      if (onTelemetry) onTelemetry(getState());
    }

    const events = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'];
    fxCanvas.style.touchAction = 'none';
    events.forEach(type => fxCanvas.addEventListener(type, pointer));
    const getState = () => ({ progress: tear, energy, renderBackend });

    function destroy() {
      if (dead) return;
      dead = true;
      events.forEach(type => fxCanvas.removeEventListener(type, pointer));
      if (quad) quad.destroy();
      layer.width = layer.height = 0;
      stage.destroy();
    }

    resize(container.clientWidth, container.clientHeight, window.devicePixelRatio || 1);
    return { resize, update, render, setParam, trigger, getState, destroy };
  }

  window.__ERI_ENGINE_COLLAGE_STAGE__ = createCollageStageEngine;
})();

/* ==================== chongqing_starmap.js ==================== */
(() => {
  'use strict';

  const LANDMARKS = [
    { id: 'guanyinqiao', name: '观音桥', date: '2024.01.20', note: '北仓文创街区 · 故事开始的第一格', lat: 29.58315, lon: 106.53175, count: 4, sceneId: 'S01A' },
    { id: 'sunac',       name: '融创文旅城', date: '2024.04.25 · 06.22', note: '红校服木马与两趟激流勇进', lat: 29.63405, lon: 106.35728, count: 8, sceneId: 'S01A' },
    { id: 'huaxuan',     name: '华轩路', date: '2024.06 — 2026.12', note: '同一条街走了九百一十天', lat: 29.53776, lon: 106.48612, count: 4, sceneId: 'S07' },
    { id: 'huxi',        name: '虎溪', date: '2026.05.03', note: '景阳路傍晚林荫道与晚风', lat: 29.61039, lon: 106.31014, count: 12, sceneId: 'S08A' },
    { id: 'dashiba',     name: '大石坝', date: '2026.06.10', note: '影院熄灯的那一秒', lat: 29.57348, lon: 106.49346, count: 12, sceneId: 'S02' },
    { id: 'caiyun',      name: '彩云湖', date: '2026.09.25', note: '傍晚长廊与风里的浪声', lat: 29.51386, lon: 106.48344, count: 8, sceneId: 'S03' },
    { id: 'weststation', name: '重庆西站', date: '2026.09.25', note: '山城夜色里的出发与归途', lat: 29.50267, lon: 106.43538, count: 1, sceneId: 'S10' },
    { id: 'times',       name: '龙湖时代天街', date: '2025.08 — 2026.11', note: '去过六十一次的白柱长廊', lat: 29.53850, lon: 106.50817, count: 61, sceneId: 'S05' },
  ];

  const RIVERS = [
    [[106.395, 29.655], [106.440, 29.605], [106.456, 29.582],
      [106.495, 29.566], [106.542, 29.566], [106.588, 29.566]],
    [[106.495, 29.475], [106.525, 29.508], [106.555, 29.545],
      [106.588, 29.566], [106.615, 29.610]],
  ];

  const OFFSETS = {
    guanyinqiao: [10, -12], sunac: [11, 0], huaxuan: [-11, -10],
    huxi: [0, 17], dashiba: [-11, -12], caiyun: [11, 13],
    weststation: [-11, 14], times: [12, 0],
  };

  const TAU = Math.PI * 2;
  const RAD = Math.PI / 180;
  const GOLD = '#f5dfa8';
  const DARK = '#0B0B0D';
  const FONT = '11px "Noto Serif SC", serif';
  const mercator = lat => Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2));

  function createChongqingStarMap({ canvas, onSelectLandmark } = {}) {
    const ctx = canvas && canvas.getContext('2d');
    if (!ctx) throw new TypeError('A Canvas 2D context is required.');

    let width = 0, height = 0, scale = 1, ox = 0, oy = 0;
    let activeId = null, selectedAt = -Infinity, frame = 0;
    let running = false, destroyed = false, elapsed = 0, previous = 0;
    let points = [], trail = [], rivers = [], labels = [], distance = 0;
    const originalCursor = canvas.style.cursor;
    const north = mercator(29.66), south = mercator(29.47);
    const span = (106.60 - 106.28) * RAD;
    let seed = 20240120;
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);

    const dust = Array.from({ length: 75 }, () => ({
      x: random(), y: random(), r: 0.28 + random() * 0.65,
      phase: random() * TAU, speed: 0.35 + random() * 0.75,
    }));

    function project(lon, lat) {
      return {
        x: ox + (lon - 106.28) * RAD * scale,
        y: oy + (north - mercator(lat)) * scale,
      };
    }

    function circle(x, y, radius, color, stroke = 0) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      if (stroke) {
        ctx.strokeStyle = color;
        ctx.lineWidth = stroke;
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.fill();
      }
    }

    function glow(x, y, radius, opacity) {
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(245,223,168,${opacity})`);
      gradient.addColorStop(0.35, `rgba(232,190,114,${opacity * 0.38})`);
      gradient.addColorStop(1, 'rgba(232,190,114,0)');
      circle(x, y, radius, gradient);
    }

    function riverPath(coords) {
      const p = coords.map(pair => project(...pair));
      const path = new Path2D();
      path.moveTo(p[0].x, p[0].y);
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c;
        path.bezierCurveTo(
          b.x + (c.x - a.x) / 6, b.y + (c.y - a.y) / 6,
          c.x - (d.x - b.x) / 6, c.y - (d.y - b.y) / 6, c.x, c.y
        );
      }
      return path;
    }

    function layoutLabels() {
      ctx.font = FONT;
      const occupied = points.map(({ x, y }) => [x - 7, y - 7, x + 7, y + 7]);
      return points.map(({ x, y, landmark }) => {
        const [dx, dy] = OFFSETS[landmark.id];
        const w = ctx.measureText(landmark.name).width;
        const options = [[dx, dy], [dx, -dy], [-dx, dy], [-dx, -dy],
          [0, -18], [0, 18], [12, 0], [-12, 0], [0, 30], [0, -30]];
        let best, score = Infinity;
        for (const [u, v] of options) {
          const left = Math.max(6, Math.min(width - w - 6, x + u - (u < 0 ? w : u ? 0 : w / 2)));
          const cy = Math.max(10, Math.min(height - 10, y + v));
          const box = [left - 2, cy - 7, left + w + 2, cy + 7];
          const collisions = occupied.filter(([l, t, r, b]) =>
            box[0] < r && box[2] > l && box[1] < b && box[3] > t).length;
          if (collisions < score) {
            best = { x: left, y: cy, box, landmark };
            score = collisions;
          }
          if (!score) break;
        }
        occupied.push(best.box);
        return best;
      });
    }

    function resize() {
      if (destroyed) return;
      width = canvas.clientWidth || 340;
      height = canvas.clientHeight || 380;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      if (canvas.clientWidth !== width) canvas.style.width = `${width}px`;
      if (canvas.clientHeight !== height) canvas.style.height = `${height}px`;
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      scale = Math.min(width * 0.76 / span, height * 0.76 / (north - south));
      ox = (width - span * scale) / 2;
      oy = (height - (north - south) * scale) / 2;
      points = LANDMARKS.map(landmark => ({ ...project(landmark.lon, landmark.lat), landmark }));
      trail = [0, 1, 2, 7, 3, 4, 5, 6].map(i => points[i]);
      distance = 0;
      trail.forEach((p, i) => {
        const q = trail[i - 1];
        if (q) distance += Math.hypot(p.x - q.x, p.y - q.y);
        p.travel = distance;
      });
      rivers = RIVERS.map(riverPath);
      labels = layoutLabels();
      draw();
    }

    function background(t) {
      ctx.fillStyle = DARK;
      ctx.fillRect(0, 0, width, height);
      for (const s of dust) {
        const alpha = 0.17 + 0.09 * Math.sin(t * s.speed + s.phase);
        circle(s.x * width, s.y * height, s.r, `rgba(219,226,239,${alpha})`);
      }
      ctx.beginPath();
      for (let i = 1; i < 10; i++) {
        const x = width * i / 10, y = height * i / 10;
        ctx.moveTo(x, 12); ctx.lineTo(x, 17);
        ctx.moveTo(x, height - 12); ctx.lineTo(x, height - 17);
        ctx.moveTo(12, y); ctx.lineTo(17, y);
        ctx.moveTo(width - 12, y); ctx.lineTo(width - 17, y);
      }
      ctx.strokeStyle = 'rgba(187,201,221,0.13)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.font = '9px serif';
      ctx.fillStyle = 'rgba(195,207,222,0.30)';
      ctx.fillText("29°33'N · 106°29'E", 23, height - 26);
      ctx.fillText('N', width - 29, 27);
    }

    function drawRivers() {
      for (const [color, weight] of [['rgba(130,178,224,0.14)', 6], ['rgba(176,210,240,0.24)', 1]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = weight;
        rivers.forEach(path => ctx.stroke(path));
      }
      ctx.font = '9px "Noto Serif SC", serif';
      ctx.fillStyle = 'rgba(162,193,221,0.46)';
      const a = project(106.442, 29.608), b = project(106.548, 29.525);
      ctx.fillText('嘉陵江', a.x + 8, a.y - 3);
      ctx.fillText('长江', b.x + 7, b.y + 9);
    }

    function drawTrail(t) {
      ctx.beginPath();
      trail.forEach(({ x, y }, i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.setLineDash([3, 5]);
      ctx.lineWidth = 0.85;
      ctx.strokeStyle = 'rgba(223,192,141,0.22)';
      ctx.stroke();
      ctx.setLineDash([]);
      const travel = (t / 24 % 1) * distance;
      const i = trail.findIndex((p, j) => j && p.travel >= travel);
      if (i < 1) return;
      const a = trail[i - 1], b = trail[i];
      const f = (travel - a.travel) / (b.travel - a.travel);
      const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
      glow(x, y, 10, 0.38);
      circle(x, y, 1.35, GOLD);
    }

    function drawStar({ x, y, landmark }, t) {
      const active = landmark.id === activeId;
      const breath = (1 + Math.sin(t * 1.8)) / 2;
      const r = 1.35 + Math.log2(landmark.count + 2) * 0.34;
      glow(x, y, r * 5.5, active ? 0.65 : 0.32);
      if (active) {
        const pulse = Math.min(1, (t - selectedAt) / 1.2);
        circle(x, y, r + 6 + breath * 2, 'rgba(245,223,168,0.48)', 0.8);
        circle(x, y, r + 10 + breath * 3, 'rgba(245,223,168,0.18)', 0.65);
        circle(x, y, 8 + pulse * 19, `rgba(245,223,168,${0.6 * (1 - pulse)})`, 1);
      }
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const angle = i * TAU / 8, length = r * (i % 2 ? 0.6 : 2.65);
        ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
      }
      ctx.fillStyle = 'rgba(245,223,168,0.68)';
      ctx.fill();
      circle(x, y, r, GOLD);
      circle(x, y, r * 0.45, '#fff7df');
    }

    function draw() {
      ctx.lineCap = 'round';
      ctx.textBaseline = 'middle';
      background(elapsed);
      drawRivers();
      drawTrail(elapsed);
      points.forEach(p => drawStar(p, elapsed));
      ctx.font = FONT;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(11,11,13,0.88)';
      for (const { x, y, landmark } of labels) {
        ctx.fillStyle = landmark.id === activeId ? GOLD : 'rgba(230,220,201,0.83)';
        ctx.strokeText(landmark.name, x, y);
        ctx.fillText(landmark.name, x, y);
      }
    }

    function nearest(event) {
      const rect = canvas.getBoundingClientRect();
      const x = (event.clientX - rect.left) * width / rect.width;
      const y = (event.clientY - rect.top) * height / rect.height;
      let hit = null, radius = 26;
      for (const p of points) {
        const d = Math.hypot(x - p.x, y - p.y);
        if (d <= radius) { hit = p.landmark; radius = d; }
      }
      return hit;
    }

    function setActiveId(id) {
      if (destroyed) return;
      activeId = LANDMARKS.some(p => p.id === id) ? id : null;
      selectedAt = elapsed;
      draw();
    }

    function select(event) {
      const hit = nearest(event);
      if (!hit) return;
      setActiveId(hit.id);
      if (typeof onSelectLandmark === 'function') onSelectLandmark(hit);
    }

    function hover(event) { canvas.style.cursor = nearest(event) ? 'pointer' : originalCursor; }
    function tick(now) {
      if (!running) return;
      elapsed += Math.min(0.1, (now - previous) / 1000);
      previous = now;
      draw();
      frame = requestAnimationFrame(tick);
    }

    function start() {
      if (running || destroyed) return;
      running = true;
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(frame);
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      stop();
      canvas.removeEventListener('click', select);
      canvas.removeEventListener('pointermove', hover);
      window.removeEventListener('resize', resize);
      canvas.style.cursor = originalCursor;
    }

    canvas.addEventListener('click', select);
    canvas.addEventListener('pointermove', hover);
    window.addEventListener('resize', resize);
    resize();
    start();
    return { resize, setActiveId, start, stop, destroy, landmarks: LANDMARKS };
  }

  window.EriChongqingStarMap = createChongqingStarMap;
})();

/* ==================== fx_dispatcher_footer.js ==================== */
/* ============================================================================
 * 统一引擎调度注册表 (window.EriFXEngines)
 * 在 file:// 降级为 Canvas2D 时自动激活纯程序化无纹理 WebGL2 氛围光效叠加层。
 * ============================================================================ */
(() => {
  "use strict";

  const S = window.EriFXShared;

  function wrapWithProceduralGlow(engineType, opts, instance) {
    // 若运行于非 WebGL2 纹理模式（如 file:// 双击直开），额外挂载一层无纹理 WebGL2 氛围光效
    let glowCanvas = null;
    let glowLayer = null;
    let lastT = 0;

    const st = typeof instance.getState === "function" ? instance.getState() : {};
    const isFallback2D = String(st.renderBackend || "").toLowerCase() !== "webgl2";

    if (isFallback2D && engineType !== "collage-stage" && opts.container) {
      glowCanvas = document.createElement("canvas");
      glowCanvas.style.cssText =
        "position:absolute;inset:0;width:100%;height:100%;z-index:5;pointer-events:none;mix-blend-mode:screen;";
      opts.container.appendChild(glowCanvas);
      glowLayer = S.createProceduralGlowLayer(glowCanvas);
      if (!glowLayer && glowCanvas.parentNode) {
        glowCanvas.parentNode.removeChild(glowCanvas);
        glowCanvas = null;
      }
    }

    const origResize = instance.resize;
    const origUpdate = instance.update;
    const origRender = instance.render;
    const origDestroy = instance.destroy;

    instance.resize = (w, h, dpr) => {
      origResize(w, h, dpr);
      if (glowCanvas) {
        const ratio = Math.max(0.5, Math.min(2, dpr || window.devicePixelRatio || 1));
        glowCanvas.width = Math.round(Math.max(1, w) * ratio);
        glowCanvas.height = Math.round(Math.max(1, h) * ratio);
      }
    };

    instance.update = (dt, t) => {
      lastT = Number.isFinite(t) ? t : lastT + (dt || 0.016);
      origUpdate(dt, t);
    };

    instance.render = () => {
      origRender();
      if (glowLayer) {
        const cur = typeof instance.getState === "function" ? instance.getState() : {};
        const p = typeof cur.progress === "number" ? cur.progress : 0.4;
        if (engineType === "torn-carousel") {
          glowLayer.render(lastT, p * 0.56, 0.5, 0.26, [1.0, 0.84, 0.52], [0.55, 0.94, 0.82]);
        } else if (engineType === "starry-waterfall" || engineType === "rain-wipe") {
          glowLayer.render(lastT, p * 0.52, 0.74, 0.28, [0.64, 0.88, 1.0], [1.0, 0.88, 0.62]);
        } else if (engineType === "cinema-loupe-burn") {
          const e = typeof cur.energy === "number" ? cur.energy : 0.0;
          glowLayer.render(lastT, e * 0.65, 0.52, 0.42, [1.0, 0.72, 0.34], [0.96, 0.90, 0.72]);
        }
      }
    };

    instance.destroy = () => {
      if (glowLayer) {
        try { glowLayer.destroy(); } catch (_e) {}
        glowLayer = null;
      }
      if (glowCanvas && glowCanvas.parentNode) {
        glowCanvas.parentNode.removeChild(glowCanvas);
        glowCanvas = null;
      }
      origDestroy();
    };

    return instance;
  }

  function create(engineType, opts) {
    const registry = {
      "torn-carousel": window.__ERI_ENGINE_TORN_CAROUSEL__,
      "starry-waterfall": window.__ERI_ENGINE_STARRY_WATERFALL__,
      "rain-wipe": window.__ERI_ENGINE_STARRY_WATERFALL__,
      "cinema-loupe-burn": window.__ERI_ENGINE_CINEMA_BURN__,
      "collage-stage": window.__ERI_ENGINE_COLLAGE_STAGE__,
    };
    const factory = registry[engineType] || registry["collage-stage"];
    const instance = factory(opts);
    return wrapWithProceduralGlow(engineType, opts, instance);
  }

  window.EriFXEngines = {
    create,
    loadSceneMedia: S.loadSceneMedia,
    shared: S,
  };
})();


