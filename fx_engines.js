// ==========================================================================
// SHARED HEADER
// ==========================================================================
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

// ==========================================================================
// ENGINE 1: torn-carousel (Codex gpt-6.3-astra)
// ==========================================================================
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

// ==========================================================================
// ENGINE 2: starry-waterfall (Day Rapids -> Starry Waterfall Swipe)
// ==========================================================================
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

// ==========================================================================
// ENGINE 3: cinema-loupe-burn (Codex gpt-6.3-astra)
// ==========================================================================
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

// ==========================================================================
// ENGINE 4: collage-stage (FBM WebGL2 + 10 Scene FX)
// ==========================================================================
(() => {
  'use strict';
  const S = window.EriFXShared;
  const { clamp, lerp, smoothstep, fbm1 } = S;
  const TAU = Math.PI * 2;

  const FRAG = `#version 300 es
  precision highp float;
  uniform sampler2D uRawTex, uArtTex;
  uniform vec2 uSize, uLens;
  uniform float uRawAsp, uArtAsp, uTear, uTime, uMode, uRadius;
  out vec4 fragColor;
  ${S.GLSL_NOISE}
  float seamX(float y) {
    float n = fbm(vec2(y * 5.0, 11.4)) - 0.5;
    n += 0.30 * (fbm(vec2(y * 28.0, 3.9)) - 0.5);
    n += 0.10 * (fbm(vec2(y * 140.0, 29.1)) - 0.5);
    return mix(-0.18, 1.18, uTear) + 0.22 * (y - 0.5) + 0.08 * n;
  }
  void main() {
    vec2 uv = vec2(gl_FragCoord.x / uSize.x, 1.0 - gl_FragCoord.y / uSize.y);
    float cAsp = uSize.x / max(1.0, uSize.y);
    vec3 raw = texture(uRawTex, coverUV(uv, cAsp, uRawAsp)).rgb;
    vec3 art = texture(uArtTex, coverUV(uv, cAsp, uArtAsp)).rgb;
    if (uMode > 1.5) {
      // Lightbox mode: warm backlit art + draggable circular 35mm optical lens showing raw
      vec2 sc = uSize / min(uSize.x, uSize.y);
      float r = length((uv - uLens) * sc) / max(0.05, uRadius);
      float bevel = smoothstep(0.74, 1.0, r);
      vec2 split = (uv - uLens) * (0.0014 + 0.014 * bevel * bevel);
      vec3 rLens = vec3(
        texture(uRawTex, coverUV(uv + split, cAsp, uRawAsp)).r,
        raw.g,
        texture(uRawTex, coverUV(uv - split, cAsp, uRawAsp)).b
      );
      float backGlow = 1.04 - 0.14 * length(uv - 0.5);
      vec3 artLit = art * vec3(1.03, 1.01, 0.97) * backGlow;
      float m = 1.0 - smoothstep(0.98, 1.005, r);
      vec3 col = mix(artLit, rLens * vec3(1.04, 1.02, 0.99), m);
      col += vec3(1.0, 0.90, 0.70) * exp(-pow((r - 0.99) * 32.0, 2.0)) * 0.42;
      fragColor = vec4(col, 1.0);
      return;
    }
    // Tear mode (uMode < 0.5): diagonal FBM cotton paper tear (art revealed left, raw sheet right)
    float px = max(1.0, min(uSize.x, uSize.y) / 840.0);
    float d = (uv.x - seamX(uv.y)) * uSize.x / px;
    float grain = hash21(floor(gl_FragCoord.xy) + floor(uTime * 16.0)) - 0.5;
    float pulp = fbm(vec2(d * 0.22, uv.y * uSize.y / px * 0.58));
    float fiber = hash21(floor(vec2(d * 0.65, uv.y * uSize.y / px * 1.4)));
    float edge = d + 1.7 * (pulp - 0.5) + 0.8 * (fiber - 0.5);
    float curl = exp(-abs(d - 4.8) * 0.10);
    vec3 rawT = mix(raw, vec3(dot(raw, vec3(0.299, 0.587, 0.114))), 0.08);
    rawT = rawT * vec3(0.97, 0.985, 1.01) + grain * 0.025;
    float sd = (uv.x - seamX(uv.y - 6.0 * px / uSize.y)) * uSize.x / px + 5.5;
    float shade = 0.26 * exp(-abs(sd) * 0.058) + 0.15 * exp(-abs(d) * 0.19);
    vec3 artS = art * (1.0 - shade);
    vec3 cotton = vec3(0.957, 0.933, 0.882) * (0.94 + 0.09 * pulp + 0.05 * fiber);
    vec3 col = mix(artS, cotton * vec3(0.80, 0.76, 0.71), smoothstep(-7.2, -6.0, edge));
    col = mix(col, cotton, smoothstep(-4.6, -3.3, edge + 1.5 * (fiber - 0.5)));
    col = mix(col, rawT, smoothstep(2.6, 4.1, edge + 1.9 * (pulp - 0.5)));
    col += vec3(1.0, 0.96, 0.88) * (0.17 * exp(-pow(abs(d - 3.6) * 0.48, 2.0)) + 0.05 * curl);
    fragColor = vec4(col, 1.0);
  }`;

  function createCollageStageEngine({ container, scene, media, onTelemetry, onAction }) {
    const stage = S.createStagePair(container);
    const { glCanvas, fxCanvas } = stage;
    const fx = fxCanvas.getContext('2d');
    const preset = (scene && (scene.fxPreset || scene.id)) || 'DEFAULT';

    let gpu = null;
    let base2d = null;
    let altRaw = false;
    let dead = false;
    let w = 1, h = 1, dpr = 1, time = 0;
    let viewMode = 'tear'; // 'tear' | 'split' | 'lightbox'
    let tear = 0.0, tearTarget = 0.0;
    let lens = { x: 0.52, y: 0.48 };
    let gravityAngle = 15, gravityTarget = 15;
    let panelStep = 4;
    let energy = 0.28, burstImpulse = 0;
    let reportTimer = 0;
    let seed = 1314;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

    const activeRaw = () => (altRaw && media.rawAltOk && media.rawAltImg ? media.rawAltImg : media.rawImg);
    const activeRawOk = () => (altRaw && media.rawAltOk ? true : media.rawOk);
    const imgAsp = (img) => (img && img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1);

    function initBaseBackend() {
      if (location.protocol !== 'file:' && media.canUseWebGLTextures && media.rawOk && media.artOk) {
        try {
          gpu = S.initQuadGL(glCanvas, FRAG);
          if (!gpu || !gpu.uploadTex(activeRaw(), 0) || !gpu.uploadTex(media.artImg, 1)) {
            throw new Error('tex failed');
          }
        } catch (_e) {
          if (gpu) gpu.destroy();
          gpu = null;
        }
      }
      if (!gpu) {
        base2d = glCanvas.getContext('2d');
        stage.enableProceduralGlow(true);
      }
    }
    initBaseBackend();

    // -----------------------------------------------------------------------
    // 10 幕专属代码绘景粒子与物理状态池
    // -----------------------------------------------------------------------
    const fxState = initPresetState(preset, rnd);

    function initPresetState(id, r) {
      if (id === 'S01B') {
        return {
          sparks: Array.from({ length: 42 }, () => ({
            x: 0.15 + r() * 0.7, y: 0.78 + r() * 0.18,
            vx: (r() - 0.5) * 0.18, vy: -0.04 - r() * 0.14,
            s: 1.4 + r() * 2.6, ph: r() * TAU, ink: r() < 0.45,
          })),
        };
      }
      if (id === 'S03') {
        // 彩云湖暮色听海：碎金水平海面波纹 + 缓缓飘过的轻海雾 + 暖金微光
        return {
          glints: Array.from({ length: 58 }, () => ({
            x: 0.04 + r() * 0.92,
            y: 0.50 + Math.pow(r(), 1.35) * 0.44,
            w: 0.025 + r() * 0.075,
            ph: r() * TAU,
            spd: 0.8 + r() * 1.6,
            warm: r() > 0.25,
          })),
          mists: Array.from({ length: 12 }, () => ({
            x: r(),
            y: 0.36 + r() * 0.48,
            rw: 0.16 + r() * 0.26,
            rh: 0.045 + r() * 0.065,
            vx: 0.008 + r() * 0.014,
            ph: r() * TAU,
          })),
          motes: Array.from({ length: 24 }, () => ({
            x: r(),
            y: 0.14 + r() * 0.72,
            vx: 0.005 + r() * 0.01,
            vy: -0.004 - r() * 0.009,
            s: 1.0 + r() * 1.9,
            ph: r() * TAU,
          })),
        };
      }
      if (id === 'S05') {
        // 对称平行时空：沿对角线玻璃折射对称轴两侧对称缓飘的极微尘埃光点（彻底去除纸飞机贴纸）
        return {
          pairs: Array.from({ length: 24 }, () => {
            const t = 0.08 + r() * 0.84; // 沿对角线位置
            const off = 0.03 + Math.pow(r(), 1.3) * 0.28; // 距对称轴的对称偏移
            return {
              t,
              off,
              vt: (r() - 0.5) * 0.014,
              drift: (r() - 0.5) * 0.008,
              s: 0.9 + r() * 1.15,
              ph: r() * TAU,
            };
          }),
        };
      }
      if (id === 'S06') {
        return {
          cranes: Array.from({ length: 32 }, () => ({
            x: 0.5 + (r() - 0.5) * 0.22, y: 0.55 + (r() - 0.5) * 0.2,
            vx: (r() - 0.5) * 0.16, vy: -0.05 - r() * 0.12,
            rx: r() * TAU, ry: r() * TAU, rz: r() * TAU,
            vr: (r() - 0.5) * 2.2, flap: r() * TAU, s: 7 + r() * 9,
          })),
          graphite: Array.from({ length: 48 }, () => ({
            x: r(), y: r(), vy: -0.015 - r() * 0.03, s: 0.8 + r() * 1.8, ph: r() * TAU,
          })),
        };
      }
      if (id === 'S07') {
        const wins = [];
        for (let tier = 0; tier < 3; tier++) {
          for (let i = 0; i < 8; i++) {
            wins.push({
              tier, // 0=2024(top), 1=2025(mid), 2=2026(low)
              x: 0.10 + (i / 7.5) * 0.8 + (r() - 0.5) * 0.04,
              y: 0.12 + tier * 0.18 + (r() - 0.5) * 0.04,
              w: 0.022 + r() * 0.022, h: 0.032 + r() * 0.024, ph: r() * TAU,
            });
          }
        }
        const ribbons = Array.from({ length: 5 }, (_, i) => ({
          x0: 0.36 + i * 0.07, amp: 0.04 + r() * 0.05, spd: 0.24 + r() * 0.12, ph: i * 1.3,
        }));
        return { wins, ribbons };
      }
      if (id === 'S08A') {
        return {
          bokehs: Array.from({ length: 34 }, () => ({
            x: r(), y: r(), spd: 0.35 + r() * 0.55, rad: 8 + r() * 26, ph: r() * TAU,
          })),
          lines: Array.from({ length: 36 }, () => ({
            t: r(), off: r(), len: 0.12 + r() * 0.28, a: 0.15 + r() * 0.4,
          })),
          leaves: Array.from({ length: 18 }, () => ({
            x: r(), y: r(), spd: 0.25 + r() * 0.35, rot: r() * TAU, s: 3 + r() * 4,
          })),
        };
      }
      if (id === 'S08B') {
        return {
          petals: Array.from({ length: 54 }, () => ({
            x: r(), y: r(), vx: 0.04 + r() * 0.09, vy: 0.04 + r() * 0.08,
            rot: r() * TAU, vr: (r() - 0.5) * 3.2, tilt: r() * TAU, s: 4 + r() * 5.5,
          })),
          steam: Array.from({ length: 10 }, () => ({
            x: 0.2 + r() * 0.6, y: 0.3 + r() * 0.4, r: 22 + r() * 38, ph: r() * TAU,
          })),
        };
      }
      if (id === 'S08C') {
        return {
          lanterns: Array.from({ length: 26 }, () => ({
            x: 0.08 + r() * 0.84, y: r() * 0.72,
            vy: 0.018 + r() * 0.032, depth: 0.35 + r() * 0.85, ph: r() * TAU,
          })),
          sparks: Array.from({ length: 42 }, () => ({
            x: 0.25 + r() * 0.65, y: 0.55 + r() * 0.45,
            vy: 0.05 + r() * 0.12, ph: r() * TAU, s: 1.2 + r() * 2.2,
          })),
        };
      }
      if (id === 'S09') {
        return {
          threads: [0.34, 0.50, 0.64].map((y, idx) => ({
            y, amp: 0, targetAmp: 0, phase: idx * 2.1, width: idx === 1 ? 2.1 : 1.25,
          })),
          motes: Array.from({ length: 42 }, () => ({
            x: r(), y: r(), vx: 0.014 + r() * 0.018, vy: 0.01 + r() * 0.015, s: 1.1 + r() * 2.2, ph: r() * TAU,
          })),
        };
      }
      if (id === 'S10') {
        return {
          dust: Array.from({ length: 38 }, () => ({
            x: r(), y: r(), vx: 0.004 + r() * 0.010, vy: -0.005 - r() * 0.012, s: 0.85 + r() * 1.65, ph: r() * TAU,
          })),
        };
      }
      return {
        dust: Array.from({ length: 34 }, () => ({
          x: r(), y: r(), vy: -0.014 - r() * 0.02, s: 1.2 + r() * 2.2, ph: r() * TAU,
        })),
      };
    }

    // -----------------------------------------------------------------------
    // 指针与陀螺仪交互
    // -----------------------------------------------------------------------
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
      if (viewMode === 'lightbox') {
        lens.x = p.x; lens.y = p.y;
      } else if (viewMode === 'tear') {
        tearTarget = clamp(p.x - 0.16 * (p.y - 0.5), 0, 1);
      }
      if (preset === 'S09' && fxState.threads) {
        fxState.threads.forEach((th) => {
          if (Math.abs(p.y - th.y) < 0.18) th.amp = Math.min(28, th.amp + 18);
        });
      }
      energy = Math.min(1.1, energy + 0.35);
    }

    function onMove(e) {
      const p = normPt(e);
      if (ptrId === e.pointerId) {
        if (ptrStart) {
          ptrMoved = Math.max(ptrMoved, Math.hypot((p.x - ptrStart.x) * w, (p.y - ptrStart.y) * h));
        }
        if (viewMode === 'lightbox') {
          lens.x = p.x; lens.y = p.y;
        } else if (viewMode === 'tear') {
          tearTarget = clamp(p.x - 0.16 * (p.y - 0.5), 0, 1);
        } else if (viewMode === 'split' && preset === 'S05') {
          gravityTarget = ((Math.atan2(p.y - 0.5, p.x - 0.5) * 180) / Math.PI + 360) % 360;
        }
        if (preset === 'S09' && fxState.threads) {
          fxState.threads.forEach((th) => {
            if (Math.abs(p.y - th.y) < 0.12) th.amp = Math.min(30, th.amp + 7);
          });
        }
        energy = Math.min(1.0, energy + 0.12);
      } else if (viewMode === 'lightbox' && e.pointerType === 'mouse') {
        lens.x = lerp(lens.x, p.x, 0.35);
        lens.y = lerp(lens.y, p.y, 0.35);
      }
    }

    function onUp(e) {
      if (e.pointerId !== ptrId) return;
      const p = normPt(e);
      ptrId = null;
      if (ptrMoved < 9) {
        if (tear < 0.25) {
          tearTarget = 1.0;
        } else if (preset === 'S01B') {
          panelStep = (panelStep % 4) + 1;
          burstImpulse = 1;
        } else {
          trigger('burst');
        }
      }
    }

    const evs = { pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: onUp, lostpointercapture: onUp };
    fxCanvas.style.touchAction = 'none';
    for (const [k, fn] of Object.entries(evs)) fxCanvas.addEventListener(k, fn);

    // S05 真机陀螺仪实时重力绑定（无弹窗阻塞）
    let orientHandler = null;
    if (preset === 'S05' && window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission !== 'function') {
      orientHandler = (ev) => {
        if (typeof ev.gamma === 'number' && typeof ev.beta === 'number') {
          const ang = (Math.atan2(ev.beta - 35, ev.gamma) * 180) / Math.PI;
          if (Number.isFinite(ang)) gravityTarget = ((ang % 360) + 360) % 360;
        }
      };
      window.addEventListener('deviceorientation', orientHandler, { passive: true });
    }

    // -----------------------------------------------------------------------
    // 基底渲染（WebGL2 满血 Shader 或 file:// Canvas2D 无缝降级）
    // -----------------------------------------------------------------------
    function seamPx(yn) {
      return w * (-0.18 + 1.36 * tear + 0.22 * (yn - 0.5) + 0.04 * fbm1(yn * 5, 11) + 0.013 * fbm1(yn * 28, 4));
    }

    function drawSplit2D(ctx) {
      ctx.fillStyle = '#070709';
      ctx.fillRect(0, 0, w, h);
      const pad = 10, gap = 8;
      const fw = (w - pad * 2 - gap) * 0.5;
      const fh = h - pad * 2 - 22;
      const drawHalf = (img, ok, x0, label) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, pad, fw, fh);
        ctx.clip();
        if (ok && img) {
          const iw = img.naturalWidth, ih = img.naturalHeight;
          const sc = Math.max(fw / iw, fh / ih);
          ctx.drawImage(img, x0 + (fw - iw * sc) * 0.5, pad + (fh - ih * sc) * 0.5, iw * sc, ih * sc);
        } else {
          S.drawPlaceholder(ctx, fw, fh, scene, label);
        }
        ctx.restore();
        ctx.strokeStyle = 'rgba(229, 193, 133, 0.34)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x0 + 0.5, pad + 0.5, fw - 1, fh - 1);
        ctx.fillStyle = 'rgba(229, 193, 133, 0.85)';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(label, x0 + fw * 0.5, h - 9);
      };
      drawHalf(activeRaw(), activeRawOk(), pad, altRaw ? 'RAW B · 实拍' : 'RAW · 实拍原图');
      drawHalf(media.artImg, media.artOk, pad + fw + gap, 'SOTA · 奇幻重绘');
    }

    function drawBase2D() {
      const ctx = base2d || fx;
      ctx.clearRect(0, 0, w, h);
      if (viewMode === 'split') {
        drawSplit2D(ctx);
        return;
      }
      const drawImg = (ok, img, tag) => {
        if (ok && img) S.drawCover(ctx, img, w, h);
        else S.drawPlaceholder(ctx, w, h, scene, tag);
      };
      if (viewMode === 'lightbox') {
        drawImg(media.artOk, media.artImg, 'FANTASY');
        const lx = lens.x * w, ly = lens.y * h, lr = Math.min(w, h) * 0.22;
        ctx.save();
        ctx.beginPath(); ctx.arc(lx, ly, lr, 0, TAU); ctx.clip();
        drawImg(activeRawOk(), activeRaw(), 'RAW');
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 232, 186, 0.88)';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(lx, ly, lr, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 110, 90, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(lx, ly, lr - 2, -0.6, 1.4); ctx.stroke();
        ctx.strokeStyle = 'rgba(110, 225, 255, 0.45)';
        ctx.beginPath(); ctx.arc(lx, ly, lr - 2, 2.3, 4.3); ctx.stroke();
        ctx.restore();
        return;
      }
      // Tear mode 2D
      drawImg(media.artOk, media.artImg, 'FANTASY');
      const edge = new Path2D();
      for (let i = 0; i < 64; i++) {
        const yn = i / 63;
        edge[i ? 'lineTo' : 'moveTo'](seamPx(yn), yn * h);
      }
      const sheet = new Path2D(edge);
      sheet.lineTo(w * 1.45, h); sheet.lineTo(w * 1.45, 0); sheet.closePath();
      ctx.save();
      ctx.fillStyle = '#f4eee0';
      ctx.shadowColor = 'rgba(16, 10, 6, 0.42)';
      ctx.shadowBlur = 18 * dpr;
      ctx.shadowOffsetX = -6 * dpr;
      ctx.shadowOffsetY = 5 * dpr;
      ctx.fill(sheet);
      ctx.restore();

      ctx.save();
      ctx.clip(sheet);
      drawImg(activeRawOk(), activeRaw(), 'RAW');
      ctx.fillStyle = 'rgba(130, 155, 185, 0.06)';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#c8bca7'; ctx.lineWidth = 10; ctx.stroke(edge);
      ctx.strokeStyle = '#f6f0e3'; ctx.lineWidth = 7; ctx.stroke(edge);
      ctx.strokeStyle = '#fffdf6'; ctx.lineWidth = 2; ctx.stroke(edge);
      ctx.restore();
    }

    function drawBaseGL() {
      const { gl, prog, u } = gpu;
      gl.useProgram(prog);
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      gl.uniform1i(u('uRawTex'), 0);
      gl.uniform1i(u('uArtTex'), 1);
      gl.uniform2f(u('uSize'), glCanvas.width, glCanvas.height);
      gl.uniform2f(u('uLens'), lens.x, lens.y);
      gl.uniform1f(u('uRawAsp'), imgAsp(activeRaw()));
      gl.uniform1f(u('uArtAsp'), imgAsp(media.artImg));
      gl.uniform1f(u('uTear'), tear);
      gl.uniform1f(u('uTime'), time);
      gl.uniform1f(u('uMode'), viewMode === 'lightbox' ? 2.0 : 0.0);
      gl.uniform1f(u('uRadius'), 0.22);
      gpu.draw();
    }

    // -----------------------------------------------------------------------
    // 10 幕专属代码绘景氛围渲染
    // -----------------------------------------------------------------------
    function drawSceneAtmosphere() {
      if (viewMode === 'split') return;
      const revealAlpha = viewMode === 'lightbox' ? 0.85 : smoothstep(0.14, 0.72, tear);
      if (revealAlpha <= 0.01) return;
      const c = fx;
      c.save();
      c.globalAlpha = revealAlpha;

      if (preset === 'S01B') {
        const bandH = h / 4;
        for (let i = 0; i < 4; i++) {
          if (i >= panelStep) {
            c.fillStyle = 'rgba(8, 8, 12, 0.56)';
            c.fillRect(0, i * bandH, w, bandH);
          } else if (i === panelStep - 1) {
            c.strokeStyle = 'rgba(229, 193, 133, 0.65)';
            c.lineWidth = 1.6;
            c.strokeRect(10, i * bandH + 6, w - 20, bandH - 12);
          }
        }
        if (panelStep === 4) {
          c.globalCompositeOperation = 'lighter';
          for (const p of fxState.sparks) {
            const x = ((p.x + p.vx * time) % 1 + 1) % 1 * w;
            const y = (0.72 + ((p.y + p.vy * time) % 0.28 + 0.28) % 0.28) * h;
            const a = 0.4 + 0.5 * Math.sin(time * 4 + p.ph);
            c.fillStyle = p.ink ? `rgba(255,244,214,${a})` : `rgba(229,193,133,${a})`;
            c.beginPath(); c.arc(x, y, p.s, 0, TAU); c.fill();
          }
        }
      } else if (preset === 'S03') {
        // 彩云湖暮色听海：水平海面碎金微光 + 缓缓飘过的轻海雾
        c.globalCompositeOperation = 'lighter';
        for (const g of fxState.glints) {
          const shimmer = Math.pow(0.5 + 0.5 * Math.sin(time * g.spd + g.ph), 2.2);
          const a = revealAlpha * (0.12 + 0.42 * shimmer);
          const gx = (g.x + Math.sin(time * 0.35 + g.ph) * 0.015) * w;
          const gy = g.y * h;
          const gw = g.w * w * (0.7 + 0.5 * shimmer);
          const grad = c.createLinearGradient(gx - gw * 0.5, gy, gx + gw * 0.5, gy);
          const rgb = g.warm ? '255, 224, 152' : '247, 184, 128';
          grad.addColorStop(0, `rgba(${rgb}, 0)`);
          grad.addColorStop(0.5, `rgba(${rgb}, ${a.toFixed(3)})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);
          c.fillStyle = grad;
          c.fillRect(gx - gw * 0.5, gy - 1.1, gw, 2.2);
        }
        c.globalCompositeOperation = 'source-over';
        for (const m of fxState.mists) {
          const mx = (((m.x + time * m.vx) % 1.35) - 0.18) * w;
          const my = (m.y + Math.sin(time * 0.4 + m.ph) * 0.018) * h;
          const rw = m.rw * w, rh = m.rh * h;
          const mg = c.createRadialGradient(mx, my, 1, mx, my, rw);
          const ma = revealAlpha * (0.065 + 0.035 * Math.sin(time * 0.6 + m.ph));
          mg.addColorStop(0, `rgba(246, 226, 198, ${ma.toFixed(3)})`);
          mg.addColorStop(1, 'rgba(246, 226, 198, 0)');
          c.save();
          c.translate(mx, my);
          c.scale(1, rh / Math.max(1, rw));
          c.fillStyle = mg;
          c.beginPath();
          c.arc(0, 0, rw, 0, TAU);
          c.fill();
          c.restore();
        }
        c.globalCompositeOperation = 'lighter';
        for (const mt of fxState.motes) {
          const x = ((mt.x + mt.vx * time) % 1 + 1) % 1 * w;
          const y = ((mt.y + mt.vy * time) % 1 + 1) % 1 * h;
          const a = revealAlpha * (0.20 + 0.35 * Math.sin(time * 2.2 + mt.ph));
          c.fillStyle = `rgba(255, 232, 178, ${a.toFixed(3)})`;
          c.beginPath(); c.arc(x, y, mt.s, 0, TAU); c.fill();
        }
      } else if (preset === 'S05') {
        // 精准贴合新版纯实拍白柱主棱（118点拟合）：(0.0818, 0.0000) -> (0.9191, 1.0000) 玻璃折射对称微光轴 + 两侧镜像暖金/靛蓝微尘
        c.globalCompositeOperation = 'lighter';
        const x0 = w * 0.0818, y0 = 0.0, x1 = w * 0.9191, y1 = h * 1.0;
        const dx = x1 - x0, dy = y1 - y0;
        const breath = 0.65 + 0.35 * Math.sin(time * 0.9);
        const ax = c.createLinearGradient(x0, y0, x1, y1);
        ax.addColorStop(0, 'rgba(255, 226, 174, 0)');
        ax.addColorStop(0.24, `rgba(255, 232, 188, ${(0.20 * revealAlpha * breath).toFixed(3)})`);
        ax.addColorStop(0.50, `rgba(244, 248, 255, ${(0.34 * revealAlpha * breath).toFixed(3)})`);
        ax.addColorStop(0.76, `rgba(176, 214, 255, ${(0.20 * revealAlpha * breath).toFixed(3)})`);
        ax.addColorStop(1, 'rgba(176, 214, 255, 0)');

        c.strokeStyle = ax;
        c.lineWidth = 7.0;
        c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();

        c.strokeStyle = `rgba(255, 250, 240, ${(0.40 * revealAlpha * breath).toFixed(3)})`;
        c.lineWidth = 0.85;
        c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();

        // 垂直对称法向：(-dy, +dx) 指向左下暖金黄昏（涵），(+dy, -dx) 指向右上靛蓝星夜（我）
        const invLen = 1 / Math.hypot(dx, dy);
        const nxDusk = -dy * invLen;
        const nyDusk = dx * invLen;
        for (const pt of fxState.pairs) {
          const t = ((pt.t + time * pt.vt) % 0.86 + 0.86) % 0.86 + 0.07;
          const bx = x0 + dx * t;
          const by = y0 + dy * t;
          const dist = (pt.off + Math.sin(time * 0.7 + pt.ph) * 0.015) * Math.min(w, h);
          const tw = 0.35 + 0.65 * Math.sin(time * 1.9 + pt.ph) ** 2;
          const a = revealAlpha * tw * 0.42;
          // 左下方：暖金黄昏微尘
          c.fillStyle = `rgba(255, 218, 152, ${a.toFixed(3)})`;
          c.beginPath(); c.arc(bx + nxDusk * dist, by + nyDusk * dist, pt.s, 0, TAU); c.fill();
          // 右上方：镜像对称靛蓝银星夜微尘
          c.fillStyle = `rgba(176, 214, 255, ${a.toFixed(3)})`;
          c.beginPath(); c.arc(bx - nxDusk * dist, by - nyDusk * dist, pt.s, 0, TAU); c.fill();
        }
      } else if (preset === 'S06') {
        // 3D 旋转白纸鹤 + 铅笔尘埃
        for (const g of fxState.graphite) {
          const x = g.x * w, y = ((g.y + g.vy * time) % 1 + 1) % 1 * h;
          c.fillStyle = `rgba(244, 230, 194, ${0.25 + 0.3 * Math.sin(time * 3 + g.ph)})`;
          c.beginPath(); c.arc(x, y, g.s, 0, TAU); c.fill();
        }
        for (const cr of fxState.cranes) {
          const flap = Math.sin(time * 5.2 + cr.flap) * 0.72;
          const x = cr.x * w, y = cr.y * h, s = cr.s;
          const cY = Math.cos(cr.ry), sY = Math.sin(cr.ry);
          c.save();
          c.translate(x, y);
          c.rotate(Math.sin(cr.rz) * 0.55);
          c.scale(Math.max(0.28, Math.abs(cY)), 1);
          c.shadowColor = 'rgba(255, 212, 134, 0.55)';
          c.shadowBlur = 7;
          c.fillStyle = 'rgba(252, 249, 242, 0.92)';
          c.strokeStyle = 'rgba(28, 25, 22, 0.78)';
          c.lineWidth = 1.05;
          // 身体与双翼
          c.beginPath();
          c.moveTo(s * 1.2, -s * 0.15);
          c.lineTo(0, -s * (0.85 + flap * 0.45));
          c.lineTo(-s * 1.05, 0);
          c.lineTo(0, s * (0.7 + flap * 0.35));
          c.closePath();
          c.fill(); c.stroke();
          c.beginPath();
          c.moveTo(s * 0.55, -s * 0.05);
          c.lineTo(-s * 0.85, sY * s * 0.25);
          c.stroke();
          c.restore();
        }
      } else if (preset === 'S07') {
        // 华轩路 2024->2025->2026 暖窗依次点亮 + 上升橙光丝
        const beat = (time * 0.35) % 3;
        c.globalCompositeOperation = 'lighter';
        for (const wn of fxState.wins) {
          const active = beat >= wn.tier ? smoothstep(wn.tier, wn.tier + 0.45, beat) : 0.18;
          const tw = 0.78 + 0.22 * Math.sin(time * 2.4 + wn.ph);
          const a = active * tw * 0.42;
          const rx = wn.x * w, ry = wn.y * h, rw = wn.w * w, rh = wn.h * h;
          const g = c.createRadialGradient(rx + rw * 0.5, ry + rh * 0.5, 1, rx + rw * 0.5, ry + rh * 0.5, Math.max(rw, rh) * 1.6);
          g.addColorStop(0, `rgba(255, 214, 134, ${a})`);
          g.addColorStop(1, 'rgba(255, 146, 54, 0)');
          c.fillStyle = g;
          c.fillRect(rx - rw, ry - rh, rw * 3, rh * 3);
          c.fillStyle = `rgba(255, 224, 160, ${a * 0.9})`;
          c.fillRect(rx, ry, rw, rh);
        }
        // 上升橙色萤火光丝
        for (const rb of fxState.ribbons) {
          c.beginPath();
          for (let i = 0; i <= 26; i++) {
            const u = i / 26;
            const y = h * (0.95 - u * 0.85);
            const x = w * (rb.x0 + Math.sin(u * 6.5 - time * 1.8 + rb.ph) * rb.amp);
            if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
          }
          const lg = c.createLinearGradient(0, h, 0, h * 0.1);
          lg.addColorStop(0, 'rgba(255, 132, 48, 0.04)');
          lg.addColorStop(0.5, 'rgba(255, 178, 86, 0.34)');
          lg.addColorStop(1, 'rgba(255, 234, 174, 0)');
          c.strokeStyle = lg;
          c.lineWidth = 2.0;
          c.stroke();
        }
      } else if (preset === 'S08A') {
        // 虎溪穿林光斑 + 漫画速度线 + 飞叶
        const spd = 1 + burstImpulse * 1.4;
        c.globalCompositeOperation = 'lighter';
        for (const b of fxState.bokehs) {
          const prog = (b.x + time * b.spd * spd) % 1;
          const x = prog * w * 1.2 - w * 0.1;
          const y = ((b.y + prog * 0.38) % 1) * h;
          const a = (0.14 + 0.18 * Math.sin(time * 6 + b.ph)) * Math.sin(prog * Math.PI);
          const g = c.createRadialGradient(x, y, 0, x, y, b.rad);
          g.addColorStop(0, `rgba(255, 232, 158, ${a})`);
          g.addColorStop(1, 'rgba(255, 176, 76, 0)');
          c.fillStyle = g;
          c.beginPath(); c.arc(x, y, b.rad, 0, TAU); c.fill();
        }
        c.strokeStyle = 'rgba(255, 246, 224, 0.24)';
        c.lineWidth = 1.1;
        for (const ln of fxState.lines) {
          const p = (ln.t + time * 1.4 * spd) % 1;
          const x1 = (p * 1.3 - 0.15) * w, y1 = (ln.off + p * 0.35 - 0.15) * h;
          c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - w * ln.len, y1 - h * ln.len * 0.32); c.stroke();
        }
      } else if (preset === 'S08B') {
        // 野樱花瓣 + 铁道微风蒸汽
        for (const st of fxState.steam) {
          const x = ((st.x + time * 0.03) % 1.2 - 0.1) * w;
          const y = (st.y + Math.sin(time * 0.7 + st.ph) * 0.04) * h;
          const g = c.createRadialGradient(x, y, 0, x, y, st.r);
          g.addColorStop(0, 'rgba(255, 244, 246, 0.11)');
          g.addColorStop(1, 'rgba(255, 244, 246, 0)');
          c.fillStyle = g;
          c.beginPath(); c.arc(x, y, st.r, 0, TAU); c.fill();
        }
        for (const p of fxState.petals) {
          const x = p.x * w, y = p.y * h, s = p.s;
          c.save();
          c.translate(x, y);
          c.rotate(p.rot);
          c.scale(1, 0.45 + 0.55 * Math.abs(Math.cos(p.tilt)));
          c.fillStyle = 'rgba(255, 206, 222, 0.86)';
          c.beginPath();
          c.moveTo(0, -s);
          c.bezierCurveTo(s * 0.9, -s * 0.6, s * 0.75, s * 0.7, 0, s);
          c.bezierCurveTo(-s * 0.75, s * 0.7, -s * 0.9, -s * 0.6, 0, -s);
          c.fill();
          c.restore();
        }
      } else if (preset === 'S08C') {
        // 红油暖金火星 + 重庆孔明灯河
        c.globalCompositeOperation = 'lighter';
        for (const l of fxState.lanterns) {
          const prog = ((1 - l.y) + time * l.vy) % 1;
          const y = (0.76 - prog * 0.86) * h;
          const x = (l.x + Math.sin(prog * 5 + l.ph) * 0.05) * w;
          const lw = 7 * l.depth, lh = 10 * l.depth;
          const a = Math.sin(prog * Math.PI) * (0.55 + 0.35 * l.depth);
          const g = c.createRadialGradient(x, y, 0, x, y, lh * 2.2);
          g.addColorStop(0, `rgba(255, 206, 108, ${a * 0.75})`);
          g.addColorStop(1, 'rgba(255, 118, 36, 0)');
          c.fillStyle = g;
          c.beginPath(); c.arc(x, y, lh * 2.2, 0, TAU); c.fill();
          c.fillStyle = `rgba(255, 224, 152, ${a})`;
          c.fillRect(x - lw * 0.5, y - lh * 0.5, lw, lh);
        }
        for (const sp of fxState.sparks) {
          const q = (sp.y - time * sp.vy) % 1;
          const y = (0.45 + ((q + 1) % 1) * 0.55) * h;
          const x = (sp.x + Math.sin(time * 3 + sp.ph) * 0.025) * w;
          c.fillStyle = 'rgba(255, 154, 62, 0.75)';
          c.beginPath(); c.arc(x, y, sp.s, 0, TAU); c.fill();
        }
      } else if (preset === 'S09') {
        // 白金丁达尔光束 + 3 条物理波动红丝线
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) {
          const x0 = w * (0.18 + i * 0.28);
          const g = c.createLinearGradient(x0, 0, x0 + w * 0.35, h);
          g.addColorStop(0, 'rgba(255, 248, 228, 0.14)');
          g.addColorStop(1, 'rgba(255, 248, 228, 0)');
          c.fillStyle = g;
          c.beginPath();
          c.moveTo(x0, 0); c.lineTo(x0 + w * 0.14, 0);
          c.lineTo(x0 + w * 0.44, h); c.lineTo(x0 + w * 0.24, h);
          c.closePath(); c.fill();
        }
        c.globalCompositeOperation = 'source-over';
        for (const th of fxState.threads) {
          c.beginPath();
          for (let i = 0; i <= 40; i++) {
            const u = i / 40;
            const env = Math.sin(u * Math.PI);
            const y = th.y * h + (Math.sin(u * 9 - time * 2.4 + th.phase) * 5 + Math.sin(u * 14 + time * 9) * th.amp) * env;
            if (i === 0) c.moveTo(u * w, y); else c.lineTo(u * w, y);
          }
          c.strokeStyle = 'rgba(218, 38, 48, 0.84)';
          c.lineWidth = th.width;
          c.shadowColor = 'rgba(255, 92, 92, 0.55)';
          c.shadowBlur = 6;
          c.stroke();
        }
      } else if (preset === 'S10') {
        // 终章胶片定格：极细腻暖金电影放映机微尘 + 缓慢柔和的胶片边缘呼吸光晕
        c.globalCompositeOperation = 'lighter';
        const haloPulse = 0.08 + 0.045 * Math.sin(time * 0.85);
        const hg = c.createRadialGradient(w * 0.5, h * 0.44, Math.min(w, h) * 0.18, w * 0.5, h * 0.44, Math.max(w, h) * 0.68);
        hg.addColorStop(0, 'rgba(255, 220, 152, 0)');
        hg.addColorStop(0.75, `rgba(255, 198, 118, ${(haloPulse * revealAlpha).toFixed(3)})`);
        hg.addColorStop(1, 'rgba(255, 166, 82, 0)');
        c.fillStyle = hg;
        c.fillRect(0, 0, w, h);

        for (const d of fxState.dust) {
          const x = ((d.x + d.vx * time) % 1 + 1) % 1 * w;
          const y = ((d.y + d.vy * time) % 1 + 1) % 1 * h;
          const a = revealAlpha * (0.16 + 0.30 * Math.sin(time * 1.8 + d.ph) ** 2);
          c.fillStyle = `rgba(255, 224, 162, ${a.toFixed(3)})`;
          c.beginPath(); c.arc(x, y, d.s, 0, TAU); c.fill();
        }
      } else {
        c.globalCompositeOperation = 'lighter';
        for (const d of fxState.dust) {
          const x = d.x * w, y = ((d.y + d.vy * time) % 1 + 1) % 1 * h;
          c.fillStyle = `rgba(244, 212, 150, ${0.22 + 0.35 * Math.sin(time * 2.6 + d.ph)})`;
          c.beginPath(); c.arc(x, y, d.s, 0, TAU); c.fill();
        }
      }
      c.restore();
    }

    // -----------------------------------------------------------------------
    // 生命周期接口
    // -----------------------------------------------------------------------
    function resize(width, height, ratio = window.devicePixelRatio || 1) {
      w = Math.max(1, width);
      h = Math.max(1, height);
      dpr = Math.max(0.5, Math.min(2, ratio));
      for (const cv of [glCanvas, fxCanvas]) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
        cv.style.width = `${w}px`;
        cv.style.height = `${h}px`;
      }
      if (base2d) base2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      fx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (gpu) gpu.gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    }

    function update(dt, t) {
      if (dead) return;
      dt = clamp(dt > 1 ? dt / 1000 : dt, 0, 0.06);
      time = Number.isFinite(t) ? t : time + dt;
      tear = lerp(tear, tearTarget, 1 - Math.exp(-dt * 12));
      const gDiff = (((gravityTarget - gravityAngle) + 540) % 360) - 180;
      gravityAngle = (gravityAngle + gDiff * (1 - Math.exp(-dt * 8)) + 360) % 360;
      burstImpulse *= Math.exp(-dt * 2.2);
      energy = lerp(energy, 0.24 + burstImpulse * 0.65, 1 - Math.exp(-dt * 5));

      if (preset === 'S06') {
        for (const cr of fxState.cranes) {
          cr.x += cr.vx * dt; cr.y += cr.vy * dt;
          cr.ry += cr.vr * dt; cr.rz += cr.vr * 0.4 * dt;
          if (cr.x < -0.1 || cr.x > 1.1 || cr.y < -0.12 || cr.y > 1.1) {
            cr.x = 0.5 + (rnd() - 0.5) * 0.16; cr.y = 0.62 + (rnd() - 0.5) * 0.16;
            cr.vx = (rnd() - 0.5) * 0.18; cr.vy = -0.06 - rnd() * 0.14;
          }
        }
      } else if (preset === 'S08B') {
        const wind = 1 + burstImpulse * 2.2;
        for (const p of fxState.petals) {
          p.x = (p.x + p.vx * wind * dt + 1) % 1;
          p.y = (p.y + p.vy * dt + 1) % 1;
          p.rot += p.vr * dt; p.tilt += dt * 2.2;
        }
      } else if (preset === 'S09') {
        for (const th of fxState.threads) th.amp *= Math.exp(-dt * 3.8);
      }

      if ((reportTimer -= dt) <= 0) {
        reportTimer = 0.1;
        onTelemetry?.(getState());
      }
    }

    function render() {
      if (dead) return;
      fx.clearRect(0, 0, w, h);
      if (gpu && viewMode !== 'split') {
        glCanvas.style.visibility = 'visible';
        try {
          drawBaseGL();
        } catch (_e) {
          gpu.destroy(); gpu = null;
          base2d = glCanvas.getContext('2d');
          stage.enableProceduralGlow(true);
          drawBase2D();
        }
      } else {
        if (gpu) {
          glCanvas.style.visibility = 'hidden';
          drawSplit2D(fx);
        } else {
          drawBase2D();
          const rev = smoothstep(0.14, 0.72, tear);
          stage.renderProceduralGlow(time, rev * (0.30 + burstImpulse * 0.40), lens.x, lens.y);
        }
      }
      drawSceneAtmosphere();
    }

    function setParam(k, v) {
      if (k === 'viewMode' && ['tear', 'split', 'lightbox'].includes(v)) {
        viewMode = v;
        energy = Math.min(1, energy + 0.3);
        onTelemetry?.(getState());
      } else if (k === 'progress' && Number.isFinite(+v)) {
        tearTarget = clamp(+v, 0, 1);
      } else if (k === 'gravityAngle' && Number.isFinite(+v)) {
        gravityTarget = ((+v % 360) + 360) % 360;
        burstImpulse = 0.7;
        onTelemetry?.(getState());
      } else if (k === 'panelStep' && Number.isFinite(+v)) {
        panelStep = clamp(Math.round(+v), 1, 4);
        burstImpulse = 0.7;
        onTelemetry?.(getState());
      }
    }

    function trigger(action) {
      if (action === 'nextPanel') {
        panelStep = (panelStep % 4) + 1;
        burstImpulse = 0.85;
        onAction?.(`已点亮第 ${panelStep} / 4 格漫画`);
      } else if (action === 'toggleRawAlt') {
        if (!media.rawAltOk) return;
        altRaw = !altRaw;
        if (gpu) {
          try { gpu.uploadTex(activeRaw(), 0); } catch (_e) {}
        }
        onAction?.('toggleRawAlt');
      } else if (action === 'burst') {
        burstImpulse = 1.0;
        if (preset === 'S06') {
          fxState.cranes.forEach((cr) => {
            cr.x = 0.5 + (rnd() - 0.5) * 0.1; cr.y = 0.58 + (rnd() - 0.5) * 0.1;
            const a = rnd() * TAU, sp = 0.14 + rnd() * 0.28;
            cr.vx = Math.cos(a) * sp; cr.vy = Math.sin(a) * sp - 0.08;
          });
        } else if (preset === 'S09') {
          fxState.threads.forEach((th) => { th.amp = 24; });
        }
      } else if (action === 'reset') {
        tearTarget = 0.0;
        viewMode = 'tear';
        panelStep = 4;
      }
      onTelemetry?.(getState());
    }

    function getState() {
      const modeNames = { tear: '斜撕对比', split: '双图并置', lightbox: '胶片灯箱' };
      const extra =
        preset === 'S01B' ? `第 ${panelStep}/4 格` :
        preset === 'S05' ? `引力 ${Math.round(gravityAngle)}°` :
        modeNames[viewMode] || '双界';
      return {
        progress: tear,
        energy,
        viewMode,
        gravityAngle,
        panelStep,
        statusText: extra,
        renderBackend: gpu ? 'webgl2' : 'canvas2d',
      };
    }

    function destroy() {
      if (dead) return;
      dead = true;
      for (const [k, fn] of Object.entries(evs)) fxCanvas.removeEventListener(k, fn);
      if (orientHandler) window.removeEventListener('deviceorientation', orientHandler);
      if (gpu) gpu.destroy();
      stage.destroy();
    }

    resize(container.clientWidth || 1, container.clientHeight || 1, window.devicePixelRatio || 1);
    return { resize, update, render, setParam, trigger, getState, destroy };
  }

  window.__ERI_ENGINE_COLLAGE_STAGE__ = createCollageStageEngine;
})();

// ==========================================================================
// ENGINE REGISTRY & FILE:// PROCEDURAL GLOW
// ==========================================================================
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
