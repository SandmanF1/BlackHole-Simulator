// dist/blackhole.js — generado por tools/bundle.mjs (T4.5). NO editar.
// Entrada: main.js — 1 módulo(s), orden topológico (dependientes primero).
(function () {
  var __modules = Object.create(null);
  var __cache = Object.create(null);
  function __req(id) {
    if (Object.prototype.hasOwnProperty.call(__cache, id)) return __cache[id];
    var factory = __modules[id];
    if (typeof factory !== "function") throw new Error("bundle: modulo no definido: " + id);
    var mod = Object.create(null);
    __cache[id] = mod;
    factory(__req, mod);
    return mod;
  }
  __modules["main.js"] = function (__req, __exports) {
    "use strict";
    // Bootstrap de runtime (T3.2/T3.3a): script CLÁSICO autocontenido (IIFE, sin imports).
    // El bundler stub (tools/bundle.mjs) copia este archivo a dist/blackhole.js tal
    // cual; el grafo ES real (imports de gl.js/config.js/sim.js) llega con el
    // bundler de T4.5/T4.6, que reescribirá este archivo. La duplicación del
    // boilerplate GL y del bloque CFG (espejo de src/config.js) es TEMPORAL.
    //
    // Escena T3.3a: raymarching de geodésicas null por píxel — integración
    // d²r⃗/dλ² = −3M·b²·r⃗/r⁵ con b² = |r⃗×d|² congelado al inicio (mismo contrato
    // que src/gravity.js); leapfrog sympléctico. Máscara de sombra: captura
    // (r < horizonte dentro del budget) → negro puro; escape (r > R_escape con
    // velocidad radial exterior) o budget agotado → fondo. Cámara estática en el
    // plano ecuatorial mirando al origen.
    //
    // Modo sonda `?probe=N`: renderiza N frames síncronos (sin rAF), mide con
    // readPixels la fracción y el centroide de píxeles negros, el borde de la
    // sombra en la fila central y la luminancia máxima de fondo; publica en el
    // canvas: data-probe, data-ready, data-glsl-log, data-black-frac,
    // data-black-cx, data-black-cy, data-shadow-left/right, data-bg-max.
    // Override `&steps=N` (solo sonda) fija el budget de pasos para probar que el
    // uniform es efectivo.
    //
    // T3.4: las trayectorias no capturadas muestrean el campo estelar procedural
    // (hash13/starLayer, fuente canónica en src/shaders.js — espejo inline hasta
    // T4.5) por la dirección de escape normalize(vel): el rayo lenteado muestra
    // la estrella en su dirección asintótica → curvatura alrededor del BH.
    //
    // T3.5: disco de acreción en el plano ecuatorial (annulus [6, 24] M): los
    // cruces de plano se detectan por el signo de pos.z entre steps y se
    // interpolan linealmente; emisión con gradiente T ~ r^-3/4, rachas
    // deterministas y beaming doppler lineal; optically thin con descuento de
    // transmitancia. Simplificación documentada: la luz del disco solo se
    // compone en trayectorias que escapan (la máscara de sombra permanece negro
    // puro). Cámara inclinada a (8, 0, 6): r_obs = 10 M, elevación 36.87°.
    (function main() {
      'use strict';

      // Espejo temporal de src/config.js (A4: la fuente canónica vive ahí; el
      // bundler de T4.5 sustituirá este bloque por imports reales).
      const CFG = {
        M: 1,
        RS: 2,
        RENDER_STEPS: 384,     // budget de raymarching por píxel
        RENDER_STEPS_CAP: 512, // tope del loop GLSL (bound compile-time WebGL1)
        RENDER_FOCAL: 1.5,
        RENDER_DT: 0.0625,
        RENDER_ESCAPE_R: 12,
        CAM_POS: [8, 0, 6],
        CAM_WORLD_UP: [0, 0, 1],
        STAR_DENSITY: 14,
        DISK_INNER_R: 6,
        DISK_OUTER_R: 24,
        BEAMING_STRENGTH: 0.6,
      };

      // --- Vectores 3D mínimos (puros; la base de cámara se deriva aquí) ---
      const vSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
      const vCross = (a, b) => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
      ];
      const vNorm = (a) => {
        const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
        return [a[0] / l, a[1] / l, a[2] / l];
      };

      // Base de cámara: columnas = right | up | forward (direcciones mundo,
      // convención REP-103: forward = hacia el objetivo). order column-major.
      const camFwd = vNorm(vSub([0, 0, 0], CFG.CAM_POS)); // objetivo = origen
      const camRight = vNorm(vCross(camFwd, CFG.CAM_WORLD_UP));
      const camUp = vCross(camRight, camFwd);
      const CAM_BASIS = [
        camRight[0], camRight[1], camRight[2],
        camUp[0], camUp[1], camUp[2],
        camFwd[0], camFwd[1], camFwd[2],
      ];

      const VS_SOURCE = [
        'attribute vec2 aPos;',
        'void main() {',
        '  gl_Position = vec4(aPos, 0.0, 1.0);',
        '}',
      ].join('\n');

      // Raymarching null: el loop lleva bound compile-time (exigencia GLSL ES
      // 1.0); el budget efectivo lo marca el uniform uSteps con break.
      // hash13/starLayer: espejo inline de src/shaders.js (T3.4); el bundler de
      // T4.5 importará la fuente canónica y borrará esta duplicación.
      const FS_SOURCE = [
        'precision highp float;',
        'uniform vec3 uCamPos;',
        'uniform mat3 uCamBasis;',
        'uniform float uM;',
        'uniform float uHorizonR;',
        'uniform float uFocal;',
        'uniform float uEscapeR;',
        'uniform float uDt;',
        'uniform int uSteps;',
        'uniform vec2 uResolution;',
        'uniform float uStarDensity;',
        'uniform float uDiskIn;',
        'uniform float uDiskOut;',
        'uniform float uBeaming;',
        'uniform float uDiskView;',
        'float hash13(vec3 p) {',
        '  p = fract(p * 0.1031);',
        '  p += dot(p, p.zyx + 31.32);',
        '  return fract((p.x + p.y) * p.z);',
        '}',
        'vec3 starLayer(vec3 dir, float density) {',
        '  vec3 p = dir * density;',
        '  vec3 cell = floor(p);',
        '  vec3 f = p - cell;',
        '  vec3 sp = vec3(hash13(cell + 11.0), hash13(cell + 27.0), hash13(cell + 43.0));',
        '  float d = length(f - sp);',
        '  float rad = 0.06 + 0.06 * hash13(cell + 7.0);',
        '  float core = 1.0 - smoothstep(0.0, rad, d);',
        '  float mag = hash13(cell + 3.0);',
        '  float on = step(0.65, mag);',
        '  vec3 tint = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.88, 0.72), hash13(cell + 5.0));',
        '  return on * core * core * tint * (0.6 + 0.8 * mag);',
        '}',
        'vec3 diskEmit(vec3 p, vec3 rayDir, float M, float rIn, float rOut, float beamK) {',
        '  float r = length(p.xy);',
        '  if (r < rIn || r > rOut) return vec3(0.0);',
        '  float t = (r - rIn) / (rOut - rIn);',
        '  float temp = pow(rIn / r, 0.75);',
        '  float phi = atan(p.y, p.x) + 2.0 * log(r);',
        '  float streak = 0.70 + 0.50 * hash13(vec3(floor(r * 1.5), floor(phi * 4.0), 7.0));',
        '  float edge = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.88, 1.0, t));',
        '  vec3 hot = vec3(1.0, 0.92, 0.80);',
        '  vec3 mid = vec3(1.0, 0.52, 0.14);',
        '  vec3 cool = vec3(0.45, 0.10, 0.04);',
        '  vec3 col = t < 0.5 ? mix(hot, mid, t * 2.0) : mix(mid, cool, (t - 0.5) * 2.0);',
        '  vec3 phiHat = vec3(-p.y, p.x, 0.0) / r;',
        '  float beam = 1.0 - beamK * dot(phiHat, rayDir);',
        '  return col * (temp * temp) * streak * edge * beam * 0.8;',
        '}',
        'void main() {',
        '  vec2 ndc = gl_FragCoord.xy / uResolution * 2.0 - 1.0;',
        '  ndc.x *= uResolution.x / uResolution.y;',
        '  vec3 vel = normalize(uCamBasis * vec3(ndc, uFocal));',
        '  vec3 pos = uCamPos;',
        '  vec3 cv = cross(pos, vel);',
        '  float h2 = dot(cv, cv);', // b² congelado al inicio (contrato gravity.js)
        '  float captured = 0.0;',
        '  vec3 diskAcc = vec3(0.0);',
        '  float diskSeen = 0.0;',
        '  for (int i = 0; i < 512; i++) {',
        '    if (i >= uSteps) break;',
        '    float r = length(pos);',
        '    if (r < uHorizonR) { captured = 1.0; break; }',
        '    if (r > uEscapeR && dot(pos, vel) > 0.0) break;',
        '    float r2 = r * r;',
        '    vec3 acc = -3.0 * uM * h2 * pos / (r2 * r2 * r);',
        '    vec3 pPrev = pos;',
        '    float pz = pos.z;',
        '    vel += acc * uDt;',
        '    pos += vel * uDt;',
        '    if (pz * pos.z < 0.0 && diskSeen < 0.999) {', // cruce del plano ecuatorial
        '      vec3 hit = pPrev + (pos - pPrev) * (pz / (pz - pos.z));',
        '      vec3 em = diskEmit(hit, normalize(vel), uM, uDiskIn, uDiskOut, uBeaming);',
        '      diskAcc += em * max(0.0, 1.0 - diskSeen);',
        '      diskSeen = min(1.0, diskSeen + 0.6);',
        '    }',
        '  }',
        '  vec3 color;',
        '  if (uDiskView > 0.5) {', // sonda: solo emision del disco (fondo negro)
        '    color = captured > 0.5 ? vec3(0.0) : diskAcc;',
        '  } else if (captured > 0.5) {',
        '    color = vec3(0.0);', // captura: negro puro (mascara de sombra)
        '  } else {',
        '    color = vec3(0.02, 0.024, 0.06) + starLayer(normalize(vel), uStarDensity) + diskAcc;',
        '  }',
        '  gl_FragColor = vec4(color, 1.0);',
        '}',
      ].join('\n');

      const canvas = document.getElementById('screen');
      if (canvas === null || typeof canvas.setAttribute !== 'function') {
        console.error('main: canvas #screen no encontrado');
        return;
      }

      // Modo sonda: ?probe=N (N entero [0, 100000]) + override opcional &steps=N.
      // Sin match => modo rAF normal.
      const query = window.location.search;
      const probeMatch = /(?:^|[?&])probe=(\d+)(?:&|$)/.exec(query);
      const probe = probeMatch === null ? null : Number(probeMatch[1]);
      const stepsMatch = /(?:^|[?&])steps=(\d+)(?:&|$)/.exec(query);
      let stepsValue = CFG.RENDER_STEPS;
      if (stepsMatch !== null) {
        stepsValue = Math.min(Math.max(Number(stepsMatch[1]), 1), CFG.RENDER_STEPS_CAP);
      }
      // &shot=1 (solo sonda): publica el framebuffer como PNG data-URL en
      // data-shot (evidencia visual del gate; toDataURL sincrono tras el draw).
      const shotMatch = /(?:^|[?&])shot=(\d+)(?:&|$)/.exec(query);
      // &disk=1 (solo sonda): vista de solo-emisión del disco (fondo y estrellas
      // negro) para medir la cobertura del disco con data-disk-frac.
      const diskMatch = /(?:^|[?&])disk=(\d+)(?:&|$)/.exec(query);
      const diskViewValue = diskMatch !== null && Number(diskMatch[1]) !== 0 ? 1 : 0;

      canvas.width = window.innerWidth; // DPR/resize: T4.3
      canvas.height = window.innerHeight;

      const fail = (message) => {
        console.error(`main: ${message}`);
        canvas.setAttribute('data-ready', '0');
      };

      let gl = null;
      const contextAttrs = { alpha: false, antialias: false, depth: false, stencil: false };
      for (const type of ['webgl', 'experimental-webgl']) {
        gl = canvas.getContext(type, contextAttrs);
        if (gl !== null && typeof gl === 'object') break;
        gl = null;
      }
      if (gl === null) {
        fail('contexto WebGL no disponible');
        return;
      }

      // Compilación/link inline con log explícito del driver (espejo de src/gl.js).
      const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          const log = gl.getShaderInfoLog(shader) || '';
          gl.deleteShader(shader);
          throw new Error(log);
        }
        return shader;
      };

      let program;
      try {
        const vert = compile(gl.VERTEX_SHADER, VS_SOURCE);
        const frag = compile(gl.FRAGMENT_SHADER, FS_SOURCE);
        program = gl.createProgram();
        gl.attachShader(program, vert);
        gl.attachShader(program, frag);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(program) || '');
        }
        gl.deleteShader(vert);
        gl.deleteShader(frag);
      } catch (err) {
        canvas.setAttribute('data-glsl-log', String(err.message || err));
        fail(`compilación GLSL fallida — ${String(err.message || err)}`);
        return;
      }
      canvas.setAttribute('data-glsl-log', ''); // log de compilación limpio

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(program, 'aPos');
      if (!(aPos >= 0)) {
        fail("atributo 'aPos' no encontrado en el programa");
        return;
      }
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      // Localizaciones de uniforms resueltas una vez post-link (espejo de
      // uniformPipeline de src/gl.js; main.js aún no lo importa hasta T4.5).
      const loc = (name) => {
        const l = gl.getUniformLocation(program, name);
        if (l === null) fail(`uniform '${name}' optimizado fuera del programa`);
        return l;
      };
      const uCamPos = loc('uCamPos');
      const uCamBasis = loc('uCamBasis');
      const uM = loc('uM');
      const uHorizonR = loc('uHorizonR');
      const uFocal = loc('uFocal');
      const uEscapeR = loc('uEscapeR');
      const uDt = loc('uDt');
      const uSteps = loc('uSteps');
      const uResolution = loc('uResolution');
      const uStarDensity = loc('uStarDensity');
      const uDiskIn = loc('uDiskIn');
      const uDiskOut = loc('uDiskOut');
      const uBeaming = loc('uBeaming');
      const uDiskView = loc('uDiskView');
      if (uCamPos === null || uCamBasis === null || uM === null || uHorizonR === null ||
          uFocal === null || uEscapeR === null || uDt === null || uSteps === null ||
          uResolution === null || uStarDensity === null || uDiskIn === null ||
          uDiskOut === null || uBeaming === null || uDiskView === null) {
        return;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);

      const renderFrame = () => {
        gl.useProgram(program);
        gl.uniform3fv(uCamPos, CFG.CAM_POS);
        gl.uniformMatrix3fv(uCamBasis, false, CAM_BASIS);
        gl.uniform1f(uM, CFG.M);
        gl.uniform1f(uHorizonR, CFG.RS);
        gl.uniform1f(uFocal, CFG.RENDER_FOCAL);
        gl.uniform1f(uEscapeR, CFG.RENDER_ESCAPE_R);
        gl.uniform1f(uDt, CFG.RENDER_DT);
        gl.uniform1i(uSteps, stepsValue);
        gl.uniform2f(uResolution, canvas.width, canvas.height);
        gl.uniform1f(uStarDensity, CFG.STAR_DENSITY);
        gl.uniform1f(uDiskIn, CFG.DISK_INNER_R);
        gl.uniform1f(uDiskOut, CFG.DISK_OUTER_R);
        gl.uniform1f(uBeaming, CFG.BEAMING_STRENGTH);
        gl.uniform1f(uDiskView, diskViewValue);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      };

      // Sonda de máscara: readPixels completo + fracción/centroide de píxeles
      // negros (negro puro = captura; fondo nunca es 0). Solo modo sonda: la
      // asignación del buffer ocurre una vez por carga, no por frame del loop.
      const publishMask = () => {
        const w = canvas.width;
        const h = canvas.height;
        const buf = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        let black = 0;
        let cx = 0;
        let cy = 0;
        let lit = 0; // píxeles con emisión (solo modo vista-disco)
        let bgMax = 0; // luminancia máxima (canal RGB máx / 255): proxy de "hay estrellas"
        for (let y = 0; y < h; y += 1) {
          for (let x = 0; x < w; x += 1) {
            const o = (y * w + x) * 4;
            const m = Math.max(buf[o], buf[o + 1], buf[o + 2]);
            if (m > bgMax) bgMax = m;
            if (diskViewValue !== 0 && m > 8) lit += 1;
            if (buf[o] < 4 && buf[o + 1] < 4 && buf[o + 2] < 4) {
              black += 1;
              cx += x;
              cy += y;
            }
          }
        }
        const n = w * h;
        canvas.setAttribute('data-black-frac', (black / n).toFixed(4));
        canvas.setAttribute('data-black-cx', black === 0 ? '0' : ((cx / black / w) * 2 - 1).toFixed(4));
        canvas.setAttribute('data-black-cy', black === 0 ? '0' : ((cy / black / h) * 2 - 1).toFixed(4));
        canvas.setAttribute('data-bg-max', (bgMax / 255).toFixed(4));
        if (diskViewValue !== 0) {
          canvas.setAttribute('data-disk-frac', (lit / n).toFixed(4));
        }
        // Fila de referencia (T3.3b): fila central, primer/último píxel negro.
        // Convención: índice de píxel k cubre [k, k+1); el borde analítico se
        // compara en la misma convención (tools/shadow-edge.mjs).
        const py = h >> 1;
        let shadowLeft = -1;
        let shadowRight = -1;
        for (let x = 0; x < w; x += 1) {
          const o = (py * w + x) * 4;
          if (buf[o] < 4 && buf[o + 1] < 4 && buf[o + 2] < 4) {
            if (shadowLeft === -1) shadowLeft = x;
            shadowRight = x;
          }
        }
        canvas.setAttribute('data-shadow-left', String(shadowLeft));
        canvas.setAttribute('data-shadow-right', String(shadowRight));
      };

      if (probe !== null) {
        for (let i = 0; i < probe; i += 1) renderFrame();
        publishMask();
        canvas.setAttribute('data-probe', String(probe));
        canvas.setAttribute('data-ready', '1');
        if (shotMatch !== null && Number(shotMatch[1]) !== 0) {
          const url = canvas.toDataURL('image/png');
          if (typeof url === 'string' && url.startsWith('data:image/png')) {
            canvas.setAttribute('data-shot', url);
          }
        }
        return;
      }
      const loop = () => {
        renderFrame();
        window.requestAnimationFrame(loop);
      };
      window.requestAnimationFrame(loop);
      canvas.setAttribute('data-ready', '1');
    })();
  };
  __req("main.js");
})();
