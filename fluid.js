/**
 * Fluid cursor trail (homepage only)
 *
 * A small GPU fluid simulation (semi-Lagrangian advection, vorticity
 * confinement, Jacobi pressure solve) rendered as colorless "ink".
 * The canvas is black where the fluid is absent and bright where it is dense,
 * so with `mix-blend-mode: difference` it inverts whatever sits underneath it
 * and leaves everything else untouched.
 *
 * Splats are only injected while no section is open (body lacks
 * `section-active`); the ink keeps dissipating so it fades out on its own.
 */
(function () {
  'use strict';

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia('(hover: none)').matches) return; // no cursor to follow

  const canvas = document.getElementById('fluid-canvas');
  if (!canvas) return;

  const gl = canvas.getContext('webgl2', {
    alpha: false,
    depth: false,
    stencil: false,
    antialias: false,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return;
  if (!gl.getExtension('EXT_color_buffer_float')) return;
  const supportsLinear = !!gl.getExtension('OES_texture_half_float_linear');
  const FILTER = supportsLinear ? gl.LINEAR : gl.NEAREST;

  // ── Tuning ───────────────────────────────────────────
  const config = {
    SIM_RESOLUTION: 256,        // velocity / pressure grid (finer = smaller eddies)
    DYE_RESOLUTION: 720,        // ink grid
    DENSITY_DISSIPATION: 2.0,   // higher = ink evaporates faster
    VELOCITY_DISSIPATION: 0.35, // low = momentum lingers so the wake keeps swirling
    PRESSURE: 0.8,
    PRESSURE_ITERATIONS: 24,
    CURL: 32,                   // vorticity confinement: more = more eddies
    INK_RADIUS: 0.08,           // ink blob size
    PUSH_RADIUS: 0.22,          // how wide an area the cursor pushes (stirs the ink)
    SPLAT_FORCE: 3200,
    INK_MIN: 0.12,              // ink added per frame at slow speeds
    INK_MAX: 0.5,               // ink added per frame at fast speeds
    MAX_DPR: 1.5,
    IDLE_TIMEOUT_MS: 3000,      // keep simulating this long after the last move
  };

  // ── Shaders ──────────────────────────────────────────
  const VERT = `#version 300 es
    precision highp float;
    layout(location = 0) in vec2 aPosition;
    out vec2 vUv;
    out vec2 vL;
    out vec2 vR;
    out vec2 vT;
    out vec2 vB;
    uniform vec2 texelSize;
    void main () {
      vUv = aPosition * 0.5 + 0.5;
      vL = vUv - vec2(texelSize.x, 0.0);
      vR = vUv + vec2(texelSize.x, 0.0);
      vT = vUv + vec2(0.0, texelSize.y);
      vB = vUv - vec2(0.0, texelSize.y);
      gl_Position = vec4(aPosition, 0.0, 1.0);
    }`;

  const HEADER = `#version 300 es
    precision highp float;
    precision highp sampler2D;
    in vec2 vUv;
    in vec2 vL;
    in vec2 vR;
    in vec2 vT;
    in vec2 vB;
    out vec4 fragColor;
  `;

  const FRAG_CLEAR = HEADER + `
    uniform sampler2D uTexture;
    uniform float value;
    void main () {
      fragColor = value * texture(uTexture, vUv);
    }`;

  // Black canvas, bright ink. With mix-blend-mode: difference, black leaves the
  // page untouched and bright ink inverts whatever sits underneath it.
  const FRAG_DISPLAY = HEADER + `
    uniform sampler2D uTexture;
    void main () {
      float d = max(texture(uTexture, vUv).r, 0.0);
      float bright = (1.0 - exp(-d * 2.4)) * 0.95;
      fragColor = vec4(vec3(bright), 1.0);
    }`;

  const FRAG_SPLAT = HEADER + `
    uniform sampler2D uTarget;
    uniform float aspectRatio;
    uniform vec3 color;
    uniform vec2 point;
    uniform float radius;
    void main () {
      vec2 p = vUv - point;
      p.x *= aspectRatio;
      vec3 splat = exp(-dot(p, p) / radius) * color;
      vec3 base = texture(uTarget, vUv).xyz;
      fragColor = vec4(base + splat, 1.0);
    }`;

  const FRAG_ADVECTION = HEADER + `
    uniform sampler2D uVelocity;
    uniform sampler2D uSource;
    uniform vec2 texelSize;
    uniform vec2 dyeTexelSize;
    uniform float dt;
    uniform float dissipation;
    uniform bool manualFilter;
    vec4 bilerp (sampler2D sam, vec2 uv, vec2 tsize) {
      vec2 st = uv / tsize - 0.5;
      vec2 iuv = floor(st);
      vec2 fuv = fract(st);
      vec4 a = texture(sam, (iuv + vec2(0.5, 0.5)) * tsize);
      vec4 b = texture(sam, (iuv + vec2(1.5, 0.5)) * tsize);
      vec4 c = texture(sam, (iuv + vec2(0.5, 1.5)) * tsize);
      vec4 d = texture(sam, (iuv + vec2(1.5, 1.5)) * tsize);
      return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
    }
    void main () {
      vec4 result;
      if (manualFilter) {
        vec2 coord = vUv - dt * bilerp(uVelocity, vUv, texelSize).xy * texelSize;
        result = bilerp(uSource, coord, dyeTexelSize);
      } else {
        vec2 coord = vUv - dt * texture(uVelocity, vUv).xy * texelSize;
        result = texture(uSource, coord);
      }
      float decay = 1.0 + dissipation * dt;
      fragColor = result / decay;
    }`;

  const FRAG_DIVERGENCE = HEADER + `
    uniform sampler2D uVelocity;
    void main () {
      float L = texture(uVelocity, vL).x;
      float R = texture(uVelocity, vR).x;
      float T = texture(uVelocity, vT).y;
      float B = texture(uVelocity, vB).y;
      vec2 C = texture(uVelocity, vUv).xy;
      if (vL.x < 0.0) { L = -C.x; }
      if (vR.x > 1.0) { R = -C.x; }
      if (vT.y > 1.0) { T = -C.y; }
      if (vB.y < 0.0) { B = -C.y; }
      float div = 0.5 * (R - L + T - B);
      fragColor = vec4(div, 0.0, 0.0, 1.0);
    }`;

  const FRAG_CURL = HEADER + `
    uniform sampler2D uVelocity;
    void main () {
      float L = texture(uVelocity, vL).y;
      float R = texture(uVelocity, vR).y;
      float T = texture(uVelocity, vT).x;
      float B = texture(uVelocity, vB).x;
      float vorticity = R - L - T + B;
      fragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
    }`;

  const FRAG_VORTICITY = HEADER + `
    uniform sampler2D uVelocity;
    uniform sampler2D uCurl;
    uniform float curl;
    uniform float dt;
    void main () {
      float L = texture(uCurl, vL).x;
      float R = texture(uCurl, vR).x;
      float T = texture(uCurl, vT).x;
      float B = texture(uCurl, vB).x;
      float C = texture(uCurl, vUv).x;
      vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
      force /= length(force) + 0.0001;
      force *= curl * C;
      force.y *= -1.0;
      vec2 velocity = texture(uVelocity, vUv).xy;
      velocity += force * dt;
      velocity = min(max(velocity, -1000.0), 1000.0);
      fragColor = vec4(velocity, 0.0, 1.0);
    }`;

  const FRAG_PRESSURE = HEADER + `
    uniform sampler2D uPressure;
    uniform sampler2D uDivergence;
    void main () {
      float L = texture(uPressure, vL).x;
      float R = texture(uPressure, vR).x;
      float T = texture(uPressure, vT).x;
      float B = texture(uPressure, vB).x;
      float divergence = texture(uDivergence, vUv).x;
      float pressure = (L + R + B + T - divergence) * 0.25;
      fragColor = vec4(pressure, 0.0, 0.0, 1.0);
    }`;

  const FRAG_GRADIENT_SUBTRACT = HEADER + `
    uniform sampler2D uPressure;
    uniform sampler2D uVelocity;
    void main () {
      float L = texture(uPressure, vL).x;
      float R = texture(uPressure, vR).x;
      float T = texture(uPressure, vT).x;
      float B = texture(uPressure, vB).x;
      vec2 velocity = texture(uVelocity, vUv).xy;
      velocity.xy -= vec2(R - L, T - B);
      fragColor = vec4(velocity, 0.0, 1.0);
    }`;

  // ── GL helpers ───────────────────────────────────────
  function compileShader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('[fluid] shader error:', gl.getShaderInfoLog(shader));
      return null;
    }
    return shader;
  }

  const vertexShader = compileShader(gl.VERTEX_SHADER, VERT);
  if (!vertexShader) return;

  class Program {
    constructor(fragSource) {
      const frag = compileShader(gl.FRAGMENT_SHADER, fragSource);
      this.program = gl.createProgram();
      gl.attachShader(this.program, vertexShader);
      gl.attachShader(this.program, frag);
      gl.linkProgram(this.program);
      if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
        console.warn('[fluid] link error:', gl.getProgramInfoLog(this.program));
      }
      this.uniforms = {};
      const count = gl.getProgramParameter(this.program, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) {
        const name = gl.getActiveUniform(this.program, i).name;
        this.uniforms[name] = gl.getUniformLocation(this.program, name);
      }
    }
    bind() {
      gl.useProgram(this.program);
    }
  }

  const programs = {
    clear: new Program(FRAG_CLEAR),
    display: new Program(FRAG_DISPLAY),
    splat: new Program(FRAG_SPLAT),
    advection: new Program(FRAG_ADVECTION),
    divergence: new Program(FRAG_DIVERGENCE),
    curl: new Program(FRAG_CURL),
    vorticity: new Program(FRAG_VORTICITY),
    pressure: new Program(FRAG_PRESSURE),
    gradientSubtract: new Program(FRAG_GRADIENT_SUBTRACT),
  };

  // Full-screen quad
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);

  function blit(target) {
    if (target == null) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } else {
      gl.viewport(0, 0, target.width, target.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  function createFBO(w, h, internalFormat, format, type, filter) {
    gl.activeTexture(gl.TEXTURE0);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    return {
      texture, fbo, width: w, height: h,
      texelSizeX: 1 / w, texelSizeY: 1 / h,
      attach(id) {
        gl.activeTexture(gl.TEXTURE0 + id);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        return id;
      },
    };
  }

  function createDoubleFBO(w, h, internalFormat, format, type, filter) {
    let fbo1 = createFBO(w, h, internalFormat, format, type, filter);
    let fbo2 = createFBO(w, h, internalFormat, format, type, filter);
    return {
      width: w, height: h, texelSizeX: fbo1.texelSizeX, texelSizeY: fbo1.texelSizeY,
      get read() { return fbo1; },
      set read(v) { fbo1 = v; },
      get write() { return fbo2; },
      set write(v) { fbo2 = v; },
      swap() { const t = fbo1; fbo1 = fbo2; fbo2 = t; },
    };
  }

  function getResolution(resolution) {
    let aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
    if (aspect < 1) aspect = 1 / aspect;
    const min = Math.round(resolution);
    const max = Math.round(resolution * aspect);
    return gl.drawingBufferWidth > gl.drawingBufferHeight ? { width: max, height: min } : { width: min, height: max };
  }

  let dye, velocity, divergence, curl, pressure;

  function initFramebuffers() {
    const sim = getResolution(config.SIM_RESOLUTION);
    const dyeRes = getResolution(config.DYE_RESOLUTION);
    gl.disable(gl.BLEND);
    dye = createDoubleFBO(dyeRes.width, dyeRes.height, gl.R16F, gl.RED, gl.HALF_FLOAT, FILTER);
    velocity = createDoubleFBO(sim.width, sim.height, gl.RG16F, gl.RG, gl.HALF_FLOAT, FILTER);
    divergence = createFBO(sim.width, sim.height, gl.R16F, gl.RED, gl.HALF_FLOAT, gl.NEAREST);
    curl = createFBO(sim.width, sim.height, gl.R16F, gl.RED, gl.HALF_FLOAT, gl.NEAREST);
    pressure = createDoubleFBO(sim.width, sim.height, gl.R16F, gl.RED, gl.HALF_FLOAT, gl.NEAREST);
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, config.MAX_DPR);
    const w = Math.floor(canvas.clientWidth * dpr);
    const h = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      return true;
    }
    return false;
  }

  // ── Simulation steps ─────────────────────────────────
  function step(dt) {
    gl.disable(gl.BLEND);

    programs.curl.bind();
    gl.uniform2f(programs.curl.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform1i(programs.curl.uniforms.uVelocity, velocity.read.attach(0));
    blit(curl);

    programs.vorticity.bind();
    gl.uniform2f(programs.vorticity.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform1i(programs.vorticity.uniforms.uVelocity, velocity.read.attach(0));
    gl.uniform1i(programs.vorticity.uniforms.uCurl, curl.attach(1));
    gl.uniform1f(programs.vorticity.uniforms.curl, config.CURL);
    gl.uniform1f(programs.vorticity.uniforms.dt, dt);
    blit(velocity.write);
    velocity.swap();

    programs.divergence.bind();
    gl.uniform2f(programs.divergence.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform1i(programs.divergence.uniforms.uVelocity, velocity.read.attach(0));
    blit(divergence);

    programs.clear.bind();
    gl.uniform1i(programs.clear.uniforms.uTexture, pressure.read.attach(0));
    gl.uniform1f(programs.clear.uniforms.value, config.PRESSURE);
    blit(pressure.write);
    pressure.swap();

    programs.pressure.bind();
    gl.uniform2f(programs.pressure.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform1i(programs.pressure.uniforms.uDivergence, divergence.attach(0));
    for (let i = 0; i < config.PRESSURE_ITERATIONS; i++) {
      gl.uniform1i(programs.pressure.uniforms.uPressure, pressure.read.attach(1));
      blit(pressure.write);
      pressure.swap();
    }

    programs.gradientSubtract.bind();
    gl.uniform2f(programs.gradientSubtract.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform1i(programs.gradientSubtract.uniforms.uPressure, pressure.read.attach(0));
    gl.uniform1i(programs.gradientSubtract.uniforms.uVelocity, velocity.read.attach(1));
    blit(velocity.write);
    velocity.swap();

    programs.advection.bind();
    gl.uniform1i(programs.advection.uniforms.manualFilter, supportsLinear ? 0 : 1);
    gl.uniform2f(programs.advection.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
    gl.uniform2f(programs.advection.uniforms.dyeTexelSize, velocity.texelSizeX, velocity.texelSizeY);
    const velocityId = velocity.read.attach(0);
    gl.uniform1i(programs.advection.uniforms.uVelocity, velocityId);
    gl.uniform1i(programs.advection.uniforms.uSource, velocityId);
    gl.uniform1f(programs.advection.uniforms.dt, dt);
    gl.uniform1f(programs.advection.uniforms.dissipation, config.VELOCITY_DISSIPATION);
    blit(velocity.write);
    velocity.swap();

    gl.uniform2f(programs.advection.uniforms.dyeTexelSize, dye.texelSizeX, dye.texelSizeY);
    gl.uniform1i(programs.advection.uniforms.uVelocity, velocity.read.attach(0));
    gl.uniform1i(programs.advection.uniforms.uSource, dye.read.attach(1));
    gl.uniform1f(programs.advection.uniforms.dissipation, config.DENSITY_DISSIPATION);
    blit(dye.write);
    dye.swap();
  }

  function render() {
    programs.display.bind();
    gl.uniform1i(programs.display.uniforms.uTexture, dye.read.attach(0));
    blit(null);
  }

  function splat(x, y, dx, dy, ink) {
    const aspect = canvas.width / canvas.height;
    const scale = aspect > 1 ? aspect : 1;

    // Push a wide patch of fluid so a wake forms behind the cursor...
    programs.splat.bind();
    gl.uniform1i(programs.splat.uniforms.uTarget, velocity.read.attach(0));
    gl.uniform1f(programs.splat.uniforms.aspectRatio, aspect);
    gl.uniform2f(programs.splat.uniforms.point, x, y);
    gl.uniform3f(programs.splat.uniforms.color, dx, dy, 0);
    gl.uniform1f(programs.splat.uniforms.radius, (config.PUSH_RADIUS / 100) * scale);
    blit(velocity.write);
    velocity.swap();

    // ...but drop only a small dot of ink, which the wake then stirs into curls
    gl.uniform1i(programs.splat.uniforms.uTarget, dye.read.attach(0));
    gl.uniform3f(programs.splat.uniforms.color, ink, 0, 0);
    gl.uniform1f(programs.splat.uniforms.radius, (config.INK_RADIUS / 100) * scale);
    blit(dye.write);
    dye.swap();
  }

  // ── Input ────────────────────────────────────────────
  const pointer = { x: 0, y: 0, dx: 0, dy: 0, moved: false, hasPrev: false };
  let lastMove = 0;
  let running = false;
  let lastTime = 0;

  function onHomepage() {
    return !document.body.classList.contains('section-active');
  }

  window.addEventListener('mousemove', (e) => {
    if (!onHomepage()) {
      pointer.hasPrev = false;
      return;
    }
    const x = e.clientX / canvas.clientWidth;
    const y = 1 - e.clientY / canvas.clientHeight;
    if (pointer.hasPrev) {
      const aspect = canvas.clientWidth / canvas.clientHeight;
      pointer.dx += (x - pointer.x) * (aspect > 1 ? aspect : 1);
      pointer.dy += (y - pointer.y) * (aspect < 1 ? 1 / aspect : 1);
      pointer.moved = true;
    }
    pointer.x = x;
    pointer.y = y;
    pointer.hasPrev = true;
    lastMove = performance.now();
    if (!running) {
      running = true;
      lastTime = performance.now();
      requestAnimationFrame(frame);
    }
  }, { passive: true });

  window.addEventListener('mouseleave', () => { pointer.hasPrev = false; });
  document.addEventListener('mouseleave', () => { pointer.hasPrev = false; });

  function applyInput() {
    if (!pointer.moved) return;
    pointer.moved = false;
    const speed = Math.hypot(pointer.dx, pointer.dy);
    const ink = Math.min(config.INK_MAX, config.INK_MIN + speed * 6);
    splat(pointer.x, pointer.y, pointer.dx * config.SPLAT_FORCE, pointer.dy * config.SPLAT_FORCE, ink);
    pointer.dx = 0;
    pointer.dy = 0;
  }

  // ── Loop ─────────────────────────────────────────────
  function frame(now) {
    const dt = Math.min((now - lastTime) / 1000, 1 / 30);
    lastTime = now;

    if (resizeCanvas()) initFramebuffers();
    applyInput();
    step(dt);
    render();

    if (now - lastMove < config.IDLE_TIMEOUT_MS) {
      requestAnimationFrame(frame);
    } else {
      running = false;
      pointer.hasPrev = false;
    }
  }

  // First paint: empty ink renders as plain black, which difference leaves untouched
  resizeCanvas();
  initFramebuffers();
  render();
})();
