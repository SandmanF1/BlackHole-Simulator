// data-rust.js — documentación Rust-First (R0–R18.1-fix) de BlackHole Simulator.
// Esquema v2, 100% offline: IIFEs que pueblan window.DOC_SITE y window.DOC_CHANGELOG
// (se carga tras data-core.js y los temas Web, antes de app.js).

(function () {
    var site = window.DOC_SITE;
    var changelog = window.DOC_CHANGELOG;
    if (!site) return;

    if (site.meta && Array.isArray(site.meta.pills)) {
      if (!site.meta.pills.some(function (p) { return p.label === 'Rama rust · Bloque A (R0–R3) cerrado'; })) {
        site.meta.pills.push({ label: 'Rama rust · Bloque A (R0–R3) cerrado', cls: 'pill-cyan' });
      }
      if (!site.meta.pills.some(function (p) { return p.label === 'Rama rust · R4–R6 cerrados'; })) {
        site.meta.pills.push({ label: 'Rama rust · R4–R6 cerrados', cls: 'pill-green' });
      }
      if (!site.meta.pills.some(function (p) { return p.label === 'Rama rust · R7–R8 cerrados'; })) {
        site.meta.pills.push({ label: 'Rama rust · R7–R8 cerrados', cls: 'pill-green' });
      }
      if (!site.meta.pills.some(function (p) { return p.label === 'v2.0-rust-refined · R9–R13 cerrados'; })) {
        site.meta.pills.push({ label: 'v2.0-rust-refined · R9–R13 cerrados', cls: 'pill-green' });
      }
      if (!site.meta.pills.some(function (p) { return p.label === 'R14–R15 · Catálogo .bhcat + Jets BZ'; })) {
        site.meta.pills.push({ label: 'R14–R15 · Catálogo .bhcat + Jets BZ', cls: 'pill-green' });
      }
      site.meta.searchPlaceholder = 'Buscar en Rust R0–R15, Núcleo Físicas, Interface o Render y visuales...';
      if (Array.isArray(site.meta.originalDocs)) {
        ['PLAN.md', 'verify-rust.sh', 'tests/fixtures/oracle-v1.json', 'crates/bh-render/src/pipeline.rs', 'crates/bh-native/src/probe.rs', 'crates/bh-frontend-core/src/keymap.rs', 'crates/bh-frontend-core/src/settings.rs', 'crates/bh-frontend-core/src/input.rs', 'crates/bh-native/src/app.rs', 'assets/shaders/scene.wgsl', 'crates/bh-ref-cpu/src/tracer.rs', 'crates/bh-ref-cpu/src/validation.rs', 'crates/bh-physics/src/kerr3d.rs', 'crates/bh-physics/src/rk45.rs', 'crates/bh-physics/src/tetrad.rs', 'crates/bh-physics/src/spectrum.rs', 'crates/bh-grmhd/src/format.rs', 'crates/bh-grmhd/src/sequence.rs', 'crates/bh-grmhd/src/torus.rs', 'crates/bh-render/src/fluid2d.rs', 'assets/shaders/fluid2d_step.wgsl', 'crates/bh-web/src/lib.rs', 'tools/hdf5_to_bhvol.py'].forEach(function (d) {
          if (site.meta.originalDocs.indexOf(d) === -1) site.meta.originalDocs.push(d);
        });
      }
    }

    if (Array.isArray(site.navGroups) && !site.navGroups.some(function (g) { return g.id === 'rust'; })) {
      site.navGroups.push({ id: 'rust', label: 'Rust-First' });
    }

    if (site.overview) {
      var rustDesc = ' Rama rust activa (2026-12-17): Bloque A completo (R0–R3) con workspace de 7 crates, wrapper tools/cargo.sh, fixture oracle-v1.json (12 casos / 212 semillas), port completo de los 13 módulos de física f64 a crates/bh-physics con paridad |Δ| ≤ 1e-12, pipeline wgpu HDR de 5 pasadas con sonda headless Vulkan nativa RX 7600, además de R3 cerrado: bh-frontend-core (keymap/settings/input wasm32-safe), app nativa interactiva winit+egui-wgpu con persistencia JSON y --bench (64.1 FPS a 780×580 / 17.7 FPS a 1920×1080 en RX 7600), limpieza de legado JS, default_fonts en egui, sanitización HDR/presets de spin e integrador Kerr 3D con Carter Q y Lense-Thirring.';
      rustDesc += ' Bloque B R4–R6 cerrado (2026-12-17): bh-ref-cpu f64+rayon (RK4 orden 3.998/4.004, deriva nula Kerr ~3e-14, constantes E/Lz/Q 1e-16..1e-14), kerr3d Boyer–Lindquist en tiempo de Mino + Carter Q con rk45 adaptativo (anillos de fotones n≥2) y tétrada ZAMO ortonormal (<1e-13) con aberración/Doppler y tensor de marea, y LUT espectral Planck f64→Rgba32Float de 1024 muestras en ln(T) [300 K, 1e7 K] con error <1e-3, textureLoad+mix wasm32-safe y benchmark RX 7600 780×580 64.1→117.7 FPS / 1080p 17.7→32.9 FPS.';
      rustDesc += ' Bloque B/C R7–R8 cerrado (2026-12-17): pipeline GRMHD .bhvol BHVOL001/BHVOL002 con toro Fishbone–Moncrief solenoidal (div B < 1e-12), presets SANE t=800..4000 M y MAD t=1500..4700 M, cargador .bhvol, 3 modos de evolución (KinematicAnalytic, Grmhd4D, LiveFluid2D), solver hidrodinámico 2D MUSCL+MC HLLE 256×256 en Compute Shader WGSL sin relajación interior, flujo externo grumoso, disco delgado H/R=0.025 con cruce ecuatorial seguro y 3 estilos de gas con Planck intacto; pestaña Avanzado; benchmark RX 7600 LiveFluid2D 274.1 FPS @ 780×580 / 77.2 FPS @ 1080p; overlays pedagógicos r+/r_ph/ISCO/sombra, exportación CSV/JSON y puente binario WASM bh-web.';
      if (typeof site.overview.desc === 'string' && site.overview.desc.indexOf('Rama rust activa') === -1) {
        site.overview.desc += rustDesc;
      }
      if (Array.isArray(site.overview.stats)) {
        site.overview.stats.push(
          { value: '7 crates', label: 'workspace Rust (R0)', sub: 'bh-physics · bh-render · bh-frontend-core · bh-ref-cpu · bh-grmhd · bh-native · bh-web' },
          { value: '13/13', label: 'módulos de física portados (R1)', sub: 'crates/bh-physics en f64 · paridad con src/physics/' },
          { value: '12/212', label: 'oráculo cruzado R1', sub: 'oracle-v1.json · |Δ| ≤ 1e-12 · doble replay SHA-256' },
          { value: '5 pasadas', label: 'pipeline HDR wgpu (R2)', sub: 'scene rgba16float → bright → blur H → blur V → compose ACES' },
          { value: '0.0399', label: 'paridad visual 780×441 (R2.3)', sub: 'Vulkan nativo RX 7600 · borde [324,455] · disco 0.5376 · spin 3.54' },
          { value: 'R3.1', label: 'bh-frontend-core puro (R3)', sub: 'keymap · settings · input wasm32-safe sin DOM ni wgpu' },
          { value: 'winit+egui', label: 'app nativa interactiva (R3.2)', sub: 'panel científico · persistencia JSON · captura PNG · --bench' },
          { value: '64.1 FPS', label: 'bench RX 7600 · 780×580 (R3.3)', sub: '15.60 ms/frame · 120 frames · calidad Media 384 pasos' },
          { value: '17.7 FPS', label: 'bench RX 7600 · 1920×1080 (R3.3)', sub: '56.52 ms/frame · Planck 32-nodos por sub-muestra → LUT en R6' },
          { value: 'Kerr 3D', label: 'Carter Q + Lense-Thirring (R3.3-fix3)', sub: 'nullAccelKerr + frameDragOmega · a*=0.98 ratio 3.68 · black_frac 0.0377' },
          { value: 'RK4 3.998/4.004', label: 'bh-ref-cpu f64+rayon (R4)', sub: 'deriva nula Kerr ~3e-14 · ΔE/E 6.97e-16 · ΔQ/Q 1.06e-14' },
          { value: 'kerr3d + rk45', label: 'Kerr 3D BL Mino + tétrada ZAMO (R5)', sub: 'Carter E/Lz/Q · anillos n≥2 · ortonormal <1e-13 · aberración/Doppler + marea' },
          { value: '117.7 FPS', label: 'LUT Planck + bench RX 7600 (R6)', sub: '1024 muestras ln(T) [300 K,1e7 K] · error <1e-3 · 1080p 32.9 FPS' },
          { value: 'BHVOL001/002', label: 'pipeline GRMHD .bhvol (R7)', sub: 'toro Fishbone–Moncrief solenoidal · div B < 1e-12 · SANE/MAD multi-frame' },
          { value: '3 modos', label: 'evolución dinámica (R7.4–R7.7)', sub: 'KinematicAnalytic · Grmhd4D · LiveFluid2D MUSCL+MC HLLE 256×256' },
          { value: '274.1 FPS', label: 'LiveFluid2D bench RX 7600 (R7.7)', sub: '780×580 3.65 ms · 1920×1080 12.96 ms (77.2 FPS)' },
          { value: 'R8.1–R8.2', label: 'overlays + CSV/JSON + bh-web (R8)', sub: 'r+/r_ph/ISCO/sombra · puente binario WASM 32 B / 192 B · cierre documental' },
          { value: 'AgX + Kawase', label: 'post-proceso HDR cinematográfico (R9)', sub: 'tonemapping AgX · exposición EV · pirámide PSF 4 niveles · AA en b_crit' },
          { value: '9 presets', label: 'catálogo astrofísico + JSON (R10)', sub: 'Schwarzschild · Thorne · Kerr retrógrado/NHEK · Cyg X-1 · Sgr A* · M87* · Censura Cósmica' },
          { value: '59.9–70.3 FPS', label: 'bench RX 7600 · 1920×1080 nativo (R11)', sub: 'Analytic 23.0→59.9 FPS (2.6×) · GRMHD 32.9→66.6 FPS (2.0×) · Fluid2D 70.3 FPS' },
          { value: 'Sincrotrón + Web', label: 'GRMHD EHT + harness bh-web (R12–R13)', sub: 'j_ν(n_e,T_e,|B|) ópticamente delgado · malla MKS 128×96×64 · bh_web.wasm + WebGPU' },
          { value: '40k .bhcat', label: 'catálogo estelar + Vía Láctea J2000 (R14)', sub: 'BHCAT001 cubemap 6×64×64 · PSF 1–2 px + LUT Planck · polvo fractal enrojecido' },
          { value: 'Jets BZ + 14 clases', label: 'jets relativistas y clases AGN (R15)', sub: 'Blandford–Znajek δ^(3+α) spine–sheath · Cuásar · Blázar · Microcuásar · Megamáser · Sin disco' }
        );
      }
      if (Array.isArray(site.overview.callouts)) {
        if (!site.overview.callouts.some(function (c) { return c.title && c.title.indexOf('R14–R15') !== -1; })) {
          site.overview.callouts.unshift({
            kind: 'gold',
            title: 'Expansión R14–R15 — Catálogo Estelar Real, Jets Relativistas y 14 Clases Astrofísicas (2026-12-17)',
            html: '<strong>R14–R15 cerrados:</strong> <strong>R14</strong> formato binario <code>BHCAT001</code> indexado en cubemap <code>6×64×64</code> (<code>star_catalog.rs</code> <code>wasm32</code>-safe + <code>tools/build_star_catalog.py</code> para HYG v3 / Gaia DR3 + 40 000 estrellas J2000 embebidas), búsqueda 3×3 en GPU con PSF puntual 1–2 px, colorimetría Planck y Vía Láctea fotográfica J2000 con polvo fractal enrojecido (translúcido a 100% opaco) y micro-estrellas granulares. <strong>R15</strong> módulo volumétrico de <strong>jets relativistas Blandford–Znajek</strong> (<code>SceneUniforms</code> 240 B, potencia ∝ Ω<sub>H</sub>² = (a*/2r₊)², colimación parabólica <em>spine–sheath</em> y beaming Doppler <code>I_obs ∝ δ^(3+α)</code>) + <strong>14 presets agrupados por categoría</strong>: <code>Sin Disco (Lente Pura)</code>, <code>Cuásar (QSO)</code>, <code>Blázar (3C 273)</code>, <code>Microcuásar (GRS 1915+105)</code>, <code>Disco Megamáser (NGC 4258)</code>, <code>Sgr A*</code>, <code>M87*</code>, <code>Cyg X-1</code> y laboratorio. Además, <code>LiveFluid2D</code> ahora arranca por defecto en <strong>Supernova / Nebulosa (Fallback)</strong> con colapso vertical 3D. Benchmark RX 7600 <code>1080p</code>: <strong>56.1–70.3 FPS</strong>; <code>./verify-rust.sh</code> verde (0 warnings, 12/12 regresiones GPU, <code>wasm32</code> OK).'
          });
        }
        if (!site.overview.callouts.some(function (c) { return c.title && c.title.indexOf('v2.0-rust-refined') !== -1; })) {
          site.overview.callouts.unshift({
            kind: 'gold',
            title: 'Ciclo de refinamiento v2.0-rust-refined — R9–R13 cerrados (2026-12-17)',
            html: '<strong>R9–R13 cerrados sobre la rama rust:</strong> <strong>R9</strong> tonemapping <strong>AgX</strong> por defecto (vs ACES) con exposición EV y auto-exposición logarítmica suave, pirámide PSF de lente <strong>Dual-Kawase de 4 niveles</strong> (<code>W/2..W/16</code> en <code>Rgba16Float</code>), estratos keplerianos log-polares y AA selectivo alrededor de <code>b_crit</code>. <strong>R10</strong> catálogo de 9 presets astrofísicos calibrados (<code>Schwarzschild 75°</code>, <code>Thorne 82°</code>, <code>Kerr retrógrado ISCO 8.7 M</code>, <code>Kerr extremal NHEK</code>, <code>Super-extremal</code> bloqueado por Censura Cósmica, <code>Cyg X-1 27°</code>, <code>Sgr A* a*=0.50 30°</code>, <code>M87* a*=0.90 17°</code>, <code>Anillos de fotones 88°</code>) y perfiles JSON por archivo en <code>~/.config/blackhole-sim/presets/*.json</code>. <strong>R11</strong> empty-space skipping + paso geodésico adaptativo + RK2 en campo lejano + terminación temprana exacta tras periastro + escala interna <code>0.50×–1.00×</code> (perfiles <code>Interactivo 0.75×</code> / <code>Científico 1.0×</code> / <code>Captura Alta</code>): en RX 7600 <code>1920×1080</code> nativo <code>KinematicAnalytic</code> sube de <strong>23.0 → 59.9 FPS (2.6×)</strong>, <code>Grmhd4D</code> de <strong>32.9 → 66.6 FPS (2.0×)</strong> y <code>LiveFluid2D</code> alcanza <strong>70.3 FPS</strong> (229–247 FPS en 780×580). <strong>R12</strong> canal de emisión <strong>sincrotrón térmica relativista</strong> ópticamente delgada (<code>j_ν ∝ n_e B² θ_e² exp(-1.8899 X^(1/3))</code>, <code>I_obs = g³ j_ν ds</code>) seleccionable en <code>Grmhd4D</code> + re-muestreo polar estirado MKS (<code>--polar-stretch</code>, <code>--generate-mri-fixture 128×96×64</code>) en <code>tools/hdf5_to_bhvol.py</code>. <strong>R13</strong> harness WebGPU/WASM en <code>web-harness/</code> + <code>tools/build-wasm.sh</code> validado contra <code>bh_web.wasm</code> (<code>wasm32-unknown-unknown --release</code>).'
          });
        }
        if (!site.overview.callouts.some(function (c) { return c.title && c.title.indexOf('cierre de R7 y R8') !== -1; })) {
          site.overview.callouts.unshift({
            kind: 'gold',
            title: 'Rama rust — cierre de R7 y R8 (2026-12-17)',
            html: '<strong>Bloques B y C completos: R7 y R8 cerrados.</strong> <strong>R7</strong> pipeline GRMHD <code>.bhvol</code> (<code>BHVOL001</code> 64 B / <code>BHVOL002</code> multi-frame) en <code>bh-grmhd</code> (<code>wasm32</code>-safe, 0 deps C): toro Fishbone–Moncrief magnetizado solenoidal con <code>div B &lt; 1e-12</code>, presets <code>Toro FM</code>, <code>SANE t=800..4000 M</code> y <code>MAD t=1500..4700 M</code>, conversor offline <code>tools/hdf5_to_bhvol.py</code> (HARM3D/Athena++/BHAC), cargador <code>.bhvol</code> y 3 modos de evolución dinámica: <code>KinematicAnalytic</code> (advección Kerr dual-phase + hotspots), <code>Grmhd4D</code> (doble textura 3D <code>Rgba16Float</code> + interpolación advectada por Ω<sub>Kerr</sub>, timeline) y <code>LiveFluid2D</code> (solver hidrodinámico 2D conservativo <strong>MUSCL + limitador MC + flujos HLLE</strong> en Compute Shader WGSL, malla polar logarítmica <code>256×256</code> <code>Rgba16Float</code>, potencial efectivo Kerr, viscosidad α Shakura–Sunyaev, frontera absorbente en ISCO, <strong>sin relajación interior</strong> — solo compresión/viscosidad y enfriamiento Stefan–Boltzmann —, flujo externo grumoso en <code>r &gt; 0.9 r_max</code>, tope CFL 64 sub-pasos/frame anti-TDR). Render con disco delgado físico <code>H/R = 0.025</code> (rango 0.008..0.20), cruce ecuatorial seguro con sub-ventana local de 6 muestras, borde radial suave, opacidad del gas, 3 estilos de gas (<code>Planck científico</code> por defecto, <code>Medio texturizado</code> y <code>Falso color EHT</code>) preservando <code>T_obs = g T_em</code> e <code>I_obs = g⁴ I_em</code>, jitter IGN anti-aliasing y pestaña <strong>Básico / Avanzado</strong>. Benchmark RX 7600 <code>--release</code> (60 frames, Media 384 pasos): <code>KinematicAnalytic</code> 81.8 / 23.0 FPS, <code>Grmhd4D</code> 128.2 / 32.9 FPS y <code>LiveFluid2D</code> <strong>274.1 FPS @ 780×580</strong> (3.65 ms) / <strong>77.2 FPS @ 1920×1080</strong> (12.96 ms). <strong>R8</strong> overlays pedagógicos vectoriales conmutables (<code>r₊</code> con escala en km, <code>r_ph</code>, <code>r_ISCO(a*)</code> y contorno analítico de sombra <code>b_crit</code>), exportación de telemetría completa CSV/JSON y puente binario WASM en <code>bh-web</code>: <code>WebMetricSummary</code> <code>#[repr(C)]</code> 32 B, <code>scene_uniforms_bytes</code> 192 B, <code>validate_bhvol_bytes</code> y ABI C mínima (<code>bh_web_shader_count</code>, <code>bh_web_scene_uniforms_size</code>, <code>bh_web_kerr_horizon_r</code>, <code>bh_web_kerr_isco_r</code>). R8.2 sincronizó esta documentación y cerró la verificación integral. <code>./verify-rust.sh</code> verde con 0 warnings (<code>wasm32</code> OK).'
          });
        }
        if (!site.overview.callouts.some(function (c) { return c.title && c.title.indexOf('cierre de R4, R5 y R6') !== -1; })) {
          site.overview.callouts.unshift({
            kind: 'gold',
            title: 'Rama rust — cierre de R4, R5 y R6 (2026-12-17)',
            html: '<strong>Bloque B avanzado: R4, R5 y R6 cerrados</strong> (siguiente hito R7 GRMHD offline). <strong>R4</strong> <code>bh-ref-cpu</code> en <code>f64</code> + <code>rayon</code>: trazador CPU multihilo <code>tracer.rs</code> (exportación PNG ACES + binario HDR <code>"BHHDR001"</code> <code>f32</code>, métricas <code>L₂/L∞</code>, paridad de sombra <code>black_frac ≈ 0.0401</code>) y suite <code>validation.rs</code> (5 tests): convergencia RK4 <code>Δλ = 0.2 → 0.1 → 0.05</code> errores <code>3.688e-7 → 2.308e-8 → 1.438e-9</code> con orden empírico <strong>3.998 / 4.004</strong>; deriva de condición nula Kerr <code>3.11e-14</code>–<code>3.98e-14</code> (<code>a* ∈ {0, 0.5, 0.9, 0.99}</code>); deriva de constantes <code>ΔE/E = 6.97e-16</code>, <code>ΔL_z/L_z = 5.15e-15</code>, <code>ΔQ/Q = 1.06e-14</code>. <strong>R5</strong> <code>kerr3d</code>, <code>rk45</code> y <code>tetrad</code> en <code>bh-physics</code> (<code>wasm32</code>-safe, 34 tests en <code>bh-physics</code>): geodésicas Kerr 3D exactas en Boyer–Lindquist con tiempo de Mino y constantes de Carter <code>(E, L_z, Q)</code> (<code>|g_μν k^μ k^ν| &lt; 1e-11</code> en 3D fuera del ecuador para <code>a* ∈ [0, 0.998]</code>), RK45 adaptativo Dormand–Prince resolviendo anillos de fotones <code>n ≥ 2</code> cerca de <code>b_crit</code> con reflexión polar limpia y captura en <code>r₊</code>, tétrada ZAMO ortonormal <code>&lt; 1e-13</code> + aberración/Doppler + tensor de marea sin traza. <strong>R6</strong> disco Kerr físico + LUT espectral Planck <code>f64</code> → GPU: <code>build_planck_lut_rgba32f()</code> en <code>spectrum.rs</code> (1024 muestras, eje logarítmico <code>ln(T) ∈ [300 K, 1e7 K]</code>, cromaticidad normalizada separada de <code>I_obs = g⁴ I_em</code>, error relativo <code>&lt; 1e-3</code>), subida <code>Rgba32Float</code> en <code>pipeline.rs</code>, interpolación manual <code>textureLoad + mix</code> en <code>scene.wgsl</code> (sin <code>FLOAT32_FILTERABLE</code>, 100% <code>wasm32</code>-safe), Page–Thorne/NT + transferencia emisión/absorción + hotspots con retardo de tiempo de vuelo. Benchmark RX 7600 (<code>--release</code>, 120 frames, Media 384 pasos): <code>780×580</code> <strong>64.1 → 117.7 FPS</strong> (<code>15.60 → 8.50 ms</code>, +84%); <code>1920×1080</code> <strong>17.7 → 32.9 FPS</strong> (<code>56.52 → 30.37 ms</code>, +86%). <code>./verify-rust.sh --bench</code> verde con 0 warnings (<code>wasm32</code> OK).'
          });
        }
        if (!site.overview.callouts.some(function (c) { return c.title && c.title.indexOf('cierre de R3 y Bloque A') !== -1; })) {
          site.overview.callouts.unshift({
            kind: 'gold',
            title: 'Rama rust — cierre de R3 y Bloque A completo (2026-12-17)',
            html: '<strong>R3 / Bloque A cerrado</strong> en CHECKPOINT <code>STOP-3</code>: <strong>R3.1</strong> <code>bh-frontend-core</code> consolidó <code>keymap</code> (validación, conflictos, remapeo, JSON), <code>settings</code> (spin, masa, calidad, toggles científicos) e <code>input</code> (<code>InputState</code> → <code>ControlFrame</code> → <code>ThrustCommands</code>), 100% <code>wasm32</code>-safe sin DOM ni <code>wgpu</code> (5 tests); <strong>R3.2</strong> app nativa interactiva en <code>crates/bh-native/src/app.rs</code> con <code>winit 0.30</code> + <code>wgpu 30</code> + <code>egui-wgpu/egui-winit 0.38</code>, panel científico, telemetría, cámara libre/nave, persistencia JSON (<code>~/.config/blackhole-sim/</code>), captura PNG y modo <code>--bench</code>; <strong>R3.3</strong> retirados archivos JS/WASM legacy (versión Web intacta en <code>master@48bd6d0</code>), <code>verify-rust.sh</code> con chequeo de unicidad <code>wgpu</code> (<code>cargo tree -d --depth 0</code>) y bandera <code>--bench</code>: RX 7600 / Vulkan <code>780×580</code> <strong>15.60 ms/frame (64.1 FPS)</strong> y <code>1920×1080</code> <strong>56.52 ms/frame (17.7 FPS)</strong> (cuello de botella Planck 32-nodos por sub-muestra, optimización con LUTs en R6). <strong>R3.3-fix</strong> habilitó <code>default_fonts</code> en <code>egui</code> (glifos <code>▯</code> por <code>FontDefinitions</code> vacío) + test <code>egui_default_fonts_are_embedded</code>; <strong>R3.3-fix2</strong> corrigió NaN/Inf/overflow <code>f16</code> en la rama Kerr de <code>assets/shaders/scene.wgsl</code>, añadió sanitización en <code>scene/bright/compose.wgsl</code>, presets <code>SPIN_PRESETS</code> (<code>0.0, 0.5, 0.9, 0.98, 0.998</code>) y test <code>kerr_high_spin_low_quality_has_zero_nan_or_inf_in_scene</code>; <strong>R3.3-fix3</strong> sustituyó la rama Kerr 2D cilíndrica (ignoraba Carter <code>Q</code> y gravedad en <code>z</code>) por integrador 3D <code>nullAccelKerr</code> con potencial radial de Kerr + Carter <code>Q</code> y arrastre de marcos <code>frameDragOmega</code> (Lense-Thirring), verificado en <code>1280×720 a*=0.98</code>: arco continuo, sombra en «D» real (<code>ratio=3.68</code>, <code>black_frac=0.0377</code> vs <code>0.0399</code> Schwarzschild). <code>./verify-rust.sh</code> verde con 0 warnings (<code>wasm32</code> OK). <strong>Bloque A completo; rama detenida en STOP-3</strong> antes de iniciar Bloque B (R4–R7).'
          });
        }
        if (!site.overview.callouts.some(function (c) { return c.title && c.title.indexOf('cierre de R0, R1 y R2') !== -1; })) {
          site.overview.callouts.unshift({
            kind: 'gold',
            title: 'Rama rust — cierre de R0, R1 y R2 (2026-12-16)',
            html: '<strong>R2 cerrado</strong> (rama <code>rust</code>): <strong>R2.1</strong> uniforms <code>#[repr(C)]</code> (<code>SceneUniforms</code> 160 B, <code>BrightUniforms</code> 16 B, <code>BlurUniforms</code> 16 B, <code>ComposeUniforms</code> 32 B) verificados con <code>offset_of!</code> contra <code>src/render/uniforms.js</code> y cámara pura portada en <code>crates/bh-render/src/camera.rs</code>; <strong>R2.2</strong> <code>Renderer</code> HDR de 5 pasadas (<code>scene rgba16float</code> → <code>bright</code> → <code>blur H</code> → <code>blur V</code> → <code>compose ACES</code>), resize dinámico y readback offscreen (<code>create_offscreen_target</code>, <code>encode_readback</code>, <code>strip_row_padding</code>) en <code>crates/bh-render/src/pipeline.rs</code>, sin <code>winit</code> ni <code>std::fs</code>; <strong>R2.3</strong> sonda headless <code>bh-native --probe</code> sobre Vulkan nativo RX 7600 (con fallback software y exportación PNG <code>--out</code>) y regresión <code>crates/bh-native/tests/probe_regression.rs</code>. Paridad medida: <code>780×441</code> <code>frac=0.0399</code>, borde <code>[324,455]</code> (analítico <code>[323.4,455.6]</code>), disco <code>0.5376</code>, spin ratio <code>3.54</code>; <code>780×580</code> <code>frac=0.0524</code>, borde <code>[303,476]</code>, spin ratio <code>3.59</code>; <code>1920×1080</code> <code>frac=0.0397</code>, borde <code>[798,1121]</code>, spin ratio <code>3.53</code>. <code>./verify-rust.sh</code> verde con 0 warnings (<code>wasm32</code> OK).'
          });
        }
        site.overview.callouts.unshift({
          kind: 'gold',
          title: 'Rama rust — cierre de R0 y R1 (2026-12-16)',
          html: 'Rama <code>rust</code> creada desde <code>master@48bd6d0</code>. <strong>R0 cerrado:</strong> workspace de 7 crates (<code>bh-physics</code>, <code>bh-render</code>, <code>bh-frontend-core</code>, <code>bh-ref-cpu</code>, <code>bh-grmhd</code>, <code>bh-native</code>, <code>bh-web</code>; <code>wasm/frontend</code> excluido en R0–R2), wrapper obligatorio <code>tools/cargo.sh</code> con <code>CARGO_TARGET_DIR</code> externo, fixture <code>tests/fixtures/oracle-v1.json</code> (12 casos / 212 semillas, <code>sha256=326873a797207a0d80a1346577ac4e205438d9f6e2e101f3e31d8ecff8b1bc94</code>), <code>wgpu 30.0.2</code> único y assets WGSL embebidos vía <code>include_str!</code>. <strong>R1 cerrado:</strong> los 13 módulos de <code>src/physics/</code> portados a <code>crates/bh-physics/src/</code> en <code>f64</code> (R1.1 <code>units</code>, <code>config</code>, <code>rng</code>, <code>vec</code>, <code>checks</code>; R1.2 <code>gravity</code>, <code>kerr</code>, <code>integrator</code>, <code>spectrum</code>; R1.3 <code>state</code>, <code>observables</code>, <code>ship</code>, <code>sim</code>) con suite de integración <code>crates/bh-physics/tests/oracle_parity.rs</code> contra <code>oracle-v1.json</code>: 12 casos / 212 semillas con <code>|Δ| ≤ 1e-12</code>. <code>./verify-rust.sh</code> verde con 0 warnings (27 unit tests + oráculo cruzado, clippy <code>-D warnings</code> y <code>wasm32</code> OK).'
        });
      }
      if (Array.isArray(site.overview.catalog) && !site.overview.catalog.some(function (c) { return c.viewId === 'sec-rust-r0-r2'; })) {
        site.overview.catalog.unshift({
          viewId: 'sec-rust-r0-r2',
          title: 'Rust-First · R0–R8 (Bloques A, B y C completos)',
          sub: 'Cargo workspace · tools/cargo.sh · oracle-v1.json · bh-physics f64 · wgpu HDR 5 pasadas · probe Vulkan · bh-frontend-core · app nativa winit+egui · --bench · Kerr 3D Carter Q + LT · bh-ref-cpu f64+rayon · kerr3d/rk45/tetrad ZAMO · LUT Planck Rgba32Float · GRMHD .bhvol BHVOL001/002 · 3 modos dinámicos · LiveFluid2D MUSCL+MC HLLE 256×256 · overlays pedagógicos · CSV/JSON · puente WASM bh-web',
          desc: 'Rama rust activa con Bloques A, B y C completos (R0–R8): R7 pipeline GRMHD .bhvol (BHVOL001/BHVOL002, toro Fishbone–Moncrief solenoidal div B < 1e-12, presets SANE t=800..4000 M / MAD t=1500..4700 M, cargador .bhvol), 3 modos de evolución dinámica (KinematicAnalytic, Grmhd4D, LiveFluid2D), solver hidrodinámico 2D MUSCL+MC HLLE 256×256 en Compute Shader WGSL sin relajación interior, flujo externo grumoso, disco delgado H/R=0.025 con cruce ecuatorial seguro, 3 estilos de gas con Planck intacto, pestaña Avanzado y benchmark RX 7600 LiveFluid2D 274.1 FPS @ 780×580 / 77.2 FPS @ 1080p; R8 overlays pedagógicos r+/r_ph/ISCO/sombra, exportación CSV/JSON y puente binario WASM bh-web.',
          badge: 'inline · 36 ítems',
          accent: '#fb923c'
        });
      }
    }

    if (Array.isArray(site.sections) && !site.sections.some(function (s) { return s.id === 'sec-rust-r0-r2'; })) {
      site.sections.push({
        id: 'sec-rust-r0-r2',
        group: 'rust',
        navLabel: 'Rust R0–R8',
        icon: '🦀',
        accent: '#fb923c',
        kicker: 'RAMA rust · BLOQUES A, B Y C CERRADOS (R0–R8) · RUST-FIRST + WGPU + NÚCLEO WASM32-SAFE',
        title: 'Rust-First · R0–R8 (Bloques A, B y C completos)',
        desc: 'Rama rust con Bloques A, B y C completos (R0–R8): workspace Cargo de 7 crates con wrapper tools/cargo.sh y fixture congelado del oráculo (oracle-v1.json, 12/212), port completo de los 13 módulos de src/physics/ a crates/bh-physics en f64 con paridad |Δ| ≤ 1e-12, pipeline wgpu HDR de 5 pasadas con readback offscreen y sonda headless bh-native --probe sobre Vulkan nativo RX 7600, R3 (bh-frontend-core keymap/settings/input wasm32-safe, app nativa interactiva winit+egui-wgpu con persistencia JSON y --bench, retiro de legado JS, unicidad wgpu, default_fonts egui, sanitización HDR/presets e integrador Kerr 3D con Carter Q y Lense-Thirring), R4 bh-ref-cpu f64+rayon (RK4 orden 3.998/4.004, deriva nula Kerr ~3e-14, constantes E/Lz/Q 1e-16..1e-14), R5 kerr3d Boyer–Lindquist en tiempo de Mino + Carter Q, rk45 adaptativo (anillos de fotones n≥2) y tétrada ZAMO ortonormal <1e-13 con aberración/Doppler y tensor de marea, R6 LUT espectral Planck f64→Rgba32Float de 1024 muestras en ln(T) [300 K,1e7 K] (error <1e-3, textureLoad+mix wasm32-safe) con benchmark RX 7600 780×580 64.1→117.7 FPS y 1080p 17.7→32.9 FPS, R7 pipeline GRMHD .bhvol (BHVOL001/BHVOL002, toro Fishbone–Moncrief solenoidal div B < 1e-12, presets SANE t=800..4000 M / MAD t=1500..4700 M, cargador .bhvol, 3 modos KinematicAnalytic / Grmhd4D / LiveFluid2D, solver hidrodinámico 2D MUSCL+MC HLLE 256×256 en Compute Shader WGSL sin relajación interior, flujo externo grumoso, disco delgado H/R=0.025 con cruce ecuatorial seguro, 3 estilos de gas con Planck intacto, pestaña Avanzado, benchmark RX 7600 LiveFluid2D 274.1 FPS @ 780×580 / 77.2 FPS @ 1080p) y R8 (overlays pedagógicos r+/r_ph/ISCO/sombra, exportación CSV/JSON y puente binario WASM bh-web).',
        pills: [
          { label: '7 crates en workspace', cls: 'pill-cyan' },
          { label: 'oracle-v1.json · 12/212', cls: 'pill-green' },
          { label: '13 módulos f64 portados', cls: 'pill-cyan' },
          { label: '|Δ| ≤ 1e-12', cls: 'pill-green' },
          { label: 'HDR wgpu · 5 pasadas', cls: 'pill-cyan' },
          { label: 'Probe RX 7600 · frac 0.0399', cls: 'pill-green' },
          { label: 'R3.1 keymap/settings/input', cls: 'pill-cyan' },
          { label: 'R3.2 app nativa winit+egui', cls: 'pill-cyan' },
          { label: 'R3.3 bench 64.1 / 17.7 FPS', cls: 'pill-green' },
          { label: 'Kerr 3D · Carter Q + LT', cls: 'pill-green' },
          { label: 'R4 RK4 3.998/4.004 · deriva ~3e-14', cls: 'pill-green' },
          { label: 'R5 kerr3d Mino + rk45 + ZAMO', cls: 'pill-cyan' },
          { label: 'R6 LUT Planck 1024 · 117.7 FPS', cls: 'pill-green' },
          { label: 'R7 GRMHD .bhvol · 3 modos', cls: 'pill-cyan' },
          { label: 'LiveFluid2D MUSCL+MC HLLE 256×256', cls: 'pill-green' },
          { label: 'R7.7 bench 274.1 / 77.2 FPS', cls: 'pill-green' },
          { label: 'R8 overlays + CSV/JSON + bh-web', cls: 'pill-cyan' },
          { label: 'verify-rust.sh 0 warnings', cls: 'pill-dim' }
        ],
        callouts: [
          {
            kind: 'gold',
            title: 'Estado de la rama rust: R7 y R8 cerrados — Bloques A, B y C completos (2026-12-17)',
            html: '<strong>R7 y R8 cerrados; rama rust completa (R0–R8).</strong> <strong>R7</strong> <code>.bhvol</code> <code>BHVOL001</code>/<code>BHVOL002</code> (cabecera 64 B, toro Fishbone–Moncrief solenoidal con <code>div B &lt; 1e-12</code>, presets <code>SANE t=800..4000 M</code> y <code>MAD t=1500..4700 M</code>, conversor <code>hdf5_to_bhvol.py</code>, cargador <code>.bhvol</code>), texturas 3D <code>Rgba16Float</code> con ray-marching volumétrico relativista, toggle GRMHD ↔ disco analítico, 3 modos de evolución (<code>KinematicAnalytic</code>, <code>Grmhd4D</code>, <code>LiveFluid2D</code>), solver 2D <strong>MUSCL + limitador MC + flujos HLLE</strong> <code>256×256</code> en Compute Shader WGSL sin relajación interior, flujo externo grumoso, disco delgado <code>H/R=0.025</code> con cruce ecuatorial seguro, 3 estilos de gas con Planck intacto, pestaña <strong>Avanzado</strong> y benchmark RX 7600: <code>LiveFluid2D</code> <strong>274.1 FPS @ 780×580</strong> / <strong>77.2 FPS @ 1080p</strong>. <strong>R8</strong> overlays pedagógicos <code>r₊/r_ph/ISCO/sombra</code>, exportación CSV/JSON y puente binario WASM <code>bh-web</code>. <code>./verify-rust.sh</code> verde con 0 warnings (<code>wasm32</code> OK).'
          },
          {
            kind: 'gold',
            title: 'Estado de la rama rust: R4, R5 y R6 cerrados (2026-12-17)',
            html: '<strong>R4, R5 y R6 cerrados</strong> (Bloque B parcial; siguiente hito <strong>R7 GRMHD offline</strong>). <strong>R4</strong> <code>bh-ref-cpu</code> <code>f64</code> + <code>rayon</code>: <code>tracer.rs</code> (PNG ACES + binario HDR <code>"BHHDR001"</code> <code>f32</code>, métricas <code>L₂/L∞</code>, paridad de sombra <code>black_frac ≈ 0.0401</code>) y <code>validation.rs</code> (5 tests): convergencia RK4 <code>3.688e-7 → 2.308e-8 → 1.438e-9</code> con orden empírico <strong>3.998 / 4.004</strong>; deriva nula Kerr <code>3.11e-14</code>–<code>3.98e-14</code>; deriva constantes <code>ΔE/E = 6.97e-16</code>, <code>ΔL_z/L_z = 5.15e-15</code>, <code>ΔQ/Q = 1.06e-14</code>. <strong>R5</strong> <code>kerr3d</code>, <code>rk45</code> y <code>tetrad</code> (<code>wasm32</code>-safe, 34 tests en <code>bh-physics</code>): geodésicas Kerr 3D Boyer–Lindquist en tiempo de Mino + Carter <code>(E, L_z, Q)</code> (<code>|g_μνk^μk^ν| &lt; 1e-11</code> para <code>a* ∈ [0, 0.998]</code>), RK45 adaptativo Dormand–Prince con anillos de fotones <code>n ≥ 2</code> cerca de <code>b_crit</code>, reflexión polar limpia y captura en <code>r₊</code>, tétrada ZAMO ortonormal <code>&lt; 1e-13</code> + aberración/Doppler + tensor de marea sin traza. <strong>R6</strong> disco Kerr físico + LUT Planck <code>f64</code>→GPU: <code>build_planck_lut_rgba32f()</code> (1024 muestras, <code>ln(T) ∈ [300 K, 1e7 K]</code>, cromaticidad normalizada separada de <code>I_obs = g⁴ I_em</code>, error <code>&lt; 1e-3</code>), subida <code>Rgba32Float</code> en <code>pipeline.rs</code>, <code>textureLoad + mix</code> en <code>scene.wgsl</code> (sin <code>FLOAT32_FILTERABLE</code>, 100% <code>wasm32</code>-safe), Page–Thorne/NT + transferencia emisión/absorción + hotspots con retardo de tiempo de vuelo. Benchmark RX 7600 (<code>--release</code>, 120 frames, Media 384 pasos): <code>780×580</code> <strong>64.1 → 117.7 FPS</strong> (+84%); <code>1920×1080</code> <strong>17.7 → 32.9 FPS</strong> (+86%). <code>./verify-rust.sh --bench</code> verde (0 warnings, paridad sonda intacta, <code>wasm32</code> OK).'
          },
          {
            kind: 'gold',
            title: 'Estado de la rama rust: Bloque A (R0–R3) cerrado (2026-12-17)',
            html: '<strong>R3 cerrado / Bloque A completo (CHECKPOINT STOP-3).</strong> <strong>R3.1</strong> <code>bh-frontend-core</code> consolidó <code>keymap</code>, <code>settings</code> e <code>input</code> (<code>InputState</code> → <code>ControlFrame</code> → <code>ThrustCommands</code>) 100% <code>wasm32</code>-safe; <strong>R3.2</strong> app nativa interactiva <code>winit 0.30</code> + <code>egui-wgpu/egui-winit 0.38</code> en <code>crates/bh-native/src/app.rs</code> con panel científico, telemetría, cámara libre/nave, persistencia JSON (<code>~/.config/blackhole-sim/</code>), captura PNG y modo <code>--bench</code>; <strong>R3.3</strong> retiro de legado JS/WASM (Web preservada en <code>master@48bd6d0</code>), unicidad <code>wgpu</code> en <code>verify-rust.sh</code> y benchmarks RX 7600 Vulkan: <code>780×580</code> <strong>15.60 ms/frame (64.1 FPS)</strong>, <code>1920×1080</code> <strong>56.52 ms/frame (17.7 FPS)</strong>; <strong>R3.3-fix</strong> <code>default_fonts</code> en <code>egui</code> + test de glifos; <strong>R3.3-fix2</strong> sanitización HDR/NaN en <code>scene/bright/compose.wgsl</code>, <code>SPIN_PRESETS</code> y test de alta rotación; <strong>R3.3-fix3</strong> integrador Kerr 3D <code>nullAccelKerr</code> con Carter <code>Q</code> y arrastre <code>frameDragOmega</code> (Lense-Thirring), verificado en <code>1280×720 a*=0.98</code> (<code>ratio=3.68</code>, <code>black_frac=0.0377</code> vs <code>0.0399</code> Schwarzschild). <code>./verify-rust.sh</code> verde con 0 warnings (<code>wasm32</code> OK). Hitos previos R0–R2 documentados en sus pestañas; tras STOP-3 se cerraron <strong>R4–R6</strong>.'
          }
        ],
        tabs: [
          { id: 'r0', label: 'R0 · Workspace y oráculo' },
          { id: 'r1', label: 'R1 · bh-physics f64' },
          { id: 'r2', label: 'R2 · bh-render y probe' },
          { id: 'r3', label: 'R3 · Bloque A: UI nativa y cierre' },
          { id: 'r4', label: 'R4 · bh-ref-cpu f64+rayon' },
          { id: 'r5', label: 'R5 · kerr3d, rk45 y tétrada' },
          { id: 'r6', label: 'R6 · LUT Planck y disco Kerr' },
          { id: 'r7', label: 'R7 · GRMHD .bhvol y fluidos' },
          { id: 'r8', label: 'R8 · Pedagogía, WASM y cierre' }
        ],
        itemsHeading: '⚙️ Detalle de hitos R0–R8 (Bloques A, B y C completos)',
        items: [
          {
            id: 'rust-workspace',
            title: 'Workspace Cargo de 7 crates (R0)',
            tag: 'workspace',
            status: 'verified',
            tab: 'r0',
            source: { file: 'Cargo.toml', lines: '1-32', symbols: ['workspace.members', 'workspace.dependencies'] },
            bullets: [
              'Miembros: <code>bh-physics</code>, <code>bh-render</code>, <code>bh-frontend-core</code>, <code>bh-ref-cpu</code>, <code>bh-grmhd</code>, <code>bh-native</code> y <code>bh-web</code>.',
              '<code>wasm/frontend</code> queda excluido para no romper el árbol JS durante R0–R2.',
              'Crates núcleo agnósticos a plataforma (<code>wasm32-unknown-unknown</code>-safe), sin <code>std::fs</code>, <code>std::thread</code> ni relojes de OS.',
              'Versiones unificadas en <code>[workspace.dependencies]</code>: wgpu 30.0.2 (único en Cargo.lock), winit 0.30.13, egui/egui-wgpu 0.38.1, bytemuck 1.25.2, rayon 1.12.0, clap 4.6.10, serde 1.0.230, serde_json 1.0.157.',
              'Assets WGSL en <code>assets/shaders/{scene,bright,blur,compose}.wgsl</code>, exportados desde <code>src/render/wgsl.js</code> e embebidos con <code>include_str!</code> en <code>bh-render</code>.'
            ],
            table: {
              title: 'Crates del workspace',
              headers: ['Crate', 'Rol'],
              rows: [
                ['bh-physics', 'Física pura en f64; sin deps de OS/GPU/red; nativo + wasm32'],
                ['bh-render', 'Pipeline wgpu + WGSL; consume estado en lectura'],
                ['bh-frontend-core', 'Estado puro de UI/cámara/keymap/settings/panel/hooks'],
                ['bh-ref-cpu', 'Solo nativo: integrador/path-tracer CPU f64 + rayon (R4+)'],
                ['bh-grmhd', 'Ingesta HDF5 offline y lector en memoria wasm-safe (R7)'],
                ['bh-native', 'Solo nativo: winit + egui-wgpu + CLI --probe/--render'],
                ['bh-web', 'Stub/adaptador wasm32 que verifica compilación de los 3 crates núcleo']
              ]
            }
          },
          {
            id: 'rust-cargo-wrapper',
            title: 'Wrapper tools/cargo.sh',
            tag: 'herramienta',
            status: 'verified',
            tab: 'r0',
            source: { file: 'tools/cargo.sh', lines: '1-17', symbols: ['CARGO_TARGET_DIR'] },
            bullets: [
              'Exporta <code>CARGO_TARGET_DIR</code> externo fijo (<code>~/.cache/blackhole-sim-target</code>) y reenvía todos los argumentos a <code>cargo</code>.',
              'Evita rutas locales con <code>:</code> que rompen builds de Cargo y conserva la caché incremental entre invocaciones.',
              'Todo comando Cargo del proyecto pasa por <code>./tools/cargo.sh</code>.'
            ],
            code: { lang: 'bash', snippet: 'export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-${XDG_CACHE_HOME:-$HOME/.cargo}/blackhole-sim-target}"\nexec "$CARGO_BIN" "$@"' }
          },
          {
            id: 'rust-oracle-fixture',
            title: 'Fixture congelado del oráculo: oracle-v1.json',
            tag: 'paridad',
            status: 'verified',
            tab: 'r0',
            source: { file: 'tests/fixtures/oracle-v1.json', lines: '12 casos / 212 semillas · 331.5 KB', symbols: ['sha256 326873a797207a0d80a1346577ac4e205438d9f6e2e101f3e31d8ecff8b1bc94'] },
            bullets: [
              'Generado por <code>tools/export-oracle-fixture.mjs</code> y verificado bit-idéntico en doble corrida.',
              'Contrato cruzado: 12 casos / 212 semillas con <code>sha256=326873a797207a0d80a1346577ac4e205438d9f6e2e101f3e31d8ecff8b1bc94</code> (331.5 KB).',
              'Prohibido modificarlo para forzar un verde; <code>./verify.sh</code> heredado sigue 100% verde (32 suites + oráculo 12/212).'
            ]
          },
          {
            id: 'rust-r0-verify',
            title: 'Verificación de R0: verify-rust.sh',
            tag: 'gate',
            status: 'verified',
            tab: 'r0',
            source: { file: 'verify-rust.sh', lines: '1-19', symbols: ['verify-rust.sh'] },
            bullets: [
              '<code>./verify-rust.sh</code> ejecuta con <code>set -euo pipefail</code>: <code>cargo check --workspace</code>, <code>cargo test --workspace</code>, <code>cargo clippy --workspace -- -D warnings</code> y <code>cargo check -p bh-web --target wasm32-unknown-unknown</code>.',
              'Estado R0: verde con 0 warnings (6/6 unit tests iniciales) y <code>bh-native --probe</code> OK.'
            ]
          },
          {
            id: 'rust-physics-r11',
            title: 'R1.1 — Base matemática y determinismo',
            tag: 'bh-physics',
            status: 'verified',
            tab: 'r1',
            source: { file: 'crates/bh-physics/src/{checks,vec,rng,config,units}.rs', lines: '5 módulos', symbols: ['checks', 'vec', 'rng', 'config', 'units'] },
            bullets: [
              'Portados <code>checks</code>, <code>vec</code>, <code>rng</code>, <code>config</code> y <code>units</code> a <code>crates/bh-physics/src/</code>.',
              'Paridad bit-a-bit del PRNG con JS: <code>mulberry32</code>, FNV-1a UTF-16 y <code>splitmix32</code> con anclas JS.',
              '<code>encode_utf16()</code> en <code>stream_state</code> preserva identidad bit-a-bit con <code>charCodeAt</code> de JS.',
              'Gate: <code>./verify-rust.sh</code> verde (16 tests en <code>bh-physics</code>, 0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-physics-r12',
            title: 'R1.2 — Métricas, integrador y espectro',
            tag: 'bh-physics',
            status: 'verified',
            tab: 'r1',
            source: { file: 'crates/bh-physics/src/{gravity,kerr,integrator,spectrum}.rs', lines: '4 módulos', symbols: ['gravity', 'kerr', 'integrator', 'spectrum'] },
            bullets: [
              'Portados <code>integrator</code> (RK4 stack-allocated + slice), <code>spectrum</code> (Planck + CIE Wyman + D65), <code>kerr</code> (BL ecuatorial + Bardeen ISCO + NT/Page–Thorne Simpson) y <code>gravity</code> (geodésicas de fotones y nave Schwarzschild + Kerr ecuatorial + 4-aceleración).',
              '<code>step_array&lt;N&gt;</code> evita alocaciones heap por paso RK4 preservando el orden aritmético exacto de JS.',
              'Gate: <code>./verify-rust.sh</code> verde (25 tests en <code>bh-physics</code>, 0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-physics-r13',
            title: 'R1.3 — Estado, observables, nave y simulación',
            tag: 'bh-physics',
            status: 'verified',
            tab: 'r1',
            source: { file: 'crates/bh-physics/src/{observables,state,ship,sim}.rs', lines: '4 módulos', symbols: ['observables', 'state', 'ship', 'sim'] },
            bullets: [
              'Portados <code>observables</code>, <code>state</code> (<code>canonicalState</code> + SHA-256), <code>ship</code> y <code>sim</code>.',
              '<code>propagate_ship</code> retorna estado de 7 elementos (<code>t</code> en índice 6); en el harness <code>ship</code> tiene longitud 6 en <code>ticks=0</code> y 7 tras integrar.',
              'Gate: <code>./verify-rust.sh</code> verde (27 unit tests + oráculo cruzado, 0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-oracle-parity',
            title: 'Suite de integración oracle_parity.rs (R1.3)',
            tag: 'oráculo cruzado',
            status: 'verified',
            tab: 'r1',
            source: { file: 'crates/bh-physics/tests/oracle_parity.rs', lines: '1-462', symbols: ['oracle_parity'] },
            bullets: [
              'Carga <code>tests/fixtures/oracle-v1.json</code> vía <code>include_str!</code> y verifica los 12 casos / 212 semillas.',
              'Paridad numérica <code>|Δ| ≤ 1e-12</code> (absoluta o relativa según escala) en todos los campos escalares/vectoriales del <code>canonicalState</code>.',
              'Doble replay con misma semilla ⇒ hash SHA-256 idéntico; semillas distintas divergen.',
              'Fronteras exactas: <code>ticks=0</code>, <code>photon=0</code>, captura idempotente, <code>r=r_s</code>, <code>b=b_crit</code>, <code>r&gt;3M</code>, sin <code>NaN</code>/<code>Infinity</code> ni entidades residuales.'
            ]
          },
          {
            id: 'rust-r1-verify',
            title: 'Cierre R1 — verificación y 13/13 módulos',
            tag: 'gate',
            status: 'verified',
            tab: 'r1',
            source: { file: 'verify-rust.sh', lines: '1-19', symbols: ['verify-rust.sh'] },
            bullets: [
              '<code>./verify-rust.sh</code> verde con 0 warnings: <code>cargo check --workspace</code>, <code>cargo test --workspace</code> (27 unit tests + oráculo cruzado 12/212 con <code>|Δ| ≤ 1e-12</code>), <code>cargo clippy --workspace -- -D warnings</code> y <code>wasm32-unknown-unknown</code>.',
              'Port completo de los 13 módulos de <code>src/physics/</code>: <code>checks</code>, <code>config</code>, <code>gravity</code>, <code>integrator</code>, <code>kerr</code>, <code>observables</code>, <code>rng</code>, <code>ship</code>, <code>sim</code>, <code>spectrum</code>, <code>state</code>, <code>units</code> y <code>vec</code>.',
              'Sin relajar tolerancias ni el fixture; cualquier divergencia &gt; <code>1e-12</code> activa la puerta <strong>STOP-1</strong>.'
            ],
            table: {
              title: '13 módulos de física portados a crates/bh-physics/src/',
              headers: ['Sub-hito', 'Módulos', 'Estado'],
              rows: [
                ['R1.1', 'checks · config · rng · vec · units', 'Portado · paridad bit-a-bit PRNG/UTF-16'],
                ['R1.2', 'gravity · integrator · kerr · spectrum', 'Portado · RK4 stack + Kerr/BL/NT/Planck'],
                ['R1.3', 'observables · ship · sim · state', 'Portado · canonicalState + SHA-256 + oráculo 12/212']
              ]
            }
          },
          {
            id: 'rust-render-r21',
            title: 'R2.1 — Uniforms #[repr(C)] y cámara pura',
            tag: 'bh-render',
            status: 'verified',
            tab: 'r2',
            source: { file: 'crates/bh-render/src/{uniforms,camera}.rs', lines: '2 módulos', symbols: ['SceneUniforms', 'BrightUniforms', 'BlurUniforms', 'ComposeUniforms', 'camera'] },
            bullets: [
              'Definidos en <code>crates/bh-render/src/uniforms.rs</code> los structs <code>#[repr(C)]</code> con <code>bytemuck::Pod + Zeroable</code>: <code>SceneUniforms</code> (160 B), <code>BrightUniforms</code> (16 B), <code>BlurUniforms</code> (16 B) y <code>ComposeUniforms</code> (32 B).',
              'Layout verificado con <code>offset_of!</code> contra <code>src/render/uniforms.js</code> y emparejado exactamente con <code>assets/shaders/*.wgsl</code>.',
              'Portada <code>src/render/camera.js</code> a <code>crates/bh-render/src/camera.rs</code> sin dependencias de plataforma.',
              'Gate: <code>./verify-rust.sh</code> verde (5 tests en <code>bh-render</code>, 0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-render-r22',
            title: 'R2.2 — Pipeline HDR de 5 pasadas y readback offscreen',
            tag: 'bh-render',
            status: 'verified',
            tab: 'r2',
            source: { file: 'crates/bh-render/src/pipeline.rs', lines: 'Renderer + readback offscreen', symbols: ['Renderer', 'create_offscreen_target', 'encode_readback', 'strip_row_padding'] },
            bullets: [
              'Implementado <code>Renderer</code> HDR de 5 pasadas: <code>scene (rgba16float)</code> → <code>bright</code> → <code>blur H</code> → <code>blur V</code> → <code>compose (ACES)</code> hacia cualquier <code>TextureView</code> (swapchain o target offscreen).',
              'Resize dinámico, presets de calidad y readback offscreen mediante <code>create_offscreen_target</code>, <code>encode_readback</code> y <code>strip_row_padding</code> para métricas de sonda y captura RGBA8/PNG.',
              '<code>bh-render</code> permanece 100% libre de <code>winit</code> y <code>std::fs</code> (agnóstico a plataforma, <code>wasm32</code>-safe).',
              'Gate: <code>./verify-rust.sh</code> verde (0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-native-probe',
            title: 'R2.3 — Sonda headless bh-native --probe y paridad visual',
            tag: 'bh-native',
            status: 'verified',
            tab: 'r2',
            source: { file: 'crates/bh-native/src/{main,probe}.rs', lines: 'CLI --probe + métricas', symbols: ['--probe', '--software', '--out', 'probe'] },
            bullets: [
              'Sonda headless <code>bh-native --probe</code> con inicialización <code>wgpu</code> sin ventana: Vulkan nativo RX 7600 y fallback a adaptador software/Lavapipe (<code>--software</code> o automático sin GPU).',
              'Calcula métricas idénticas a <code>tools/cdp-probe.mjs</code>: <code>black-frac</code>, centroide, borde <code>[x_min, x_max]</code>, <code>bg-max</code>, flujo disco y spin ratio; exporta PNG con <code>--out</code>.',
              'Paridad medida en Vulkan nativo RX 7600: <code>780×441</code> (viewport exacto Brave) <code>frac=0.0399</code>, borde <code>[324,455]</code> (analítico <code>[323.4,455.6]</code>), disco <code>0.5376</code>, spin ratio <code>3.54</code>; <code>780×580</code> <code>frac=0.0524</code>, borde <code>[303,476]</code>, spin ratio <code>3.59</code>; <code>1920×1080</code> <code>frac=0.0397</code>, borde <code>[798,1121]</code>, spin ratio <code>3.53</code>.',
              'Sin errores de validación <code>wgpu</code>; <code>--window-size=780,580</code> en Brave correspondía a un canvas efectivo <code>780×441</code>.'
            ],
            table: {
              title: 'Paridad visual de bh-native --probe en RX 7600 (Vulkan nativo)',
              headers: ['Resolución', 'black-frac', 'Borde [x_min, x_max]', 'Flujo disco', 'Spin ratio'],
              rows: [
                ['780×441 (viewport exacto Brave)', '0.0399', '[324, 455] · analítico [323.4, 455.6]', '0.5376', '3.54'],
                ['780×580', '0.0524', '[303, 476]', '—', '3.59'],
                ['1920×1080', '0.0397', '[798, 1121]', '—', '3.53']
              ]
            }
          },
          {
            id: 'rust-probe-regression',
            title: 'R2.3 — Regresión automatizada del probe y cierre R2',
            tag: 'gate',
            status: 'verified',
            tab: 'r2',
            source: { file: 'crates/bh-native/tests/probe_regression.rs', lines: 'test de regresión', symbols: ['probe_regression'] },
            bullets: [
              'Añadida prueba de regresión automatizada en <code>crates/bh-native/tests/probe_regression.rs</code>, marcada apropiadamente si requiere adaptador gráfico en CI y ejecutada obligatoriamente en verificación local.',
              'Gate: <code>./verify-rust.sh</code> verde con 0 warnings (<code>cargo check --workspace</code>, <code>cargo test --workspace</code>, <code>cargo clippy --workspace -- -D warnings</code> y <code>cargo check -p bh-web --target wasm32-unknown-unknown</code>).',
              'Lección: en <code>u_spin &gt; 0</code> debe pasarse <code>u_horizon_r = kerr::horizon_r(spin, M)</code>; <code>--window-size=780,580</code> en Brave correspondía a un canvas efectivo <code>780×441</code>.'
            ]
          },
          {
            id: 'rust-frontend-r31',
            title: 'R3.1 — bh-frontend-core: keymap, settings e input puros',
            tag: 'bh-frontend-core',
            status: 'verified',
            tab: 'r3',
            source: { file: 'crates/bh-frontend-core/src/{keymap,settings,input}.rs', lines: '3 módulos', symbols: ['keymap', 'settings', 'input', 'InputState', 'ControlFrame', 'ThrustCommands'] },
            bullets: [
              'Consolidados <code>keymap</code> (validación, conflictos, remapeo, JSON), <code>settings</code> (spin, masa, calidad, toggles científicos) e <code>input</code> (<code>InputState</code> → <code>ControlFrame</code> → <code>ThrustCommands</code>) en <code>crates/bh-frontend-core/src/</code>.',
              '100% <code>wasm32-unknown-unknown</code>-safe: sin DOM ni <code>wgpu</code>; solo estado puro de UI/cámara/keymap/settings/panel/hooks.',
              'Gate: <code>./verify-rust.sh</code> verde (5 tests en <code>bh-frontend-core</code>, 0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-native-app-r32',
            title: 'R3.2 — App nativa interactiva winit + egui-wgpu y modo --bench',
            tag: 'bh-native',
            status: 'verified',
            tab: 'r3',
            source: { file: 'crates/bh-native/src/app.rs', lines: 'ventana interactiva + persistencia JSON + --bench', symbols: ['app', '--bench', 'persistencia JSON', 'captura PNG'] },
            bullets: [
              'Implementada ventana interactiva nativa con <code>winit 0.30</code> + <code>wgpu 30</code> + <code>egui-wgpu 0.38</code> + <code>egui-winit 0.38</code> en <code>crates/bh-native/src/app.rs</code>.',
              'Incluye panel científico, telemetría, cámara libre/nave, persistencia JSON en <code>~/.config/blackhole-sim/</code>, captura PNG y modo <code>--bench</code>.',
              'Gate: <code>./verify-rust.sh</code> verde (0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-r33-cleanup',
            title: 'R3.3 — Limpieza de legado JS, unicidad wgpu y benchmarks RX 7600',
            tag: 'cierre Bloque A',
            status: 'verified',
            tab: 'r3',
            source: { file: 'verify-rust.sh + Cargo.lock', lines: 'gate actualizado', symbols: ['cargo tree -d --depth 0', '--bench'] },
            bullets: [
              'Retirados los archivos JS/WASM legacy de la rama <code>rust</code>; preservados <code>tests/fixtures/oracle-v1.json</code>, <code>assets/</code>, <code>docs/</code>, <code>EXPANSIONS.md</code>, <code>PLAN.md</code>, <code>progress.md</code>, <code>bugs.md</code>, <code>Example.jpg</code> y <code>tools/cargo.sh</code>. La versión Web completa permanece intacta en <code>master@48bd6d0</code>.',
              '<code>verify-rust.sh</code> actualizado con el chequeo de unicidad <code>wgpu</code> (<code>cargo tree -d --depth 0</code>) y la bandera <code>--bench</code>.',
              'Benchmark GPU nativo (AMD Radeon RX 7600 / Vulkan, <code>--release</code>, 120 frames, calidad Media 384 pasos, shader legacy sin LUT): <code>780×580</code> <strong>15.60 ms/frame (64.1 FPS)</strong>; <code>1920×1080</code> <strong>56.52 ms/frame (17.7 FPS)</strong>.',
              'Cuello de botella esperado en <code>1920×1080</code>: cuadratura de Planck de 32 nodos evaluada por sub-muestra en <code>scene.wgsl</code>; optimización planificada en <strong>R6</strong> con LUTs 1D/2D.'
            ],
            table: {
              title: 'Benchmark GPU nativo RX 7600 (Vulkan) — 120 frames, calidad Media 384 pasos',
              headers: ['Resolución', 'ms/frame', 'FPS', 'Nota'],
              rows: [
                ['780×580', '15.60', '64.1', 'Tiempo real cómodo con shader legacy sin LUT'],
                ['1920×1080', '56.52', '17.7', 'Cuello Planck 32-nodos por sub-muestra → LUTs en R6']
              ]
            }
          },
          {
            id: 'rust-r33-fix1',
            title: 'R3.3-fix — default_fonts en egui y test de glifos',
            tag: 'egui',
            status: 'verified',
            tab: 'r3',
            source: { file: 'Cargo.toml + crates/bh-native/src/app.rs', lines: 'feature default_fonts + test', symbols: ['egui/default_fonts', 'epaint_default_fonts', 'egui_default_fonts_are_embedded'] },
            bullets: [
              'Habilitada la feature <code>default_fonts</code> en <code>egui = "0.38.1"</code> en <code>Cargo.toml</code> raíz: <code>egui 0.38.1</code> define <code>default = []</code>, dejando <code>FontDefinitions</code> vacío y renderizando glifos como <code>▯</code>.',
              'Añadido test unitario <code>app::tests::egui_default_fonts_are_embedded</code> y registradas restricciones científicas de LUT de Planck para <strong>R6.2</strong> en <code>PLAN.md</code>.',
              '<code>./verify-rust.sh</code> verde (0 warnings, <code>epaint_default_fonts</code> presente en <code>Cargo.lock</code>).'
            ]
          },
          {
            id: 'rust-r33-fix2',
            title: 'R3.3-fix2 — Sanitización HDR, presets de spin y NaN en rama Kerr',
            tag: 'shader',
            status: 'verified',
            tab: 'r3',
            source: { file: 'assets/shaders/{scene,bright,compose}.wgsl + crates/bh-native/src/app.rs', lines: 'sanitización + SPIN_PRESETS + test', symbols: ['kerrRdd', 'kerrPhid', 'SPIN_PRESETS', 'kerr_high_spin_low_quality_has_zero_nan_or_inf_in_scene'] },
            bullets: [
              'Corregida la causa raíz de <code>NaN</code>/<code>Inf</code> (y overflow <code>f16</code> propagado por el blur separable) en la rama Kerr de <code>assets/shaders/scene.wgsl</code>: <code>kerrRdd</code>/<code>kerrPhid</code> cerca de <code>dl→0⁺</code> con <code>kZ&gt;0</code> en el arco superior, <code>pow(negativo, 0.25)</code> en <code>diskEmit</code>, envoltura de <code>kPhi</code> y guarda en <code>normalize(vel)</code>.',
              'Añadida sanitización en <code>scene.wgsl</code>, <code>bright.wgsl</code> y <code>compose.wgsl</code>; presets de rotación <code>SPIN_PRESETS</code> (<code>0.0, 0.5, 0.9, 0.98, 0.998</code>) en el panel de <code>bh-native</code>.',
              'Test de regresión <code>kerr_high_spin_low_quality_has_zero_nan_or_inf_in_scene</code> (<code>780×580</code> y <code>1280×720</code>, <code>a*=0.98/0.998</code>, Calidad Baja). <code>./verify-rust.sh</code> verde (0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-r33-fix3',
            title: 'R3.3-fix3 — Integrador Kerr 3D con Carter Q y Lense-Thirring',
            tag: 'bh-render',
            status: 'verified',
            tab: 'r3',
            source: { file: 'assets/shaders/scene.wgsl', lines: 'nullAccelKerr + frameDragOmega', symbols: ['nullAccelKerr', 'frameDragOmega'] },
            bullets: [
              'Causa geométrica real de los bloques negros verticales en el arco superior para todo <code>a* &gt; 0</code> y toda calidad: la rama legacy D1 integraba Kerr en 2D cilíndrico <code>(kRi, kPhi)</code> ignorando la constante de Carter <code>Q = h² − λ²</code> y sin gravedad en <code>z</code> (<code>kZ += kZdot·dt</code>), colapsando <code>kRi → 0</code> en la banda <code>|λ| &lt; b_crit</code> incluso por encima del horizonte.',
              'Sustituida por el integrador 3D esférico-cartesiano <code>nullAccelKerr</code> con potencial radial de Kerr + Carter <code>Q</code> y arrastre de marcos <code>frameDragOmega</code> (Lense-Thirring).',
              'Verificado visualmente en <code>1280×720</code> (<code>a*=0.98</code>, Calidad Baja): arco superior e inferior continuos, sombra en «D» real (<code>ratio=3.68</code>, <code>black_frac=0.0377</code> vs <code>0.0399</code> Schwarzschild); <code>./verify-rust.sh</code> verde (0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-r3-verify',
            title: 'Cierre R3 / Bloque A — CHECKPOINT STOP-3',
            tag: 'gate',
            status: 'verified',
            tab: 'r3',
            source: { file: 'verify-rust.sh + progress.md', lines: 'cierre Bloque A', symbols: ['STOP-3'] },
            bullets: [
              '<code>./verify-rust.sh</code> verde con 0 warnings en todo el workspace: <code>cargo check --workspace</code>, <code>cargo test --workspace</code>, <code>cargo clippy --workspace -- -D warnings</code>, <code>cargo check -p bh-web --target wasm32-unknown-unknown</code>, unicidad de <code>wgpu</code> y bandera <code>--bench</code>.',
              '<strong>Bloque A (R0–R3) completo.</strong> Rama detenida en <strong>CHECKPOINT STOP-3</strong> para revisión conjunta antes de iniciar <strong>Bloque B (R4–R7)</strong>.',
              'Versión Web completa (W0–W4) preservada sin cambios en <code>master@48bd6d0</code>.'
            ]
          },
          {
            id: 'rust-r4-tracer',
            title: 'R4 — bh-ref-cpu: trazador CPU f64 + rayon y exportación HDR/PNG',
            tag: 'bh-ref-cpu',
            status: 'verified',
            tab: 'r4',
            source: { file: 'crates/bh-ref-cpu/src/tracer.rs', lines: 'trazador multihilo + exportación', symbols: ['BHHDR001', 'L₂/L∞', 'black_frac ≈ 0.0401'] },
            bullets: [
              'Trazador CPU multihilo en <code>f64</code> con <code>rayon</code> implementado en <code>crates/bh-ref-cpu/src/tracer.rs</code> como referencia numérica y generador de golden images.',
              'Exportación PNG ACES y binario HDR <code>"BHHDR001"</code> en <code>f32</code>, más métricas <code>L₂</code>/<code>L∞</code> y paridad de sombra <code>black_frac ≈ 0.0401</code>.',
              'Gate: <code>./verify-rust.sh</code> verde (5 tests en <code>bh-ref-cpu</code>, 0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-r4-validation',
            title: 'R4 — Suite de validación: RK4 orden 4 y conservación de constantes',
            tag: 'bh-ref-cpu',
            status: 'verified',
            tab: 'r4',
            source: { file: 'crates/bh-ref-cpu/src/validation.rs', lines: 'convergencia + deriva nula + constantes', symbols: ['ConvergenceReport', 'NullDriftReport', 'ConstantsDriftReport', 'photon_convergence_study', 'kerr_null_condition_drift', 'inclined_orbit_constants_drift'] },
            bullets: [
              'Convergencia RK4 (<code>Δλ = 0.2 → 0.1 → 0.05</code>): errores <code>3.688e-7 → 2.308e-8 → 1.438e-9</code>, orden empírico <strong>3.998 / 4.004</strong>.',
              'Deriva de condición nula Kerr (<code>C = |ṙ² − R̃/r⁴|</code>, 4000 pasos <code>dt=0.01</code>): <code>a*=0.00: 3.11e-14</code>, <code>0.50: 3.98e-14</code>, <code>0.90: 3.26e-14</code>, <code>0.99: 3.43e-14</code>.',
              'Deriva de constantes en órbita inclinada (<code>i = π/4</code>, 2000 pasos <code>dt=1e-3</code>): <code>ΔE/E = 6.97e-16</code>, <code>ΔL_z/L_z = 5.15e-15</code>, <code>ΔQ/Q = 1.06e-14</code>.'
            ],
            table: {
              title: 'Validación R4 — convergencia y conservación',
              headers: ['Prueba', 'Resultado', 'Contrato'],
              rows: [
                ['RK4 Δλ = 0.2 / 0.1 / 0.05', '3.688e-7 / 2.308e-8 / 1.438e-9', 'orden empírico 3.998 / 4.004'],
                ['Condición nula Kerr (a* 0–0.99)', '3.11e-14 – 3.98e-14', 'sin deriva apreciable en 4000 pasos'],
                ['Constantes órbita inclinada (i=π/4)', 'ΔE/E 6.97e-16 · ΔLz/Lz 5.15e-15 · ΔQ/Q 1.06e-14', 'conservación f64 en 2000 pasos']
              ]
            }
          },
          {
            id: 'rust-r5-kerr3d',
            title: 'R5 — kerr3d: geodésicas Kerr 3D exactas en Boyer–Lindquist (tiempo de Mino)',
            tag: 'bh-physics',
            status: 'verified',
            tab: 'r5',
            source: { file: 'crates/bh-physics/src/kerr3d.rs', lines: 'BL + tiempo de Mino + Carter Q', symbols: ['CarterConstants', 'KerrMetricBL', 'kerr_metric_bl', 'radial_potential_r', 'polar_potential_theta', 'kerr3d_mino_rhs', 'metric_norm_invariant', 'init_null_ray_from_screen', 'bl_to_cartesian'] },
            bullets: [
              'Geodésicas Kerr 3D exactas en coordenadas de Boyer–Lindquist con tiempo de Mino y constantes de Carter <code>(E, L_z, Q)</code> en <code>crates/bh-physics/src/kerr3d.rs</code>.',
              'Condición nula <code>|g_μν k^μ k^ν| &lt; 1e-11</code> en 3D fuera del ecuador para <code>a* ∈ [0, 0.998]</code>; inicialización de rayos nulos desde pantalla y conversión BL→cartesiana.',
              '<code>wasm32</code>-safe (sin <code>std::fs</code>/<code>std::thread</code>); incluido en los 34 tests de <code>bh-physics</code>.'
            ]
          },
          {
            id: 'rust-r5-rk45',
            title: 'R5 — rk45: integrador adaptativo Dormand–Prince y anillos de fotones n≥2',
            tag: 'bh-physics',
            status: 'verified',
            tab: 'r5',
            source: { file: 'crates/bh-physics/src/rk45.rs', lines: 'Dormand–Prince adaptativo', symbols: ['rk45', 'anillos n≥2', 'reflexión polar', 'captura r₊'] },
            bullets: [
              'Integrador adaptativo Dormand–Prince RK45 en <code>crates/bh-physics/src/rk45.rs</code> sobre las ecuaciones de Mino de <code>kerr3d</code>.',
              'Resuelve anillos de fotones <code>n ≥ 2</code> cerca de <code>b_crit</code> con reflexión polar limpia en <code>θ = π/2</code> y captura en el horizonte <code>r₊</code>.',
              'Mantiene el núcleo puro <code>wasm32</code>-safe y determinista en <code>f64</code>.'
            ]
          },
          {
            id: 'rust-r5-tetrad',
            title: 'R5 — tetrad: tétrada ZAMO ortonormal, aberración/Doppler y marea',
            tag: 'bh-physics',
            status: 'verified',
            tab: 'r5',
            source: { file: 'crates/bh-physics/src/tetrad.rs', lines: 'tétrada ZAMO + observables', symbols: ['ZAMO', 'aberración/Doppler', 'tensor de marea'] },
            bullets: [
              'Tétrada ZAMO ortonormal verificada con error <code>&lt; 1e-13</code> en <code>crates/bh-physics/src/tetrad.rs</code>.',
              'Incluye transformación de aberración/Doppler entre observador ZAMO y emisor, y tensor de marea sin traza (<code>g^μν T_μν = 0</code>).',
              'Gate R5: <code>./verify-rust.sh</code> verde con 34 tests en <code>bh-physics</code>, 0 warnings y <code>wasm32</code> OK.'
            ]
          },
          {
            id: 'rust-r6-planck-lut',
            title: 'R6 — LUT espectral Planck f64→Rgba32Float y disco Kerr físico',
            tag: 'bh-physics · bh-render',
            status: 'verified',
            tab: 'r6',
            source: { file: 'crates/bh-physics/src/spectrum.rs + crates/bh-render/src/pipeline.rs + assets/shaders/scene.wgsl', lines: 'LUT 1024 muestras ln(T)', symbols: ['build_planck_lut_rgba32f', 'sample_planck_lut', 'Rgba32Float', 'textureLoad', 'mix'] },
            bullets: [
              '<code>build_planck_lut_rgba32f()</code> en <code>crates/bh-physics/src/spectrum.rs</code>: 1024 muestras en eje logarítmico <code>ln(T) ∈ [300 K, 1e7 K]</code>, cromaticidad normalizada separada de <code>I_obs = g⁴ I_em</code>, error relativo <code>&lt; 1e-3</code> frente a la integral <code>f64</code> en todo el rango.',
              'Subida como textura <code>Rgba32Float</code> en <code>crates/bh-render/src/pipeline.rs</code> e interpolación manual <code>textureLoad + mix</code> en <code>assets/shaders/scene.wgsl</code> (sin <code>FLOAT32_FILTERABLE</code>, 100% <code>wasm32</code>-safe).',
              'Disco Kerr físico completo: Page–Thorne/NT, transferencia emisión/absorción e <em>hotspots</em> con retardo de tiempo de vuelo.'
            ]
          },
          {
            id: 'rust-r6-bench',
            title: 'R6 — Benchmark RX 7600: LUT Planck y paridad de sonda',
            tag: 'gate',
            status: 'verified',
            tab: 'r6',
            source: { file: 'verify-rust.sh --bench + crates/bh-native', lines: 'bench RX 7600 --release 120 frames', symbols: ['--bench', '780×580', '1920×1080'] },
            bullets: [
              'Benchmark GPU nativo RX 7600 (<code>--release</code>, 120 frames, calidad Media 384 pasos): <code>780×580</code> <code>15.60 ms (64.1 FPS)</code> → <strong>8.50 ms (117.7 FPS)</strong> (+84%); <code>1920×1080</code> <code>56.52 ms (17.7 FPS)</code> → <strong>30.37 ms (32.9 FPS)</strong> (+86%).',
              '<code>./verify-rust.sh --bench</code> verde: 0 warnings, paridad de sonda intacta y <code>wasm32</code> OK.',
              'Siguiente hito: <strong>R7</strong> — pipeline GRMHD offline (<code>.bhvol</code> + texturas 3D <code>wgpu</code> + toggle en vivo GRMHD ↔ disco analítico).'
            ],
            table: {
              title: 'Benchmark GPU nativo RX 7600 — antes (R3) vs después (R6 LUT Planck)',
              headers: ['Resolución', 'R3.3 legacy', 'R6 con LUT', 'Mejora'],
              rows: [
                ['780×580', '15.60 ms · 64.1 FPS', '8.50 ms · 117.7 FPS', '+84%'],
                ['1920×1080', '56.52 ms · 17.7 FPS', '30.37 ms · 32.9 FPS', '+86%']
              ]
            }
          },
          {
            id: 'rust-r7-bhvol',
            title: 'R7.1 — Formato .bhvol (BHVOL001/BHVOL002), toro Fishbone–Moncrief y conversor offline',
            tag: 'bh-grmhd',
            status: 'verified',
            tab: 'r7',
            source: { file: 'crates/bh-grmhd/src/{format,sequence,torus,f16}.rs + tools/hdf5_to_bhvol.py', lines: 'formato binario + toro FM + ingesta', symbols: ['BHVOL_MAGIC', 'BHVOL_SEQ_MAGIC', 'BhVolHeader', 'BhVolSequence', 'generate_fishbone_moncrief', 'div_b_max'] },
            bullets: [
              'Formato compacto <code>.bhvol</code> en <code>crates/bh-grmhd/src/format.rs</code>: magic <code>BHVOL001</code>, cabecera <code>BhVolHeader</code> <code>#[repr(C)]</code> de 64 B con <code>spin_a</code>, malla esférica-logarítmica (<code>r_min</code>/<code>r_max</code>), <code>eos_gamma</code>, diagnóstico <code>div_b_max</code> y etiqueta explícita de régimen <code>"GRMHD ideal / no radiativo"</code>; vóxeles empaquetados en <code>f16</code> con codificador puro Rust (0 dependencias C, <code>wasm32</code>-safe).',
              'Formato 4D <code>BHVOL002</code> retrocompatible con <code>BHVOL001</code> en <code>sequence.rs</code> (cabecera de secuencia 32 B, <code>frame_count</code>, <code>dt_geom</code>, <code>t_start_m</code>, muestreo interpolado <code>sample_pair</code>).',
              'Generador determinista del toro magnetizado Fishbone–Moncrief en equilibrio Kerr (<code>torus.rs</code>): campo magnético solenoidal con <code>div B &lt; 1e-12</code>, superficie equipotencial cerrada y ligada (<code>r_in = 6.0</code>, <code>r_max_p = 9.5</code>, <code>ln(-u_t_in) = -0.0328 &lt; 0</code>, <code>r_out = 24.1 M</code>, <code>θ ∈ [62°, 118°]</code>) y guarda fail-fast <code>ln_ut_in &lt; 0</code>.',
              'Conversor offline <code>tools/hdf5_to_bhvol.py</code> desde HARM3D / Athena++ / BHAC hacia <code>.bhvol</code>, más fixture sintético determinista etiquetado como demo sintética.'
            ],
            table: {
              title: 'Contratos del pipeline .bhvol',
              headers: ['Elemento', 'Valor / contrato'],
              rows: [
                ['BHVOL001', 'Cabecera 64 B + vóxeles f16 (1 snapshot 3D)'],
                ['BHVOL002', 'Secuencia multi-frame retrocompatible con BHVOL001'],
                ['Toro Fishbone–Moncrief', 'div B < 1e-12 · equilibrio Kerr · régimen GRMHD ideal / no radiativo'],
                ['Ingesta offline', 'tools/hdf5_to_bhvol.py (HARM3D / Athena++ / BHAC)']
              ]
            }
          },
          {
            id: 'rust-r7-volume-render',
            title: 'R7.2 — Lector en memoria wasm32-safe y texturas 3D Rgba16Float con ray-marching relativista',
            tag: 'bh-render',
            status: 'verified',
            tab: 'r7',
            source: { file: 'crates/bh-render/src/pipeline.rs + assets/shaders/scene.wgsl', lines: 'textura 3D + ray-marching volumétrico', symbols: ['upload_grmhd_volume', 'Rgba16Float', 'SceneUniforms', 'g⁴ I_em', 'LUT Planck'] },
            bullets: [
              'Lector en memoria <code>wasm32</code>-safe en <code>bh-grmhd</code> y subida a textura 3D <code>wgpu</code> <code>Rgba16Float</code> (<code>48×32×32</code>, <code>upload_grmhd_volume</code>) desde <code>crates/bh-render/src/pipeline.rs</code>.',
              'Ray-marching volumétrico relativista en <code>assets/shaders/scene.wgsl</code> sobre las geodésicas Kerr, con corrimiento Doppler/gravitacional <code>g</code>, <code>I_obs = g⁴ I_em</code>, <code>T_obs = g T_em</code> y LUT espectral de Planck de R6.',
              '<code>SceneUniforms</code> ampliado con parámetros GRMHD (176 B en R7.2 → 192 B en R7.6 para doble volumen 4D y mezcla temporal), manteniendo el contrato <code>#[repr(C)]</code> + <code>bytemuck::Pod</code> y compatibilidad <code>wasm32</code>.'
            ]
          },
          {
            id: 'rust-r7-toggle',
            title: 'R7.3 — Toggle en vivo GRMHD 3D ↔ disco analítico y corrección del toro ligado (R7-fix)',
            tag: 'bh-native · shader',
            status: 'verified',
            tab: 'r7',
            source: { file: 'crates/bh-native/src/app.rs + assets/shaders/scene.wgsl + crates/bh-grmhd/src/torus.rs', lines: 'toggle en vivo + guardas', symbols: ['grmhd_3d_torus_renders_without_nan_and_preserves_shadow', 'ClampToEdge', 'dark_sky_frac'] },
            bullets: [
              'Toggle en vivo <strong>Volumen GRMHD 3D ↔ Disco analítico</strong> en <code>crates/bh-native/src/app.rs</code>, con etiqueta obligatoria de régimen físico del snapshot cargado y test de regresión GPU <code>grmhd_3d_torus_renders_without_nan_and_preserves_shadow</code>.',
              '<strong>R7-fix:</strong> corregido el colapso gris azulado al activar GRMHD 3D en vivo. Causa raíz: parámetros <code>(r_in=5.5, r_max_p=11.5)</code> producían un potencial no ligado (<code>ln(-u_t_in) = +0.0143 &gt; 0</code>), llenando toda la esfera de radio <code>36 M</code> con plasma azulado.',
              'Corregido a superficie equipotencial cerrada y ligada (<code>r_in=6.0, r_max_p=9.5, ln(-u_t_in)=-0.0328, r_out=24.1 M, θ ∈ [62°, 118°]</code>), guarda fail-fast <code>ln_ut_in &lt; 0</code>, fronteras radiales/polares en vacío con <code>ClampToEdge</code> y tope HDR/óptico seguro en <code>scene.wgsl</code>.',
              'Test de regresión en vivo (frame analítico → toggle GRMHD): cielo oscuro <code>dark_sky_frac &gt; 0.30</code>, sombra <code>black_frac &gt; 0.02</code>, 0 NaN/Inf y 0 warnings <code>wgpu</code>/<code>naga</code>. <code>./verify-rust.sh</code> verde (0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-r7-time-doppler',
            title: 'R7.4 — Control temporal, DiskEvolutionMode y paridad de beaming Doppler GRMHD',
            tag: 'bh-frontend-core · bh-native',
            status: 'verified',
            tab: 'r7',
            source: { file: 'crates/bh-frontend-core/src/settings.rs + crates/bh-native/src/app.rs + assets/shaders/scene.wgsl', lines: 'modos de evolución + reloj físico', symbols: ['DiskEvolutionMode', 'KinematicAnalytic', 'Grmhd4D', 'LiveFluid2D', 'time_speed_m_per_s'] },
            bullets: [
              'Corregido el signo de beaming Doppler en el ray-marching GRMHD (<code>1 + β (n̂·e_φ)</code> en <code>scene.wgsl</code>), verificado con <code>grmhd_and_analytic_disk_share_doppler_beaming_orientation</code>.',
              'Añadido enum <code>DiskEvolutionMode</code> con los 3 modos <code>KinematicAnalytic</code>, <code>Grmhd4D</code> y <code>LiveFluid2D</code>, slider logarítmico <code>time_speed_m_per_s</code> (<code>0–500 M/s</code>, ampliado a <code>2000 M/s</code> en R7.7-fix), presets de velocidad, reset <code>t=0</code> y conversión a tiempo físico (<code>ms/s/min/h/d</code>) en <code>settings.rs</code> y <code>app.rs</code>.',
              'Gate: <code>./verify-rust.sh</code> verde (0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-r7-kinematic',
            title: 'R7.5 — KinematicAnalytic: evolución cinemática dual-phase y hotspots',
            tag: 'shader',
            status: 'verified',
            tab: 'r7',
            source: { file: 'assets/shaders/scene.wgsl', lines: 'advección Kerr dual-phase + hotspots', symbols: ['omegaKerrDisk', 'T_cycle = 80 M', 'hotspots', 'kinematic_analytic_disk_evolves_over_time_without_altering_shadow'] },
            bullets: [
              'Advección diferencial con <code>omegaKerrDisk(r, M, a*)</code> y mapa de flujo de doble fase solapada (<code>T_cycle = 80 M</code>, ampliado a ciclos <code>320–700 M</code> en R7.7-fix, sin estiramiento infinito).',
              'Ciclo de vida de hotspots: inyección, estiramiento espiral diferencial y decaimiento térmico en <code>scene.wgsl</code>, preservando <code>T_obs = g T_em</code>, <code>I_obs = g⁴ I_em</code> y la paridad baseline en <code>t = 0</code>.',
              'Validado con <code>kinematic_analytic_disk_evolves_over_time_without_altering_shadow</code> y <code>./verify-rust.sh</code> verde (0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-r7-grmhd4d',
            title: 'R7.6 — Grmhd4D: reproducción multi-frame BHVOL002, presets MRI y cargador .bhvol',
            tag: 'bh-grmhd · bh-render',
            status: 'verified',
            tab: 'r7',
            source: { file: 'crates/bh-grmhd/src/{sequence,torus}.rs + crates/bh-render/src/pipeline.rs + assets/shaders/scene.wgsl + crates/bh-native/src/app.rs', lines: 'doble textura 3D + presets + timeline', symbols: ['BHVOL002', 'GrmhdPreset', 'SANE t=800..4000 M', 'MAD t=1500..4700 M', 'upload_grmhd_pair', 'grmhd_4d_sequence_interpolates_across_frame_boundary_cleanly'] },
            bullets: [
              'Formato <code>BHVOL002</code> retrocompatible con <code>BHVOL001</code> en <code>sequence.rs</code> y <code>tools/hdf5_to_bhvol.py</code>; secuencias multi-frame ampliadas a <code>3200 M</code> (<code>16 frames × 200 M</code>) con evolución secular de turbulencia MRI.',
              '3 presets multi-frame en <code>torus.rs</code>: <code>Toro FM</code>, <code>SANE post-MRI t=800..4000 M</code> y <code>MAD post-MRI t=1500..4700 M</code>, etiquetados explícitamente como <strong>demo sintética</strong> (no evolución MRI real).',
              'Doble textura 3D (<code>vol_a</code>/<code>vol_b</code>) con interpolación advectada por <code>Ω_Kerr(r)</code> en <code>pipeline.rs</code> + <code>scene.wgsl</code> (<code>SceneUniforms</code> 192 B).',
              'Selector de presets, timeline scrubber con bucle y cargador de archivos <code>.bhvol</code> en <code>app.rs</code>; al cargar fija <code>a*</code> del snapshot y activa <code>Grmhd4D</code>. Validado con <code>grmhd_4d_sequence_interpolates_across_frame_boundary_cleanly</code>.'
            ],
            table: {
              title: 'Presets GRMHD 4D (demo sintética multi-frame)',
              headers: ['Preset', 'Ventana temporal', 'Uso'],
              rows: [
                ['Toro FM', 't = 0..3200 M', 'Equilibrio Fishbone–Moncrief → disco turbulento'],
                ['SANE post-MRI', 't = 800..4000 M', 'Disco SANE saturado en MRI'],
                ['MAD post-MRI', 't = 1500..4700 M', 'Disco MAD con ciclos de erupciones de flujo magnético']
              ]
            }
          },
          {
            id: 'rust-r7-livefluid2d',
            title: 'R7.7 — LiveFluid2D: solver hidrodinámico 2D MUSCL+MC HLLE 256×256 en Compute Shader WGSL',
            tag: 'bh-render · compute',
            status: 'verified',
            tab: 'r7',
            source: { file: 'assets/shaders/fluid2d_step.wgsl + crates/bh-render/src/fluid2d.rs + assets/shaders/scene.wgsl + crates/bh-native/src/app.rs', lines: 'solver 2D + disco delgado + estilos de gas', symbols: ['FLUID2D_DIM', 'FLUID2D_MAX_SUBSTEPS', 'MUSCL', 'MC', 'HLLE', 'Stefan–Boltzmann', 'live_fluid_2d_200_steps_is_cfl_stable_and_renders_cleanly'] },
            bullets: [
              'Solver hidrodinámico compresible 2D en vivo en <code>assets/shaders/fluid2d_step.wgsl</code> y <code>crates/bh-render/src/fluid2d.rs</code> (<code>wasm32</code>-safe): malla polar logarítmica <code>256×256</code> <code>Rgba16Float</code> con ping-pong par, esquema conservativo de 2.º orden espacial <strong>MUSCL + limitador Monotonized Central (MC) + flujos HLLE</strong> en <code>r</code> y <code>φ</code>, potencial efectivo Kerr, viscosidad turbulenta α Shakura–Sunyaev, frontera interior absorbente en ISCO y tasa de acreción <code>Ṁ</code>.',
              'Calentamiento por compresión (<code>−∇·v &gt; 0</code>) y viscosidad, enfriamiento radiativo físico Stefan–Boltzmann (<code>−ΛT⁴</code>), perfil térmico NT/ISCO y perturbaciones iniciales multi-modo (<code>m = 1, 2, 3, 5</code> + grumos). <strong>Sin relajación artificial hacia <code>tEq</code> en el interior</strong> (<code>r_ISCO &lt; r &lt; 0.9 r_max</code>).',
              'Flujo de acreción externo grumoso dependiente de <code>t_sim</code> en <code>r &gt; 0.9 r_max</code>, advección MUSCL 2.º orden de <code>ΣT</code>, calibración <code>T_em = tempN × 6200 K</code>, opacidad gruesa <code>dTau ≤ 12</code>, tope CFL duro de <code>64</code> sub-pasos/frame anti-TDR y botón <code>"Avanzar +2000 M"</code> con reloj <code>t_fluido</code>.',
              'Render acoplado en <code>scene.wgsl</code>: disco delgado físico <code>H(r) = (H/R)·r·f_ISCO(r)</code> con <code>H/R = 0.025</code> (rango <code>0.008..0.20</code>), cruce ecuatorial seguro (<code>z_prev·z_curr ≤ 0</code> con sub-ventana local centrada en <code>z=0</code> de 6 muestras), perfil gaussiano cortado a <code>|z| ≤ 3.5 H</code>, atenuación radial <code>smoothstep</code>, jitter <strong>IGN</strong> anti-aliasing y <code>T_obs = g T_em</code>, <code>I_obs = g⁴ I_em</code> con LUT de Planck.',
              '3 estilos de gas en <code>settings.rs</code>/<code>app.rs</code>: <code>Planck científico</code> (por defecto, Planck intacto), <code>Medio texturizado (Cinematográfico)</code> con textura volumétrica multi-escala opaca conservando el color de cuerpo negro, y <code>Falso color EHT</code>. Pestaña <strong>Básico / Avanzado</strong> con edición en vivo de todos los parámetros del agujero negro, disco/materia, fluido 2D, cielo y post-proceso HDR (<code>render_to_view_with_post</code>), inyección continua al mantener presionado y radio de inyección <code>4.5–26.0 M</code>.',
              'Validado con <code>live_fluid_2d_200_steps_is_cfl_stable_and_renders_cleanly</code> (200 pasos GPU, 0 NaN/Inf, 0 explosiones CFL, 0 warnings <code>wgpu</code>/<code>naga</code>) y en <code>a* = 0.90</code> (<code>azimuthal_contrast &gt; 0.12</code>, <code>beaming_cx &lt; -0.04</code>); <code>./verify-rust.sh</code> verde (0 warnings, <code>wasm32</code> OK).'
            ],
            table: {
              title: 'Benchmark RX 7600 (--release, 60 frames, calidad Media 384 pasos) — 3 modos dinámicos',
              headers: ['Modo', '780×580', '1920×1080'],
              rows: [
                ['KinematicAnalytic', '12.23 ms · 81.8 FPS', '43.50 ms · 23.0 FPS'],
                ['Grmhd4D', '7.80 ms · 128.2 FPS', '30.41 ms · 32.9 FPS'],
                ['LiveFluid2D', '3.65 ms · 274.1 FPS', '12.96 ms · 77.2 FPS']
              ]
            }
          },
          {
            id: 'rust-r8-overlays-wasm',
            title: 'R8.1 — Overlays pedagógicos, exportación CSV/JSON y puente binario WASM bh-web',
            tag: 'bh-native · bh-web',
            status: 'verified',
            tab: 'r8',
            source: { file: 'crates/bh-native/src/app.rs + crates/bh-web/src/lib.rs', lines: 'overlays + exportación + ABI C', symbols: ['draw_pedagogical_overlays', 'export_telemetry_files', 'WebMetricSummary', 'scene_uniforms_bytes', 'validate_bhvol_bytes', 'bh_web_shader_count', 'bh_web_scene_uniforms_size'] },
            bullets: [
              'Overlays vectoriales conmutables en <code>crates/bh-native/src/app.rs</code> proyectando sobre el viewport <code>r₊</code> (con escala en km), <code>r_ph</code>, <code>r_ISCO(a*)</code> y el contorno analítico de sombra <code>b_crit</code>.',
              'Exportación de telemetría completa en JSON y CSV (<code>Exportar CSV/JSON</code>): <code>t_sim_m</code>, <code>t_fluid_m</code>, <code>spin_a_star</code>, masa solar, <code>r_plus_m</code>, <code>r_ph_pro_m</code>, <code>r_isco_pro_m</code>, <code>b_crit_m</code>, modo de evolución, estilo de gas, FPS/frame-ms y estado de la nave (<code>r/r_s</code>, velocidad, <code>z_grav</code>, dilatación, combustible, fase).',
              'Puente binario WASM en <code>crates/bh-web/src/lib.rs</code>: <code>WebMetricSummary</code> <code>#[repr(C)]</code> de 32 B, <code>scene_uniforms_bytes</code> (192 B), <code>validate_bhvol_bytes</code> (acepta <code>BHVOL001</code> y <code>BHVOL002</code>) y ABI C mínima <code>bh_web_shader_count</code>, <code>bh_web_scene_uniforms_size</code>, <code>bh_web_kerr_horizon_r</code> y <code>bh_web_kerr_isco_r</code>, sin dependencias de OS/DOM.',
              'Gate: <code>./verify-rust.sh</code> verde (0 warnings, <code>wasm32</code> OK), habilitando el merge opcional con la rama Web (<code>master</code>).'
            ]
          },
          {
            id: 'rust-r8-close',
            title: 'R8.2 — Cierre documental y verificación integral de la rama rust (R0–R8)',
            tag: 'cierre Bloque C',
            status: 'verified',
            tab: 'r8',
            source: { file: 'Documentación.html + progress.md', lines: 'sincronización documental + cierre', symbols: ['R0–R8', 'DOC_VERIFY', 'verify-rust.sh'] },
            bullets: [
              'Documentación HTML v2 sincronizada con el cierre de R7 (R7.1–R7.7) y R8 (R8.1–R8.2): sección Rust actualizada a <strong>R0–R8</strong> con pestañas, ítems y entradas de changelog para el pipeline GRMHD, los 3 modos dinámicos, el solver 2D MUSCL+MC HLLE, los estilos de gas, los overlays pedagógicos, la exportación CSV/JSON y el puente WASM <code>bh-web</code>.',
              'Verificación final integral: <code>./verify-rust.sh</code> verde con 0 warnings (<code>check</code>, <code>test</code>, <code>clippy -D warnings</code> y <code>wasm32-unknown-unknown</code>), <code>bh-native --probe</code> a 780×580 y 1080p, suite <code>bh-ref-cpu</code> y árbol de trabajo limpio.',
              '<strong>Bloques A, B y C completos (R0–R8).</strong> La versión Web completa (W0–W4) permanece preservada en <code>master@48bd6d0</code> y el puente <code>bh-web</code> queda disponible para integración opcional.'
            ]
          },
          {
            id: 'rust-r9-r13-refined',
            title: 'R9–R13 — Ciclo de refinamiento v2.0-rust-refined (AgX, Kawase, Presets, 60 FPS 1080p, Sincrotrón, WebGPU)',
            tag: 'v2.0-rust-refined',
            status: 'verified',
            tab: 'r8',
            source: { file: 'PLAN.md + progress.md + assets/shaders/{scene,blur,compose}.wgsl + web-harness/', lines: 'R9.1–R13', symbols: ['AgX', 'Dual-Kawase', 'GrmhdEmissionModel', 'resize_scaled', 'bh_web.wasm'] },
            bullets: [
              '<strong>R9 (Fidelidad visual HDR):</strong> tonemapping <code>AgX</code> (evita viraje a cian en picos azules Doppler) + exposición EV + auto-exposición suave en <code>compose.wgsl</code>; pirámide <code>Dual-Kawase</code> de 4 niveles (<code>W/2..W/16</code>) en <code>blur.wgsl</code>/<code>pipeline.rs</code>; estratos keplerianos y AA selectivo en <code>b_crit</code> en <code>scene.wgsl</code>.',
              '<strong>R10 (Presets astrofísicos):</strong> 9 perfiles calibrados con bloqueo de Censura Cósmica para <code>|a*| ≥ 1</code> y persistencia por archivo en <code>~/.config/blackhole-sim/presets/*.json</code>.',
              '<strong>R11 (Fluidez 1080p RX 7600):</strong> empty-space skipping, RK2 en campo lejano vacío, terminación temprana exacta tras periastro y escala interna <code>0.50×–1.00×</code>: <code>KinematicAnalytic</code> <strong>23.0 → 59.9 FPS</strong>, <code>Grmhd4D</code> <strong>32.9 → 66.6 FPS</strong>, <code>LiveFluid2D</code> <strong>70.3 FPS</strong> en 1080p nativo.',
              '<strong>R12–R13 (Sincrotrón + Web):</strong> emisión sincrotrón térmica ópticamente delgada en <code>Grmhd4D</code> + re-muestreo polar estirado MKS en <code>tools/hdf5_to_bhvol.py</code> + harness WebGPU/WASM <code>web-harness/</code> y <code>tools/build-wasm.sh</code>.'
            ]
          }
        ]
      });
    }

    if (Array.isArray(changelog) && !changelog.some(function (e) { return e.id === 'chg-r0'; }) && !changelog.some(function (e) { return e.id === 'chg-r1'; }) && !changelog.some(function (e) { return e.id === 'chg-r2'; })) {
      changelog.unshift(
        {
          id: 'chg-r2',
          version: 'R2 — bh-render wgpu HDR y probe headless (R2.1–R2.3)',
          date: '2026-12-16',
          type: 'feat',
          category: 'Rust · Render',
          impact: 'Uniforms #[repr(C)] y cámara pura, pipeline wgpu HDR de 5 pasadas con readback offscreen, y sonda headless bh-native --probe en Vulkan nativo RX 7600 con paridad visual 780×441 frac=0.0399, borde [324,455], disco 0.5376, spin ratio 3.54; verify-rust.sh verde sin warnings',
          title: 'R2 cerrado: pipeline wgpu HDR de 5 pasadas y sonda headless bh-native --probe con paridad visual Vulkan',
          what: 'R2.1 definió SceneUniforms (160 B), BrightUniforms (16 B), BlurUniforms (16 B) y ComposeUniforms (32 B) en crates/bh-render/src/uniforms.rs con #[repr(C)] + bytemuck::Pod/Zeroable, verificados con offset_of! contra src/render/uniforms.js, y portó src/render/camera.js a crates/bh-render/src/camera.rs. R2.2 implementó Renderer HDR de 5 pasadas (scene rgba16float → bright → blur H → blur V → compose ACES), resize dinámico, presets de calidad y readback offscreen (create_offscreen_target, encode_readback, strip_row_padding) en crates/bh-render/src/pipeline.rs sin winit ni std::fs. R2.3 añadió bh-native --probe headless con Vulkan nativo RX 7600 y fallback software/Lavapipe (--software), métricas idénticas a tools/cdp-probe.mjs y exportación PNG (--out), más regresión en crates/bh-native/tests/probe_regression.rs. Paridad medida: 780×441 frac=0.0399, borde [324,455] (analítico [323.4,455.6]), disco 0.5376, spin ratio 3.54; 780×580 frac=0.0524, borde [303,476], spin ratio 3.59; 1920×1080 frac=0.0397, borde [798,1121], spin ratio 3.53. Verificación: ./verify-rust.sh verde con 0 warnings y wasm32 OK.',
          why: 'Cerrar la paridad del pipeline de render Rust con wgpu frente al renderer Web y dejar una sonda headless reproducible sin winit/ventana que valide métricas y capturas PNG antes de construir la aplicación nativa interactiva (R3).',
          items: ['rust-render-r21', 'rust-render-r22', 'rust-native-probe', 'rust-probe-regression']
        },
        {
          id: 'chg-r1',
          version: 'R1 — bh-physics f64 (R1.1–R1.3)',
          date: '2026-12-16',
          type: 'feat',
          category: 'Rust · Física',
          impact: '13/13 módulos de src/physics/ portados a crates/bh-physics en f64 con paridad cruzada 12 casos / 212 semillas |Δ| ≤ 1e-12 y verify-rust.sh verde (27 unit tests + oráculo, 0 warnings, wasm32 OK)',
          title: 'R1 cerrado: port completo de los 13 módulos de física a Rust f64 con oráculo cruzado',
          what: 'R1.1 portó checks, vec, rng (paridad bit-a-bit mulberry32 + FNV-1a UTF-16 + splitmix32 con encode_utf16), config y units. R1.2 portó integrator (RK4 stack-allocated step_array), spectrum (Planck + CIE Wyman + D65), kerr (BL ecuatorial + Bardeen ISCO + NT/Page–Thorne Simpson) y gravity (geodésicas fotones/nave Schwarzschild + Kerr ecuatorial + 4-aceleración). R1.3 portó observables, state (canonicalState + SHA-256), ship y sim, y añadió crates/bh-physics/tests/oracle_parity.rs contra tests/fixtures/oracle-v1.json. Verificación: ./verify-rust.sh verde con 27 unit tests + oráculo cruzado 12 casos / 212 semillas |Δ| ≤ 1e-12, clippy -D warnings y wasm32 OK.',
          why: 'Cerrar la paridad numérica exacta del núcleo físico antes de construir el pipeline wgpu (R2): todo el motor Rust debe reproducir src/physics/ con tolerancia estricta y sin relajar el contrato del oráculo.',
          items: ['rust-physics-r11', 'rust-physics-r12', 'rust-physics-r13', 'rust-oracle-parity', 'rust-r1-verify']
        },
        {
          id: 'chg-r0',
          version: 'R0 — Workspace Rust y oráculo',
          date: '2026-12-16',
          type: 'arch',
          category: 'Rust · Infraestructura',
          impact: 'Workspace Cargo de 7 crates, wrapper tools/cargo.sh, fixture oracle-v1.json congelado (12/212), wgpu 30.0.2 único, assets WGSL embebidos y verify-rust.sh verde sin warnings',
          title: 'R0 cerrado: workspace Rust de 7 crates, wrapper Cargo y fixture del oráculo',
          what: 'Creada la rama rust desde master@48bd6d0. Workspace de 7 crates (bh-physics, bh-render, bh-frontend-core, bh-ref-cpu, bh-grmhd, bh-native, bh-web; wasm/frontend excluido en R0–R2). tools/cargo.sh exporta CARGO_TARGET_DIR externo fijo (~/.cache/blackhole-sim-target). Fixture tests/fixtures/oracle-v1.json generado por tools/export-oracle-fixture.mjs (12 casos / 212 semillas, 331.5 KB, sha256 326873a797207a0d80a1346577ac4e205438d9f6e2e101f3e31d8ecff8b1bc94, doble corrida bit-idéntica). Versiones unificadas (wgpu 30.0.2 único en Cargo.lock, winit 0.30.13, egui/egui-wgpu 0.38.1, bytemuck 1.25.2, rayon 1.12.0, clap 4.6.10, serde 1.0.230, serde_json 1.0.157). Assets WGSL scene/bright/blur/compose exportados e incluidos con include_str! en bh-render. Verificación: ./verify-rust.sh verde con 0 warnings (check, test 6/6, clippy -D warnings, wasm32 sobre bh-web) y bh-native --probe OK; ./verify.sh heredado sigue verde (32 suites + oráculo 12/212).',
          why: 'Fijar la base reproducible del motor científico Rust-First y congelar el contrato de paridad del oráculo antes de portar la física a f64 (R1).',
          items: ['rust-workspace', 'rust-cargo-wrapper', 'rust-oracle-fixture', 'rust-r0-verify']
        }
      );
    }

    if (Array.isArray(changelog) && !changelog.some(function (e) { return e.id === 'chg-r3'; })) {
      changelog.unshift({
        id: 'chg-r3',
        version: 'R3 — Bloque A completo (R3.1–R3.3-fix3)',
        date: '2026-12-17',
        type: 'feat',
        category: 'Rust · Bloque A',
        impact: 'Bloque A cerrado en STOP-3: bh-frontend-core keymap/settings/input wasm32-safe, app nativa interactiva winit+egui-wgpu con persistencia JSON y --bench (RX 7600 780×580 64.1 FPS / 1080p 17.7 FPS), retiro de legado JS, unicidad wgpu en verify-rust.sh, default_fonts egui, sanitización HDR/presets de spin e integrador Kerr 3D con Carter Q y Lense-Thirring; verify-rust.sh verde sin warnings',
        title: 'R3 y Bloque A cerrados: UI nativa interactiva, limpieza de legado y Kerr 3D con Carter Q',
        what: 'R3.1 consolidó keymap (validación, conflictos, remapeo, JSON), settings (spin, masa, calidad, toggles científicos) e input (InputState → ControlFrame → ThrustCommands) en crates/bh-frontend-core/src/, 100% wasm32-safe sin DOM ni wgpu (5 tests). R3.2 implementó la ventana interactiva nativa winit 0.30 + wgpu 30 + egui-wgpu 0.38 + egui-winit 0.38 en crates/bh-native/src/app.rs con panel científico, telemetría, cámara libre/nave, persistencia JSON (~/.config/blackhole-sim/), captura PNG y modo --bench. R3.3 retiró los archivos JS/WASM legacy de la rama rust (versión Web intacta en master@48bd6d0), actualizó verify-rust.sh con chequeo de unicidad wgpu (cargo tree -d --depth 0) y bandera --bench, y midió el benchmark GPU nativo en RX 7600 Vulkan (--release, 120 frames, calidad Media 384 pasos, shader legacy sin LUT): 780×580 15.60 ms/frame (64.1 FPS) y 1920×1080 56.52 ms/frame (17.7 FPS), con cuello de botella esperado en la cuadratura de Planck de 32 nodos por sub-muestra (optimización con LUTs en R6). R3.3-fix habilitó la feature default_fonts de egui 0.38.1 (que define default = [] y dejaba FontDefinitions vacío renderizando glifos ▯), añadió el test app::tests::egui_default_fonts_are_embedded y registró restricciones de LUT de Planck para R6.2 en PLAN.md. R3.3-fix2 corrigió NaN/Inf/overflow f16 en la rama Kerr de assets/shaders/scene.wgsl (kerrRdd/kerrPhid cerca de dl→0⁺ con kZ>0, pow(negativo, 0.25) en diskEmit, envoltura de kPhi, guarda en normalize(vel)), añadió sanitización en scene/bright/compose.wgsl, presets SPIN_PRESETS (0.0, 0.5, 0.9, 0.98, 0.998) y test de regresión kerr_high_spin_low_quality_has_zero_nan_or_inf_in_scene (780×580 y 1280×720, a*=0.98/0.998, Calidad Baja). R3.3-fix3 sustituyó la rama legacy D1 2D cilíndrica (que ignoraba Carter Q y la gravedad en z) por el integrador 3D nullAccelKerr con potencial radial de Kerr + Carter Q y arrastre de marcos frameDragOmega (Lense-Thirring), verificado visualmente en 1280×720 a*=0.98 (arco continuo, sombra en D real: ratio=3.68, black_frac=0.0377 vs 0.0399 Schwarzschild). Verificación: ./verify-rust.sh verde con 0 warnings y wasm32 OK.',
        why: 'Cerrar el Bloque A (R0–R3) con la aplicación nativa interactiva y el renderer físico corregido en Kerr 3D, y detener la rama en CHECKPOINT STOP-3 para revisión conjunta antes de iniciar el Bloque B (R4–R7).',
        items: ['rust-frontend-r31', 'rust-native-app-r32', 'rust-r33-cleanup', 'rust-r33-fix1', 'rust-r33-fix2', 'rust-r33-fix3', 'rust-r3-verify']
      });
    }

    if (Array.isArray(changelog)) {
      if (!changelog.some(function (e) { return e.id === 'chg-r4'; })) {
        changelog.unshift({
          id: 'chg-r4',
          version: 'R4 — bh-ref-cpu f64 + rayon',
          date: '2026-12-17',
          type: 'feat',
          category: 'Rust · Referencia CPU',
          impact: 'Trazador CPU multihilo f64+rayon con exportación PNG ACES/binario HDR y suite de validación: convergencia RK4 orden 3.998/4.004, deriva nula Kerr ~3e-14 y constantes E/Lz/Q conservadas 1e-16..1e-14; verify-rust.sh verde (5 tests, 0 warnings, wasm32 OK)',
          title: 'R4 cerrado: motor de referencia CPU f64+rayon y suite de convergencia/conservación',
          what: 'crates/bh-ref-cpu/src/tracer.rs implementa el trazador CPU multihilo en f64 con rayon, exportación PNG ACES y binario HDR "BHHDR001" en f32, métricas L₂/L∞ y paridad de sombra black_frac ≈ 0.0401. crates/bh-ref-cpu/src/validation.rs añade convergencia RK4 (Δλ = 0.2 → 0.1 → 0.05: errores 3.688e-7 → 2.308e-8 → 1.438e-9, orden empírico 3.998/4.004), deriva de condición nula Kerr (C = |ṙ² − R̃/r⁴|, 4000 pasos dt=0.01: a*=0.00 3.11e-14, 0.50 3.98e-14, 0.90 3.26e-14, 0.99 3.43e-14) y deriva de constantes en órbita inclinada (i=π/4, 2000 pasos dt=1e-3: ΔE/E=6.97e-16, ΔLz/Lz=5.15e-15, ΔQ/Q=1.06e-14). Verificación: ./verify-rust.sh verde (5 tests en bh-ref-cpu, 0 warnings, wasm32 OK).',
          why: 'Dotar al proyecto de un oráculo numérico CPU f64 multihilo que valide convergencia de orden 4 y conservación de las constantes de Kerr antes de construir el motor óptico GPU de R6.',
          items: ['rust-r4-tracer', 'rust-r4-validation']
        });
      }
      if (!changelog.some(function (e) { return e.id === 'chg-r5'; })) {
        changelog.unshift({
          id: 'chg-r5',
          version: 'R5 — kerr3d, rk45 y tétrada ZAMO',
          date: '2026-12-17',
          type: 'feat',
          category: 'Rust · Física Kerr 3D',
          impact: 'Geodésicas Kerr 3D exactas en Boyer–Lindquist con tiempo de Mino y Carter Q (|g_μνk^μk^ν| < 1e-11 para a* ∈ [0,0.998]), RK45 adaptativo con anillos de fotones n≥2 y tétrada ZAMO ortonormal <1e-13 + aberración/Doppler + marea; 34 tests en bh-physics, verify-rust.sh verde',
          title: 'R5 cerrado: Kerr 3D exacto en tiempo de Mino, RK45 adaptativo y tétrada ZAMO',
          what: 'crates/bh-physics/src/kerr3d.rs introduce geodésicas Kerr 3D exactas en coordenadas de Boyer–Lindquist con tiempo de Mino y constantes de Carter (E, L_z, Q), verificando |g_μν k^μ k^ν| < 1e-11 en 3D fuera del ecuador para a* ∈ [0, 0.998]. crates/bh-physics/src/rk45.rs añade el integrador adaptativo Dormand–Prince RK45 que resuelve anillos de fotones n ≥ 2 cerca de b_crit con reflexión polar limpia y captura en r₊. crates/bh-physics/src/tetrad.rs implementa la tétrada ZAMO ortonormal (< 1e-13) con transformación de aberración/Doppler y tensor de marea sin traza. Todo wasm32-safe. Verificación: ./verify-rust.sh verde (34 tests en bh-physics, 0 warnings, wasm32 OK).',
          why: 'Llevar el trazado de fotones y la física de observación a Kerr 3D exacto (Carter Q en tiempo de Mino, anillos de fotones de orden superior y observadores ZAMO) dentro del núcleo wasm32-safe.',
          items: ['rust-r5-kerr3d', 'rust-r5-rk45', 'rust-r5-tetrad']
        });
      }
      if (!changelog.some(function (e) { return e.id === 'chg-r6'; })) {
        changelog.unshift({
          id: 'chg-r6',
          version: 'R6 — LUT espectral Planck y disco Kerr físico',
          date: '2026-12-17',
          type: 'perf',
          category: 'Rust · Render y espectro',
          impact: 'LUT Planck f64→Rgba32Float de 1024 muestras en ln(T) [300 K, 1e7 K] con error <1e-3 y textureLoad+mix wasm32-safe; disco Kerr físico (Page–Thorne/NT, emisión/absorción, hotspots); RX 7600 780×580 64.1→117.7 FPS y 1080p 17.7→32.9 FPS',
          title: 'R6 cerrado: LUT espectral Planck en GPU y disco Kerr físico con hotspots',
          what: 'build_planck_lut_rgba32f() en crates/bh-physics/src/spectrum.rs genera 1024 muestras en eje logarítmico ln(T) ∈ [300 K, 1e7 K] con cromaticidad normalizada separada de I_obs = g⁴ I_em y error relativo < 1e-3 frente a la integral f64 en todo el rango. crates/bh-render/src/pipeline.rs sube la textura Rgba32Float y assets/shaders/scene.wgsl interpola manualmente con textureLoad + mix (sin FLOAT32_FILTERABLE, 100% wasm32-safe), junto con Page–Thorne/NT, transferencia emisión/absorción y hotspots con retardo de tiempo de vuelo. Benchmark GPU nativo RX 7600 (--release, 120 frames, Media 384 pasos): 780×580 15.60 ms (64.1 FPS) → 8.50 ms (117.7 FPS) (+84%); 1920×1080 56.52 ms (17.7 FPS) → 30.37 ms (32.9 FPS) (+86%). Verificación: ./verify-rust.sh --bench verde (0 warnings, paridad de sonda intacta, wasm32 OK).',
          why: 'Eliminar el cuello de botella de la cuadratura de Planck de 32 nodos por sub-muestra manteniendo exactitud espectral y completar el disco Kerr físico en GPU sin romper wasm32 ni la paridad de la sonda.',
          items: ['rust-r6-planck-lut', 'rust-r6-bench']
        });
      }
      if (!changelog.some(function (e) { return e.id === 'chg-r7'; })) {
        changelog.unshift({
          id: 'chg-r7',
          version: 'R7 — Pipeline GRMHD .bhvol, 3 modos dinámicos y solver 2D GPU (R7.1–R7.7)',
          date: '2026-12-17',
          type: 'feat',
          category: 'Rust · GRMHD y fluidos',
          impact: 'Pipeline .bhvol BHVOL001/BHVOL002 con toro Fishbone–Moncrief solenoidal (div B < 1e-12), presets SANE t=800..4000 M / MAD t=1500..4700 M, cargador .bhvol, 3 modos (KinematicAnalytic, Grmhd4D, LiveFluid2D), solver hidrodinámico 2D MUSCL+MC HLLE 256×256 en Compute Shader WGSL sin relajación interior, flujo externo grumoso, disco delgado H/R=0.025 con cruce ecuatorial seguro, 3 estilos de gas con Planck intacto, pestaña Avanzado y benchmark RX 7600 LiveFluid2D 274.1 FPS @ 780×580 / 77.2 FPS @ 1080p',
          title: 'R7 cerrado: GRMHD .bhvol, evolución dinámica dual-phase/4D/fluido 2D y render volumétrico relativista',
          what: 'crates/bh-grmhd implementa el formato binario .bhvol BHVOL001 (BhVolHeader 64 B #[repr(C)], malla esférica-logarítmica, eos_gamma, div_b_max, etiqueta "GRMHD ideal / no radiativo") y la secuencia 4D BHVOL002 retrocompatible, con codificador f16 puro Rust (wasm32-safe, 0 deps C), generador determinista del toro Fishbone–Moncrief solenoidal (div B < 1e-12, superficie equipotencial cerrada r_in=6.0, r_max_p=9.5, r_out=24.1 M) y conversor offline tools/hdf5_to_bhvol.py (HARM3D/Athena++/BHAC). crates/bh-render + scene.wgsl suben texturas 3D Rgba16Float (48×32×32) con ray-marching volumétrico relativista (g, I_obs=g⁴I_em, T_obs=gT_em, LUT Planck) y SceneUniforms 176→192 B. bh-frontend-core + bh-native añaden el toggle GRMHD 3D ↔ disco analítico, etiqueta de régimen, corrección R7-fix del toro ligado (ln(-u_t_in)=-0.0328, guarda ln_ut_in<0, ClampToEdge, tope HDR), corrección de signo de beaming Doppler 1+β(n̂·e_φ), DiskEvolutionMode (KinematicAnalytic, Grmhd4D, LiveFluid2D), slider logarítmico time_speed_m_per_s (hasta 2000 M/s), reset t=0 y conversión a tiempo físico. KinematicAnalytic usa advección Kerr dual-phase (T_cycle 80 M → 320–700 M) y hotspots. Grmhd4D usa BHVOL002 multi-frame (16 frames × 200 M = 3200 M), presets Toro FM, SANE t=800..4000 M y MAD t=1500..4700 M (demo sintética), doble textura 3D con interpolación advectada por Ω_Kerr, timeline scrubber y cargador .bhvol. LiveFluid2D implementa assets/shaders/fluid2d_step.wgsl + crates/bh-render/src/fluid2d.rs: malla polar logarítmica 256×256 Rgba16Float ping-pong, MUSCL + limitador MC + flujos HLLE en r y φ, potencial efectivo Kerr, viscosidad α Shakura–Sunyaev, frontera absorbente en ISCO, Ṁ, tope CFL 64 sub-pasos/frame anti-TDR, calentamiento por compresión/viscosidad y enfriamiento Stefan–Boltzmann sin relajación artificial interior, flujo externo grumoso en r > 0.9 r_max, perturbaciones multi-modo m=1,2,3,5, calibración T_em=tempN×6200 K, opacidad dTau≤12 y botón Avanzar +2000 M. scene.wgsl incorpora disco delgado H(r)=(H/R)·r·f_ISCO(r) con H/R=0.025 (0.008..0.20), cruce ecuatorial seguro z_prev·z_curr≤0 con sub-ventana local de 6 muestras, perfil gaussiano a |z|≤3.5H, atenuación radial smoothstep, jitter IGN y 3 estilos de gas (Planck científico, Medio texturizado, Falso color EHT). Panel con pestaña Básico/Avanzado y edición en vivo de todos los parámetros. Benchmark RX 7600 --release (60 frames, Media 384 pasos): KinematicAnalytic 81.8/23.0 FPS, Grmhd4D 128.2/32.9 FPS, LiveFluid2D 274.1/77.2 FPS (780×580/1080p). Verificación: ./verify-rust.sh verde (0 warnings, wasm32 OK) con tests grmhd_3d_torus_renders_without_nan_and_preserves_shadow, grmhd_and_analytic_disk_share_doppler_beaming_orientation, kinematic_analytic_disk_evolves_over_time_without_altering_shadow, grmhd_4d_sequence_interpolates_across_frame_boundary_cleanly y live_fluid_2d_200_steps_is_cfl_stable_and_renders_cleanly.',
          why: 'Completar el Bloque B con reproducción GRMHD offline 4D, evolución dinámica en tres regímenes y un solver hidrodinámico GPU de 2.º orden, manteniendo rigor científico (Planck intacto, sin relajación interior artificial) y wasm32-safety.',
          items: ['rust-r7-bhvol', 'rust-r7-volume-render', 'rust-r7-toggle', 'rust-r7-time-doppler', 'rust-r7-kinematic', 'rust-r7-grmhd4d', 'rust-r7-livefluid2d']
        });
      }
      if (!changelog.some(function (e) { return e.id === 'chg-r8'; })) {
        changelog.unshift({
          id: 'chg-r8',
          version: 'R8 — Overlays pedagógicos, CSV/JSON, puente WASM y cierre (R8.1–R8.2)',
          date: '2026-12-17',
          type: 'feat',
          category: 'Rust · Pedagogía y cierre',
          impact: 'Overlays vectoriales r+/r_ph/ISCO/sombra b_crit, exportación de telemetría CSV/JSON, puente binario WASM bh-web (WebMetricSummary 32 B, scene_uniforms_bytes 192 B, validate_bhvol_bytes, ABI C mínima) y cierre documental R0–R8 con verify-rust.sh verde sin warnings',
          title: 'R8 cerrado: pedagogía, telemetría exportable, puente binario WASM y cierre R0–R8',
          what: 'crates/bh-native/src/app.rs añade overlays vectoriales conmutables proyectando r₊ (con escala en km), r_ph, r_ISCO(a*) y el contorno analítico de sombra b_crit sobre el viewport, más exportación de telemetría completa en JSON y CSV (Exportar CSV/JSON) con t_sim_m, t_fluid_m, spin, masa solar, radios característicos, b_crit, modo de evolución, estilo de gas, FPS/frame-ms y estado de la nave. crates/bh-web/src/lib.rs expone el puente binario wasm32-safe: WebMetricSummary #[repr(C)] 32 B, scene_uniforms_bytes 192 B, validate_bhvol_bytes (BHVOL001/BHVOL002) y ABI C mínima bh_web_shader_count, bh_web_scene_uniforms_size, bh_web_kerr_horizon_r y bh_web_kerr_isco_r. R8.2 sincronizó Documentación.html con R7–R8 y cerró la verificación integral: ./verify-rust.sh verde (0 warnings, wasm32 OK), bh-native --probe 780×580 y 1080p, suite bh-ref-cpu y árbol limpio.',
          why: 'Cerrar el Bloque C con herramientas pedagógicas y de exportación en la app nativa, dejar un puente binario mínimo para merge opcional con la rama Web (master) y completar la documentación y verificación final de la rama rust (R0–R8).',
          items: ['rust-r8-overlays-wasm', 'rust-r8-close']
        });
      }
      if (!changelog.some(function (e) { return e.id === 'chg-r9-r13'; })) {
        changelog.unshift({
          id: 'chg-r9-r13',
          version: 'v2.0-rust-refined — Ciclo de refinamiento (R9–R13)',
          date: '2026-12-17',
          type: 'feat',
          category: 'Rust · Refinamiento v2.0',
          impact: 'AgX + Dual-Kawase 4 niveles + AA en anillo de fotones, 9 presets astrofísicos + JSON, 1080p RX 7600 hasta 59.9–70.3 FPS (2.6×), sincrotrón térmico GRMHD + MKS 128×96×64 y harness WebGPU/WASM bh-web',
          title: 'Ciclo R9–R13 cerrado: fidelidad visual HDR, 60 FPS en 1080p, sincrotrón GRMHD y harness WebGPU',
          what: 'R9 implementó AgX + exposición EV + auto-exposición (compose.wgsl), pirámide PSF Dual-Kawase de 4 niveles (blur.wgsl/pipeline.rs), estratos keplerianos y AA selectivo en b_crit (scene.wgsl). R10 alineó los 9 presets astrofísicos con Censura Cósmica y perfiles JSON por archivo. R11 aplicó empty-space skipping, paso adaptativo, RK2 en campo lejano vacío, terminación temprana exacta y escala interna 0.50×–1.00× llevando RX 7600 en 1080p nativo de 23.0→59.9 FPS (Analytic), 32.9→66.6 FPS (GRMHD) y 70.3 FPS (Fluid2D). R12 añadió emisión sincrotrón térmica relativista en Grmhd4D y re-muestreo polar estirado MKS en tools/hdf5_to_bhvol.py. R13 creó web-harness/ + tools/build-wasm.sh validando bh_web.wasm (wasm32-unknown-unknown --release) y actualizó Documentación.html.',
          why: 'Elevar la fidelidad visual HDR, llevar el simulador nativo a ~60+ FPS en 1080p en RX 7600, habilitar emisión sincrotrón EHT en volúmenes GRMHD y cerrar la entrega WebGPU/WASM reproducible para v2.0-rust-refined.',
          items: ['rust-r9-r13-refined']
        });
      }
      if (!changelog.some(function (e) { return e.id === 'chg-r14-r15'; })) {
        changelog.unshift({
          id: 'chg-r14-r15',
          version: 'R14–R15 — Catálogo Estelar Real .bhcat, Jets Blandford–Znajek y 14 Clases',
          date: '2026-12-17',
          type: 'feat',
          category: 'Rust · Astrofísica y Cielo Real',
          impact: 'Formato BHCAT001 en cubemap 6×64×64 (40k estrellas + HYG/Gaia CSV), Vía Láctea J2000 con polvo fractal enrojecido opaco, jets relativistas Blandford–Znajek spine–sheath δ^(3+α) y 14 presets agrupados (Sin disco, Cuásar, Blázar, Microcuásar, Megamáser)',
          title: 'R14–R15 cerrados: catálogo estelar real con lente gravitacional, jets relativistas y clases AGN',
          what: 'R14 implementó BHCAT001 (crates/bh-render/src/star_catalog.rs + tools/build_star_catalog.py), storage buffers star_cells/star_records en pipeline.rs, búsqueda 3×3 en cubemap con PSF 1–2 px + LUT Planck y Vía Láctea J2000 fotográfica con extinción por polvo fractal enrojecido y micro-estrellas densas. R15 añadió evalRelativisticJet en scene.wgsl (colimación parabólica, estructura spine–sheath, turbulencia advectada, eficiencia Blandford–Znajek ∝ Ω_H² y beaming δ^(3+α)) y amplió presets.rs a 14 perfiles categorizados incluyendo Sin Disco, Cuásar, Blázar, Microcuásar y Megamáser, con 12/12 regresiones GPU y ./verify-rust.sh verde.',
          why: 'Dotar al simulador de fondo celeste astronómico nítido bajo anillos de Einstein, física de jets relativistas AGN/Blázar acoplada al espín de Kerr y acceso inmediato a las principales clases observacionales de agujeros negros.',
          items: ['rust-r9-r13-refined']
        });
      }
    }
  })();

(function () {
    var site = window.DOC_SITE;
    var changelog = window.DOC_CHANGELOG;
    if (!site) return;

    if (site.meta && Array.isArray(site.meta.pills)) {
      if (!site.meta.pills.some(function (p) { return p.label === 'Rama rust · v2.0-rust-refined (R9–R13) cerrado'; })) {
        site.meta.pills.push({ label: 'Rama rust · v2.0-rust-refined (R9–R13) cerrado', cls: 'pill-green' });
      }
      site.meta.searchPlaceholder = 'Buscar en Rust R0–R13 (v2.0-rust-refined), Núcleo Físicas, Interface o Render y visuales...';
      if (Array.isArray(site.meta.originalDocs)) {
        ['web-harness/index.html', 'web-harness/main.js', 'tools/build-wasm.sh', 'crates/bh-frontend-core/src/presets.rs', 'assets/shaders/blur.wgsl', 'assets/shaders/bright.wgsl', 'assets/shaders/compose.wgsl', 'assets/shaders/fluid2d_step.wgsl'].forEach(function (d) {
          if (site.meta.originalDocs.indexOf(d) === -1) site.meta.originalDocs.push(d);
        });
      }
    }

    if (Array.isArray(site.navGroups) && !site.navGroups.some(function (g) { return g.id === 'rust'; })) {
      site.navGroups.push({ id: 'rust', label: 'Rust-First' });
    }

    if (site.overview) {
      var v2Desc = ' Ciclo de refinamiento v2.0-rust-refined R9–R13 cerrado (2026-12-17): R9.1 tonemapping AgX por defecto (selector AgX/ACES, exposición manual EV −3..+3 y auto-exposición logarítmica suave), R9.2 pirámide Dual-Kawase de 4 niveles (W/2..W/16 en Rgba16Float) para la PSF de lente, R9.3 estratos keplerianos log-polares finos y AA selectivo 3× en el anillo de fotones, R10 catálogo de 9 presets astrofísicos con Censura Cósmica para super-extremales y perfiles JSON por archivo, R11 optimización 1080p (empty-space skipping, RK2 en campo lejano, terminación temprana y escala interna 0.50×–1.00×) llevando KinematicAnalytic a 59.9 FPS y Grmhd4D a 66.6 FPS en RX 7600, R12 emisión sincrotrón térmica relativista en Grmhd4D y re-muestreo polar estirado MKS en tools/hdf5_to_bhvol.py, y R13 harness WebGPU/WASM en web-harness/ + tools/build-wasm.sh.';
      if (typeof site.overview.desc === 'string' && site.overview.desc.indexOf('v2.0-rust-refined R9–R13') === -1) {
        site.overview.desc += v2Desc;
      }
      if (Array.isArray(site.overview.stats)) {
        site.overview.stats.push(
          { value: 'AgX / ACES', label: 'tonemapping HDR (R9.1)', sub: 'curva AgX por defecto · exposición EV −3..+3 · auto-exposición logarítmica suave' },
          { value: 'Dual-Kawase 4 niveles', label: 'PSF de lente HDR (R9.2)', sub: 'W/2..W/16 Rgba16Float · downsample 5-taps + upsample 8-taps · pesos 0.42/0.36/0.28' },
          { value: 'AA 3× selectivo', label: 'filamentos y anillo de fotones (R9.3)', sub: 'estratos keplerianos log-polares · banda b ∈ [b_lo, b_hi] alrededor de b_crit' },
          { value: '9 presets', label: 'catálogo astrofísico (R10)', sub: 'Schwarzschild · Thorne · Kerr retrógrado · NHEK · Cyg X-1 · Sgr A* · M87* · anillos · Censura Cósmica' },
          { value: '59.9 / 66.6 / 70.3 FPS', label: 'bench RX 7600 1080p (R11)', sub: 'KinematicAnalytic 23.0→59.9 · Grmhd4D 32.9→66.6 · LiveFluid2D 70.3 FPS · escala 0.50×–1.00×' },
          { value: 'Sincrotrón térmico', label: 'emisión GRMHD 4D (R12)', sub: 'j_ν ∝ n_e B² θ_e² exp(−1.8899 X^⅓) · I_obs = g³ j_ν ds · re-muestreo polar MKS' },
          { value: 'harness WebGPU/WASM', label: 'entrega web y cierre v2 (R13)', sub: 'web-harness/ + tools/build-wasm.sh · bh_web.wasm · scene.wgsl en navegador' }
        );
      }
      if (Array.isArray(site.overview.callouts) && !site.overview.callouts.some(function (c) { return c.title && c.title.indexOf('cierre v2.0-rust-refined') !== -1; })) {
        site.overview.callouts.unshift({
          kind: 'gold',
          title: 'Rama rust — cierre v2.0-rust-refined (R9–R13, 2026-12-17)',
          html: '<strong>Ciclo de refinamiento R9–R13 completado: BlackHole Simulator v2.0-rust-refined.</strong> <strong>R9.1</strong> tonemapping AgX (inset → log2 → sigmoide de 6.º orden → outset) seleccionable frente a ACES en <code>compose.wgsl</code> con <code>u_tonemap</code> a offset 20 y <code>ComposeUniforms</code> de 32 B intactos, slider <code>Exposición [EV]</code> (−3..+3) y auto-exposición logarítmica con adaptación temporal suave. <strong>R9.2</strong> pirámide <strong>Dual-Kawase de 4 niveles</strong> (<code>W/2</code>, <code>W/4</code>, <code>W/8</code>, <code>W/16</code> en <code>Rgba16Float</code>, downsample 5-taps + upsample aditivo 8-taps con pesos <code>[0.42, 0.36, 0.28]</code>) para un halo ancho de baja energía con núcleo estrecho sin lavar la sombra (<code>black_frac</code> intacto). <strong>R9.3</strong> estratos keplerianos log-polares cizallados <code>strata1</code>/<code>strata2</code> con atenuación de borde exterior y supermuestreo selectivo 3× restringido a la banda <code>b ∈ [b_lo, b_hi]</code> alrededor de <code>b_crit</code>. <strong>R10</strong> catálogo de 9 presets astrofísicos (Schwarzschild 75°, Thorne 82°, Kerr retrógrado ISCO 8.7 M, Kerr extremal NHEK, super-extremal bloqueado por Censura Cósmica Débil, Cyg X-1 27°, Sgr A* a*=0.50 30°, M87* a*=0.90 17°, Anillos de fotones 88°) y persistencia JSON en <code>~/.config/blackhole-sim/presets/*.json</code>. <strong>R11</strong> optimización 1080p en RX 7600: <code>KinematicAnalytic</code> <strong>23.0 → 59.9 FPS</strong>, <code>Grmhd4D</code> <strong>32.9 → 66.6 FPS</strong> y <code>LiveFluid2D</code> <strong>70.3 FPS</strong>, con escala interna <code>0.50×–1.00×</code>. <strong>R12</strong> emisión sincrotrón térmica relativista en <code>Grmhd4D</code> y re-muestreo polar estirado MKS en <code>tools/hdf5_to_bhvol.py</code>. <strong>R13</strong> harness WebGPU/WASM en <code>web-harness/</code> y <code>tools/build-wasm.sh</code>.'
        });
      }
      if (Array.isArray(site.overview.catalog) && !site.overview.catalog.some(function (c) { return c.viewId === 'sec-rust-r9-r13'; })) {
        site.overview.catalog.unshift({
          viewId: 'sec-rust-r9-r13',
          title: 'Rust-First · R9–R13 (v2.0-rust-refined)',
          sub: 'AgX + exposición EV · PSF Dual-Kawase 4 niveles · estratos keplerianos + AA selectivo · 9 presets astrofísicos + JSON · optimización 1080p 59.9/66.6/70.3 FPS · sincrotrón térmico + MKS · harness WebGPU/WASM',
          desc: 'Ciclo de refinamiento v2.0-rust-refined (R9–R13): acabado cinematográfico HDR con AgX, auto-exposición y pirámide Dual-Kawase de 4 niveles; filamentos keplerianos y AA selectivo 3× en el anillo de fotones; catálogo de 9 presets astrofísicos con Censura Cósmica y perfiles JSON; optimización 1080p en RX 7600 (KinematicAnalytic 59.9 FPS, Grmhd4D 66.6 FPS, LiveFluid2D 70.3 FPS) con escala interna 0.50×–1.00×; emisión sincrotrón térmica relativista en Grmhd4D, re-muestreo polar estirado MKS y harness WebGPU/WASM.',
          badge: 'inline · 7 ítems',
          accent: '#fb923c'
        });
      }
    }

    if (Array.isArray(site.sections) && !site.sections.some(function (s) { return s.id === 'sec-rust-r9-r13'; })) {
      site.sections.push({
        id: 'sec-rust-r9-r13',
        group: 'rust',
        navLabel: 'Rust R9–R13',
        icon: '🦀',
        accent: '#fb923c',
        kicker: 'RAMA rust · CICLO DE REFINAMIENTO v2.0-rust-refined (R9–R13) · AGX + DUAL-KAWASE + PRESETS + 1080P + SINCRROTRÓN + WEB HARNESS',
        title: 'Rust-First · v2.0-rust-refined (R9–R13)',
        desc: 'Ciclo de refinamiento v2.0-rust-refined sobre la base R0–R8: R9 acabado cinematográfico HDR (R9.1 tonemapping AgX vs ACES con exposición EV y auto-exposición logarítmica; R9.2 pirámide PSF Dual-Kawase de 4 niveles; R9.3 estratos keplerianos finos y AA selectivo 3× en el anillo de fotones), R10 catálogo de 9 presets astrofísicos con Censura Cósmica para super-extremales y perfiles JSON por archivo, R11 optimización 1080p en RX 7600 (empty-space skipping, RK2 en campo lejano, terminación temprana y escala interna 0.50×–1.00×; KinematicAnalytic 23.0 → 59.9 FPS, Grmhd4D 32.9 → 66.6 FPS, LiveFluid2D 70.3 FPS), R12 emisión sincrotrón térmica relativista en Grmhd4D y re-muestreo polar estirado MKS en tools/hdf5_to_bhvol.py, y R13 harness WebGPU/WASM en web-harness/ + tools/build-wasm.sh.',
        pills: [
          { label: 'AgX por defecto · ACES opcional', cls: 'pill-cyan' },
          { label: 'Exposición −3..+3 EV + auto-exposición', cls: 'pill-cyan' },
          { label: 'PSF Dual-Kawase · 4 niveles', cls: 'pill-green' },
          { label: 'AA selectivo 3× en b_crit', cls: 'pill-green' },
          { label: '9 presets astrofísicos + JSON', cls: 'pill-cyan' },
          { label: 'Super-extremal bloqueado · Censura Cósmica', cls: 'pill-dim' },
          { label: '1080p · 59.9 / 66.6 / 70.3 FPS', cls: 'pill-green' },
          { label: 'Escala interna 0.50×–1.00×', cls: 'pill-cyan' },
          { label: 'Sincrotrón térmico · I_obs = g³ j_ν ds', cls: 'pill-green' },
          { label: 'Re-muestreo polar MKS · 128×96×64', cls: 'pill-cyan' },
          { label: 'Harness WebGPU/WASM · build-wasm.sh', cls: 'pill-cyan' },
          { label: 'verify-rust.sh 0 warnings', cls: 'pill-dim' }
        ],
        callouts: [
          {
            kind: 'gold',
            title: 'Estado v2.0-rust-refined: R9–R13 cerrados (2026-12-17)',
            html: '<strong>R9.1</strong> curva <strong>AgX</strong> (matriz inset → log2 → sigmoide 6.º orden → matriz outset) en <code>compose.wgsl</code>, selector <code>TonemapMode</code> (<code>AgX</code> por defecto / <code>ACES</code>) en <code>uniforms.rs</code> (<code>u_tonemap</code> offset 20, 32 B intactos) y <code>settings.rs</code>, slider <code>Exposición [EV]</code> (−3..+3) y auto-exposición logarítmica suave en <code>app.rs</code>. <strong>R9.2</strong> pirámide <strong>Dual-Kawase de 4 niveles</strong> (<code>W/2</code>, <code>W/4</code>, <code>W/8</code>, <code>W/16</code> en <code>Rgba16Float</code>, downsample 5-taps + upsample aditivo 8-taps con pesos <code>[0.42, 0.36, 0.28]</code>) en <code>blur.wgsl</code> y <code>pipeline.rs</code>. <strong>R9.3</strong> estratos log-polares keplerianos cizallados <code>strata1</code>/<code>strata2</code> y AA selectivo 3× en la banda <code>b ∈ [b_lo, b_hi]</code> alrededor de <code>b_crit</code> en <code>scene.wgsl</code>. <strong>R10</strong> 9 presets astrofísicos en <code>presets.rs</code> y perfiles JSON en <code>~/.config/blackhole-sim/presets/*.json</code> en <code>app.rs</code>. <strong>R11</strong> optimizaciones 1080p y <code>render_scale</code> <code>0.50×–1.00×</code>: <code>KinematicAnalytic</code> <strong>23.0 → 59.9 FPS</strong>, <code>Grmhd4D</code> <strong>32.9 → 66.6 FPS</strong>, <code>LiveFluid2D</code> <strong>70.3 FPS</strong> en RX 7600. <strong>R12</strong> <code>GrmhdEmissionModel</code> (<code>ThermalPlanck</code> / <code>ThermalSynchrotron</code>) y re-muestreo polar estirado MKS en <code>tools/hdf5_to_bhvol.py</code>. <strong>R13</strong> harness WebGPU/WASM en <code>web-harness/</code> y <code>tools/build-wasm.sh</code>.'
          }
        ],
        tabs: [
          { id: 'r9', label: 'R9 · HDR, PSF y anillo' },
          { id: 'r10', label: 'R10 · Presets astrofísicos' },
          { id: 'r11', label: 'R11 · Optimización 1080p' },
          { id: 'r12', label: 'R12 · Sincrotrón + MKS' },
          { id: 'r13', label: 'R13 · Harness WebGPU/WASM' }
        ],
        itemsHeading: '⚙️ Detalle de hitos R9–R13 (v2.0-rust-refined)',
        items: [
          {
            id: 'rust-r9-1-agx',
            title: 'R9.1 — Tonemapping AgX vs ACES, exposición EV y auto-exposición HDR',
            tag: 'bh-render · bh-frontend-core',
            status: 'verified',
            tab: 'r9',
            source: { file: 'assets/shaders/compose.wgsl + crates/bh-render/src/uniforms.rs + crates/bh-frontend-core/src/settings.rs + crates/bh-native/src/app.rs', lines: 'AgX vs ACES + control de exposición', symbols: ['TonemapMode', 'u_tonemap', 'Exposición [EV]', 'auto-exposición logarítmica', 'ComposeUniforms 32 B'] },
            bullets: [
              'Implementada la curva <strong>AgX</strong> en <code>assets/shaders/compose.wgsl</code>: matriz <em>inset</em> → <code>log2</code> → sigmoide de 6.º orden → matriz <em>outset</em>, orientada a evitar el viraje a cian en el ala azul de alto <em>beaming</em> y preservar detalle en las hebras tenues del ala que se aleja.',
              'Añadido selector <code>TonemapMode</code> (<code>AgX</code> por defecto / <code>ACES</code>) en <code>crates/bh-render/src/uniforms.rs</code> mediante <code>u_tonemap</code> en offset 20 con <code>ComposeUniforms</code> de 32 B intactos, expuesto en <code>crates/bh-frontend-core/src/settings.rs</code> y el panel nativo.',
              'Control de exposición manual <code>Exposición [EV]</code> en rango <code>−3..+3 EV</code> y <em>auto-exposición</em> logarítmica suave con adaptación temporal en <code>crates/bh-native/src/app.rs</code>; la exposición efectiva compone <code>exposure × 2^(EV manual + EV automático)</code> en <code>ComposeUniforms</code>.',
              'Gate: <code>./verify-rust.sh</code> verde (0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-r9-2-dual-kawase',
            title: 'R9.2 — PSF de lente multi-escala: pirámide Dual-Kawase de 4 niveles',
            tag: 'bh-render · HDR',
            status: 'verified',
            tab: 'r9',
            source: { file: 'assets/shaders/blur.wgsl + crates/bh-render/src/pipeline.rs', lines: 'pirámide 4 niveles en Rgba16Float', symbols: ['Dual-Kawase', 'Rgba16Float', 'downsample 5-taps', 'upsample aditivo 8-taps', '[0.42, 0.36, 0.28]'] },
            bullets: [
              'Sustituido el blur separable de 1 nivel por una pirámide <strong>Dual-Kawase de 4 niveles</strong> con resoluciones decrecientes <code>W/2</code>, <code>W/4</code>, <code>W/8</code> y <code>W/16</code> en texturas <code>Rgba16Float</code>, implementada en <code>assets/shaders/blur.wgsl</code> y <code>crates/bh-render/src/pipeline.rs</code>.',
              'Downsample de 5 taps (centro ×4 + 4 diagonales ×1) y upsample aditivo de 8 taps tipo <em>tent filter</em> (4 cardinales ×1 + 4 diagonales ×2) con pesos calibrados <code>[0.42, 0.36, 0.28]</code> por nivel.',
              'Resultado: halo ancho de baja energía acompañando el pico asimétrico de <code>g⁴</code> junto a un núcleo estrecho, sin lavar la sombra del horizonte ni el contraste de los filamentos; <code>black_frac</code> en la sonda permanece intacto.',
              'Gate: <code>./verify-rust.sh</code> verde (0 warnings, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-r9-3-kepler-aa',
            title: 'R9.3 — Estratos keplerianos finos y AA selectivo 3× en el anillo de fotones',
            tag: 'shader · KinematicAnalytic',
            status: 'verified',
            tab: 'r9',
            source: { file: 'assets/shaders/scene.wgsl + crates/bh-render/src/pipeline.rs', lines: 'strata1/strata2 + AA selectivo 3×', symbols: ['strata1', 'strata2', 'b_crit', 'AA selectivo 3×', 'anillo de fotones'] },
            bullets: [
              'Añadidos estratos log-polares keplerianos cizallados <code>strata1</code>/<code>strata2</code> con atenuación de borde exterior en <code>KinematicAnalytic</code>, refinando la estructura filamentosa del disco analítico con cizalladura diferencial y semitransparencia en bordes.',
              'Implementado supermuestreo selectivo 3× en <code>assets/shaders/scene.wgsl</code> restringido a la estrecha banda del parámetro de impacto crítico <code>b ∈ [b_lo, b_hi]</code> alrededor de <code>b_crit</code>.',
              'Resuelve un anillo de fotones continuo de <code>1–2 px</code> sin penalizar el ~95% restante del frame; la paridad de la sonda y la asimetría de <em>beaming</em> se conservan.',
              'Gate: <code>./verify-rust.sh</code> verde (0 warnings, paridad sonda intacta, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-r10-presets',
            title: 'R10 — Catálogo de 9 presets astrofísicos y perfiles JSON por archivo',
            tag: 'bh-frontend-core · bh-native',
            status: 'verified',
            tab: 'r10',
            source: { file: 'crates/bh-frontend-core/src/presets.rs + crates/bh-native/src/app.rs', lines: '9 presets integrados + persistencia JSON', symbols: ['AstrophysicalProfile', 'builtin_astrophysical_presets', 'UserProfileStore', '~/.config/blackhole-sim/presets/*.json', 'Censura Cósmica'] },
            bullets: [
              'Alineados los 9 presets astrofísicos integrados en <code>crates/bh-frontend-core/src/presets.rs</code> (datos puros <code>Serialize</code>/<code>Deserialize</code> y <code>wasm32</code>-safe) con las inclinaciones y espines exactos de <code>PLAN.md</code>; cada perfil encapsula agujero negro, disco, emisión, cámara e inclinación y calidad.',
              'Contrato de honestidad: si un preset GRMHD (<code>Sgr A*</code> / <code>M87*</code>) no dispone de un <code>.bhvol</code> externo cargado, la UI muestra la etiqueta explícita del sustituto activo (<code>grmhd_hint</code>) en lugar de simular datos reales.',
              'Contrato físico: el preset <strong>Super-extremal</strong> (<code>|a*| &gt; 1</code>) se conserva como entrada rechazada con mensaje explicativo de la <strong>Hipótesis de Censura Cósmica Débil</strong> (Penrose 1969), sin corromper la métrica; la simulación permanece en el dominio <code>|a*| ≤ 0.998</code>.',
              'Persistencia de perfiles personalizados del usuario por archivo JSON en <code>~/.config/blackhole-sim/presets/*.json</code> solo en <code>bh-native</code> (<code>UserProfileStore</code> con validación <code>Settings::validate</code>, <code>upsert</code>/<code>remove_by_id</code>); <code>bh-frontend-core</code> permanece agnóstico a sistema de archivos.',
              'Gate: tests unitarios de serialización y validación en <code>bh-frontend-core</code> + <code>./verify-rust.sh</code> verde (0 warnings, <code>wasm32</code> OK).'
            ],
            table: {
              title: 'Catálogo R10 de 9 presets astrofísicos integrados',
              headers: ['Preset', 'Parámetros físicos', 'Nota'],
              rows: [
                ['Schwarzschild canónico', 'a* = 0.000 · 10 M☉ · Page–Thorne · θ₀ = 75°', 'Referencia analítica exacta'],
                ['Límite de Thorne', 'a* = +0.998 · 10 M☉ · Page–Thorne · θ₀ = 82°', 'Tope físico de espín (Thorne 1974)'],
                ['Kerr retrógrado', 'a* = −0.900 · 10 M☉ · r_ISCO ≈ 8.72 M', 'Disco contrarrotante con ISCO extendido'],
                ['Kerr extremal (NHEK)', 'a* ≈ 0.9999', 'Nota pedagógica sobre el límite NHEK'],
                ['Super-extremal', '|a*| > 1 · bloqueado', 'Excluido por Censura Cósmica Débil con mensaje en UI'],
                ['Binaria X estelar (Cyg X-1)', '21 M☉ · a* = +0.950 · θ₀ = 27°', 'Disco delgado caliente'],
                ['Sgr A* (RIAF / SANE)', '4.3×10⁶ M☉ · a* = +0.500 · θ₀ = 30°', 'Usa demo SANE 4D si no hay .bhvol externo'],
                ['M87* (EHT / MAD)', '6.5×10⁹ M☉ · a* = +0.900 · θ₀ = 17°', 'Usa demo MAD 4D si no hay .bhvol externo'],
                ['Anillos de fotones (laboratorio)', 'a* = +0.940 · θ₀ = 88° · disco estrecho', 'Alta precisión enfocada en r_ph y b_crit']
              ]
            }
          },
          {
            id: 'rust-r11-opt1080p',
            title: 'R11 — Optimización 1080p: empty-space skipping, RK2 lejano, bloom half-res y escala interna 0.50×–1.00×',
            tag: 'rendimiento · 1080p',
            status: 'verified',
            tab: 'r11',
            source: { file: 'assets/shaders/scene.wgsl + crates/bh-render/src/pipeline.rs + crates/bh-frontend-core/src/settings.rs + crates/bh-native/src/app.rs', lines: 'optimizaciones 1080p + render_scale', symbols: ['empty-space skipping', 'RK2', 'trans < 0.005', 'render_scale', 'resize_scaled', 'Interactivo 0.75×', 'Científico 1.0×', 'Captura Alta'] },
            bullets: [
              'Implementados <em>empty-space skipping</em> y paso geodésico adaptativo en <code>assets/shaders/scene.wgsl</code>, más integración <strong>RK2</strong> en campo vacío lejano (<code>r &gt; 10 M</code>, <code>!inMedium</code>), reduciendo a la mitad las evaluaciones de curvatura con error controlado.',
              'Terminación temprana exacta tras el periastro (<code>trans &lt; 0.005</code> con <code>rDotV &gt; 0</code> y <code>r &gt; 3.5 M</code>) y 1 punto de llamada a <code>traceRay</code> en el AA selectivo 2× del anillo de fotones; reducción de octavas/sub-muestras y bloom a media resolución en <code>pipeline.rs</code> y <code>scene.wgsl</code>.',
              'Añadida escala interna <code>render_scale</code> en <code>0.50×–1.00×</code> en <code>settings.rs</code> (validación de rango), redimensionado escalado de texturas HDR con <code>resize_scaled</code> en <code>pipeline.rs</code> y perfiles <code>Interactivo 0.75×</code>, <code>Científico 1.0×</code> y <code>Captura Alta</code> en <code>app.rs</code>.',
              'Gate: <code>./verify-rust.sh</code> verde (0 warnings, paridad sonda intacta, <code>wasm32</code> OK). Benchmark RX 7600 (<code>--release</code>, 60 frames, Media 384 pasos, <code>1.0×</code> nativo): tabla antes/después inferior.'
            ],
            table: {
              title: 'Benchmark RX 7600 (--release, 60 frames, Media 384 pasos, 1.0× nativo) — antes vs después R11',
              headers: ['Modo', '780×580 antes → después', '1920×1080 antes → después', 'Ganancia 1080p'],
              rows: [
                ['KinematicAnalytic', '12.23 ms · 81.8 FPS → 4.35 ms · 229.7 FPS', '43.50 ms · 23.0 FPS → 16.70 ms · 59.9 FPS', '2.6×'],
                ['Grmhd4D', '7.80 ms · 128.2 FPS → 4.18 ms · 239.5 FPS', '30.41 ms · 32.9 FPS → 15.03 ms · 66.6 FPS', '2.0×'],
                ['LiveFluid2D', '3.65 ms · 274.1 FPS → 4.05 ms · 247.2 FPS', '12.96 ms · 77.2 FPS → 14.23 ms · 70.3 FPS', '70.3 FPS con AA/refinamiento']
              ]
            }
          },
          {
            id: 'rust-r12-synchrotron',
            title: 'R12 — Emisión sincrotrón térmica relativista en Grmhd4D y re-muestreo polar estirado MKS',
            tag: 'bh-grmhd · shader',
            status: 'verified',
            tab: 'r12',
            source: { file: 'crates/bh-frontend-core/src/settings.rs + crates/bh-native/src/app.rs + assets/shaders/scene.wgsl + tools/hdf5_to_bhvol.py + crates/bh-native/tests/probe_regression.rs', lines: 'emisión sincrotrón + re-muestreo MKS', symbols: ['GrmhdEmissionModel', 'ThermalPlanck', 'ThermalSynchrotron', 'resample_polar_stretched', '--polar-stretch', '--target-ntheta', '--generate-mri-fixture', 'grmhd_4d_synchrotron_renders_without_nan_and_preserves_shadow'] },
            bullets: [
              'Añadido <code>GrmhdEmissionModel</code> (<code>ThermalPlanck</code> / <code>ThermalSynchrotron</code>) en <code>crates/bh-frontend-core/src/settings.rs</code> con selector en <code>crates/bh-native/src/app.rs</code> para conmutar la emisión en modo <code>Grmhd4D</code> entre Planck térmico y sincrotrón térmico.',
              'Canal de emisión sincrotrón relativista ópticamente delgada en <code>assets/shaders/scene.wgsl</code>: <code>j_ν ∝ n_e B² θ_e² exp(−1.8899 X^(1/3))</code> e <code>I_obs = g³ j_{ν_em} ds</code>, usando densidad, temperatura electrónica y campo magnético |B| almacenados en <code>.bhvol</code>; los voxeles transportan <code>rho</code>, <code>temp</code>, <code>omega</code> y <code>bmag</code>.',
              'Actualizado <code>tools/hdf5_to_bhvol.py</code> con re-muestreo polar estirado <strong>MKS</strong>: <code>resample_polar_stretched</code> mapea la malla <code>θ(x2) = π x2 + 0.5(1 − h) sin(2π x2)</code> a una malla uniforme <code>θ ∈ [0, π]</code> mediante interpolación lineal, con banderas <code>--polar-stretch</code> (<code>h_slope</code>; &lt;1 concentra la resolución en el ecuador) y <code>--target-ntheta</code>.',
              'Generador reproducible <code>--generate-mri-fixture</code> de snapshot MRI magnetizado <code>128×96×64</code> (<code>h_slope = 0.35</code>, turbulencia multi-modo <code>m = 1, 2, 3, 5</code>, <code>r_min = 1.5</code>, <code>r_max = 36</code>) para validar sin archivo externo; añadida regresión GPU <code>grmhd_4d_synchrotron_renders_without_nan_and_preserves_shadow</code> en <code>crates/bh-native/tests/probe_regression.rs</code>.',
              'Gate: <code>./verify-rust.sh</code> verde (0 warnings, 8/8 regresiones GPU, <code>wasm32</code> OK).'
            ]
          },
          {
            id: 'rust-r13-web-harness',
            title: 'R13 — Harness WebGPU/WASM en web-harness/ y compilación con tools/build-wasm.sh',
            tag: 'bh-web · entrega web',
            status: 'verified',
            tab: 'r13',
            source: { file: 'web-harness/index.html + web-harness/main.js + tools/build-wasm.sh + crates/bh-web/src/lib.rs', lines: 'harness WebGPU/WASM + build wasm32', symbols: ['bh_web.wasm', 'navigator.gpu', 'scene.wgsl', 'getCompilationInfo', 'bh_web_kerr_photon_r', 'build-wasm.sh'] },
            bullets: [
              'Creado el harness mínimo en <code>web-harness/index.html</code> + <code>web-harness/main.js</code> para validar la única fuente de verdad Rust/WGPU en navegador: tarjeta 1 carga <code>./bh_web.wasm</code> con <code>fetch</code> + <code>WebAssembly.instantiate</code>, slider de espín <code>a* ∈ [0, 0.998]</code> (por defecto <code>0.900</code>) y consulta la ABI C <code>bh_web_kerr_horizon_r</code>, <code>bh_web_kerr_photon_r</code>, <code>bh_web_kerr_isco_r</code>, <code>bh_web_b_crit</code>, además de <code>bh_web_shader_count</code> y <code>bh_web_scene_uniforms_size</code>.',
              'Tarjeta 2 comprueba <code>navigator.gpu</code>, solicita adaptador y dispositivo WebGPU, descarga <code>../assets/shaders/scene.wgsl</code>, crea el <code>GPUShaderModule</code> y reporta errores de compilación WGSL con <code>getCompilationInfo()</code> (0 errores si el shader compila).',
              '<code>tools/build-wasm.sh</code> compila <code>./tools/cargo.sh build -p bh-web --target wasm32-unknown-unknown --release</code> y copia <code>bh_web.wasm</code> desde <code>CARGO_TARGET_DIR</code> (<code>~/.cache/blackhole-sim-target/wasm32-unknown-unknown/release/bh_web.wasm</code>) a <code>web-harness/bh_web.wasm</code>; si el archivo falta, el harness muestra el error HTTP e indica ejecutar el script.',
              'Servir la raíz del repo por HTTP (el harness usa módulos ES y <code>fetch</code>, no funciona sobre <code>file://</code>): <code>python3 -m http.server 8080</code> y abrir <code>http://localhost:8080/web-harness/</code>.',
              'Gate R13: build <code>wasm32</code> funcional con <code>tools/build-wasm.sh</code> + <code>./verify-rust.sh</code> verde (0 warnings) y cierre del ciclo <code>v2.0-rust-refined</code>.'
            ],
            code: { lang: 'bash', snippet: './tools/build-wasm.sh\npython3 -m http.server 8080\n# abrir http://localhost:8080/web-harness/' }
          }
        ]
      });
    }

    if (Array.isArray(changelog)) {
      if (!changelog.some(function (e) { return e.id === 'chg-r9'; })) {
        changelog.unshift({
          id: 'chg-r9',
          version: 'R9 — HDR cinematográfico: AgX, PSF Dual-Kawase y anillo de fotones (R9.1–R9.3)',
          date: '2026-12-17',
          type: 'feat',
          category: 'Rust · Render HDR',
          impact: 'Tonemapping AgX por defecto frente a ACES con exposición EV −3..+3 y auto-exposición logarítmica; pirámide PSF Dual-Kawase de 4 niveles (W/2..W/16, pesos 0.42/0.36/0.28) sin degradar black_frac; estratos keplerianos finos y AA selectivo 3× en el anillo de fotones; verify-rust.sh verde sin warnings',
          title: 'R9 cerrado: acabado cinematográfico HDR con AgX, PSF multi-escala y AA selectivo en b_crit',
          what: 'R9.1 implementa la curva AgX (matriz inset → log2 → sigmoide de 6.º orden → matriz outset) en assets/shaders/compose.wgsl con selector TonemapMode (AgX por defecto / ACES) en crates/bh-render/src/uniforms.rs (u_tonemap en offset 20, ComposeUniforms de 32 B intactos) y crates/bh-frontend-core/src/settings.rs, más slider Exposición [EV] (−3..+3) y auto-exposición logarítmica con adaptación temporal suave en crates/bh-native/src/app.rs. R9.2 sustituye el blur separable de 1 nivel por una pirámide Dual-Kawase de 4 niveles (W/2, W/4, W/8, W/16 en Rgba16Float, downsample 5-taps + upsample aditivo 8-taps con pesos [0.42, 0.36, 0.28]) en assets/shaders/blur.wgsl y crates/bh-render/src/pipeline.rs, preservando el núcleo estrecho y la sombra del horizonte. R9.3 añade estratos log-polares keplerianos cizallados strata1/strata2 con atenuación de borde exterior en KinematicAnalytic y supermuestreo selectivo 3× en assets/shaders/scene.wgsl restringido a la banda b ∈ [b_lo, b_hi] alrededor de b_crit para resolver el anillo de fotones continuo de 1–2 px sin penalizar el ~95% restante del frame. Verificación: ./verify-rust.sh verde (0 warnings, paridad de sonda intacta, wasm32 OK).',
          why: 'Alcanzar el acabado visual cinematográfico del panel (c) preservando T_obs = g T_em e I_obs = g⁴ I_em, sin lavar la sombra ni el contraste de filamentos y sin penalizar el rendimiento del frame completo.',
          items: ['rust-r9-1-agx', 'rust-r9-2-dual-kawase', 'rust-r9-3-kepler-aa']
        });
      }
      if (!changelog.some(function (e) { return e.id === 'chg-r10'; })) {
        changelog.unshift({
          id: 'chg-r10',
          version: 'R10 — Catálogo de presets astrofísicos y perfiles JSON',
          date: '2026-12-17',
          type: 'feat',
          category: 'Rust · Presets',
          impact: '9 presets integrados (Schwarzschild 75°, Thorne 82°, Kerr retrógrado ISCO 8.7 M, Kerr extremal NHEK, super-extremal bloqueado por Censura Cósmica, Cyg X-1 27°, Sgr A* 30°, M87* 17°, Anillos de fotones 88°) y persistencia JSON por archivo en ~/.config/blackhole-sim/presets/*.json; verify-rust.sh verde',
          title: 'R10 cerrado: catálogo de 9 presets astrofísicos con contrato de honestidad y perfiles JSON',
          what: 'Alineados los 9 presets astrofísicos integrados en crates/bh-frontend-core/src/presets.rs (Serialize/Deserialize, wasm32-safe) con las inclinaciones y espines exactos de PLAN.md: Schwarzschild canónico (a*=0.000, 10 M☉, Page–Thorne, θ₀=75°), Límite de Thorne (a*=+0.998, 10 M☉, Page–Thorne, θ₀=82°), Kerr retrógrado (a*=−0.900, 10 M☉, r_ISCO≈8.72 M), Kerr extremal (a*≈0.9999, nota NHEK), Super-extremal (|a*|>1 bloqueado por Censura Cósmica Débil con mensaje explicativo en UI sin corromper la métrica), Cyg X-1 (21 M☉, a*=+0.950, θ₀=27°), Sgr A* RIAF/SANE (4.3×10⁶ M☉, a*=+0.500, θ₀=30°), M87* EHT/MAD (6.5×10⁹ M☉, a*=+0.900, θ₀=17°) y Anillos de fotones (a*=+0.940, θ₀=88°, disco estrecho). Contrato de honestidad: los presets GRMHD sin .bhvol externo muestran etiqueta explícita del sustituto activo. Persistencia de perfiles personalizados por archivo JSON en ~/.config/blackhole-sim/presets/*.json solo en bh-native (UserProfileStore con validación, upsert y remove_by_id). Verificación: tests unitarios de serialización/validación + ./verify-rust.sh verde (0 warnings, wasm32 OK).',
          why: 'Unificar parámetros de agujero negro, disco, emisión, cámara y calidad en perfiles reproducibles y compartibles, manteniendo rigor físico (censura cósmica y etiquetado explícito de sustitutos) y núcleo wasm32-safe.',
          items: ['rust-r10-presets']
        });
      }
      if (!changelog.some(function (e) { return e.id === 'chg-r11'; })) {
        changelog.unshift({
          id: 'chg-r11',
          version: 'R11 — Optimización 1080p (empty-space skipping, RK2 lejano y escala interna)',
          date: '2026-12-17',
          type: 'perf',
          category: 'Rust · Rendimiento',
          impact: 'RX 7600 1080p: KinematicAnalytic 23.0→59.9 FPS (2.6×), Grmhd4D 32.9→66.6 FPS (2.0×), LiveFluid2D 70.3 FPS; escala interna 0.50×–1.00× con perfiles Interactivo 0.75× / Científico 1.0× / Captura Alta; verify-rust.sh verde',
          title: 'R11 cerrado: fluidez 1080p en RX 7600 con empty-space skipping, RK2 en campo lejano y resolución dinámica',
          what: 'assets/shaders/scene.wgsl incorpora empty-space skipping y paso geodésico adaptativo, RK2 en campo vacío lejano (r>10 M, !inMedium), terminación temprana exacta tras el periastro (trans<0.005, rDotV>0, r>3.5 M), 1 punto de llamada a traceRay en el AA selectivo 2× del anillo de fotones y reducción de octavas/sub-muestras; pipeline.rs aplica bloom a media resolución. settings.rs añade render_scale validado en [0.50, 1.00], pipeline.rs implementa resize_scaled para texturas HDR escaladas y app.rs expone los perfiles Interactivo 0.75×, Científico 1.0× y Captura Alta. Benchmark RX 7600 (--release, 60 frames, Media 384 pasos, 1.0× nativo): KinematicAnalytic 780×580 12.23→4.35 ms (81.8→229.7 FPS) | 1080p 43.50→16.70 ms (23.0→59.9 FPS, 2.6×); Grmhd4D 780×580 7.80→4.18 ms (128.2→239.5 FPS) | 1080p 30.41→15.03 ms (32.9→66.6 FPS, 2.0×); LiveFluid2D 780×580 4.05 ms (247.2 FPS) | 1080p 14.23 ms (70.3 FPS). Verificación: ./verify-rust.sh verde (0 warnings, paridad sonda intacta, wasm32 OK).',
          why: 'Llevar la experiencia interactiva a ≥60 FPS en 1080p sobre RX 7600 sin sacrificar precisión de sombra y ofreciendo un compromiso explícito entre fluidez y calidad científica.',
          items: ['rust-r11-opt1080p']
        });
      }
      if (!changelog.some(function (e) { return e.id === 'chg-r12'; })) {
        changelog.unshift({
          id: 'chg-r12',
          version: 'R12 — Emisión sincrotrón térmica GRMHD y re-muestreo polar MKS',
          date: '2026-12-17',
          type: 'feat',
          category: 'Rust · GRMHD',
          impact: 'GrmhdEmissionModel (ThermalPlanck/ThermalSynchrotron) en Grmhd4D con j_ν ∝ n_e B² θ_e² exp(−1.8899 X^⅓) e I_obs = g³ j_ν ds; tools/hdf5_to_bhvol.py con re-muestreo polar estirado MKS (--polar-stretch, --target-ntheta) y fixture MRI 128×96×64 (--generate-mri-fixture); 8/8 regresiones GPU y verify-rust.sh verde',
          title: 'R12 cerrado: emisión sincrotrón térmica relativista y soporte de malla polar estirada MKS en snapshots GRMHD',
          what: 'crates/bh-frontend-core/src/settings.rs añade GrmhdEmissionModel (ThermalPlanck / ThermalSynchrotron) con selector en crates/bh-native/src/app.rs, y assets/shaders/scene.wgsl implementa el canal de emisión sincrotrón relativista ópticamente delgada j_ν ∝ n_e B² θ_e² exp(−1.8899 X^(1/3)), I_obs = g³ j_{ν_em} ds, a partir de densidad, temperatura electrónica y |B| del .bhvol. tools/hdf5_to_bhvol.py incorpora resample_polar_stretched para mapear la malla MKS θ(x2)=π x2 + 0.5(1−h) sin(2π x2) a θ uniforme con --polar-stretch y --target-ntheta, más --generate-mri-fixture determinista 128×96×64 (h_slope=0.35, spin 0.90, turbulencia m=1,2,3,5). Añadida regresión GPU grmhd_4d_synchrotron_renders_without_nan_and_preserves_shadow en crates/bh-native/tests/probe_regression.rs. Verificación: ./verify-rust.sh verde (0 warnings, 8/8 regresiones GPU, wasm32 OK).',
          why: 'Habilitar visualización de datos GRMHD reales (Athena++/BHAC/HARM3D) con emisión físicamente acorde a flujos ópticamente delgados y soportar la malla polar estirada típica hacia el ecuador.',
          items: ['rust-r12-synchrotron']
        });
      }
      if (!changelog.some(function (e) { return e.id === 'chg-r13'; })) {
        changelog.unshift({
          id: 'chg-r13',
          version: 'v2.0-rust-refined — R13: Harness WebGPU/WASM y cierre v2',
          date: '2026-12-17',
          type: 'feat',
          category: 'Rust · Entrega Web',
          impact: 'Harness WebGPU/WASM en web-harness/ (bh_web.wasm + ABI C de radios Kerr + compilación de scene.wgsl en navegador) y tools/build-wasm.sh; cierre del ciclo v2.0-rust-refined (R9–R13)',
          title: 'R13 cerrado: harness WebGPU/WASM en navegador y compilación reproducible con tools/build-wasm.sh',
          what: 'web-harness/index.html + web-harness/main.js cargan bh_web.wasm y exponen un slider de espín a* ∈ [0, 0.998] que consulta la ABI C bh_web_kerr_horizon_r, bh_web_kerr_photon_r, bh_web_kerr_isco_r, bh_web_b_crit, bh_web_shader_count y bh_web_scene_uniforms_size; la segunda tarjeta valida navigator.gpu, solicita adaptador/dispositivo WebGPU, descarga ../assets/shaders/scene.wgsl y comprueba su compilación WGSL con getCompilationInfo(). tools/build-wasm.sh compila ./tools/cargo.sh build -p bh-web --target wasm32-unknown-unknown --release y copia bh_web.wasm desde CARGO_TARGET_DIR a web-harness/. Guía de servicio local: python3 -m http.server 8080 y abrir http://localhost:8080/web-harness/. Cierra el ciclo de refinamiento v2.0-rust-refined documentando R9–R13 en Documentación.html.',
          why: 'Exponer el núcleo Rust/WGPU en navegador manteniendo una sola fuente de verdad, con un harness mínimo reproducible que valide WASM y WGSL antes de integraciones web mayores, y cerrar el ciclo v2.0-rust-refined.',
          items: ['rust-r13-web-harness']
        });
      }
    }
  })();

// R14–R18.1-fix: catálogo estelar/jets, Prerenderizado físico, Cinematográfico y captura PNG.
(function () {
  var site = window.DOC_SITE;
  var changelog = window.DOC_CHANGELOG;
  if (!site) return;
  if (site.meta && Array.isArray(site.meta.pills)) {
    if (!site.meta.pills.some(function (p) { return p.label === 'R16–R18 · Prerenderizado + captura PNG'; })) {
      site.meta.pills.push({ label: 'R16–R18 · Prerenderizado + captura PNG', cls: 'pill-green' });
    }
    site.meta.searchPlaceholder = 'Buscar en Rust R0–R18.1-fix, Núcleo Físicas, Interface o Render y visuales...';
  }
  if (site.overview) {
    var tail = ' Cierre beta R16–R18.1-fix (2026-12-18): Prerenderizado CPU f64 con Exacto covariante y Cinematográfico 3D (retonemap en vivo), evolución física del disco Cinematográfico (perfil NT continuo, estratificación térmica, FBM cizallada sin Worley, path tracing multi-rebote) y captura/exportación PNG multi-resolución (Actual/1080p/1440p/4K/8K) con autonumeración, exportación asíncrona y paridad sRGB/lineal verificada.';
    if (typeof site.overview.desc === 'string' && site.overview.desc.indexOf('Cierre beta R16–R18.1-fix') === -1) {
      site.overview.desc += tail;
    }
    if (Array.isArray(site.overview.stats)) {
      site.overview.stats.push(
        { value: 'Prerenderizado', label: 'CPU f64 Exacto + Cinematográfico (R16)', sub: 'Exacto covariante Kerr RK45 · Cinematográfico 3D · retonemap AgX/ACES en vivo' },
        { value: 'R17 cinemático', label: 'disco físico continuo (R17)', sub: 'f_nt sin escalón 11 M · estratificación vertical · FBM cizallada · path tracing 0..8 rebotes' },
        { value: 'Actual→8K', label: 'captura PNG multi-resolución (R18)', sub: 'offscreen render_scale 1.0 · autonumeración _001 · exportación exacta asíncrona' },
        { value: 'sRGB IEC', label: 'paridad de captura (R18.1-fix)', sub: 'swapchain *Srgb · linear_to_srgb_u8 · tests de luminancia viewport vs captura' }
      );
    }
    if (Array.isArray(site.overview.callouts)) {
      if (!site.overview.callouts.some(function (c) { return c.title && c.title.indexOf('R16–R18.1-fix') !== -1; })) {
        site.overview.callouts.unshift({
          kind: 'gold',
          title: 'Cierre beta R16–R18.1-fix — Prerenderizado, Cinematográfico y captura PNG (2026-12-18)',
          html: '<strong>R16</strong> incorporó el modo <code>Prerenderizado</code> CPU <code>f64</code> con <code>Exacto</code> covariante (Kerr RK45, Novikov–Thorne / <code>.bhvol</code>, radiación de retorno) y <code>Cinematográfico</code> 3D (Doppler <code>g⁴</code>, capas, bloom HDR y <code>ExactFrame::retonemap</code> en vivo). <strong>R17</strong> consolidó el disco <code>Cinematográfico</code>: perfil <code>f_nt</code> continuo sin escalón en 11 M, estratificación térmica vertical, borde orgánico, turbulencia FBM cizallada sin Worley, coherencia laminar, extinción cromática y path tracing volumétrico multi-rebote. <strong>R18.1</strong> añadió captura/exportación PNG multi-resolución (<code>Actual</code>, <code>1080p</code>, <code>1440p</code>, <code>4K</code>, <code>8K</code>) offscreen sin perder estado de simulación, autonumeración <code>_001/_002</code>, exportación asíncrona de 1 frame en Prerenderizado y <code>next_available_path</code>. <strong>R18.1-fix</strong> corrigió la lectura de superficies <code>Rgba16Float</code> y la paridad sRGB/lineal (swapchain preferente <code>*Srgb</code>, <code>linear_to_srgb_u8</code> IEC 61966-2-1 para targets lineales) con tests de luminancia viewport vs captura.'
        });
      }
    }
    if (Array.isArray(site.overview.catalog) && !site.overview.catalog.some(function (c) { return c.viewId === 'sec-rust-r14-r18'; })) {
      site.overview.catalog.unshift({
        viewId: 'sec-rust-r14-r18',
        title: 'Rust-First · R14–R18.1-fix (cierre beta)',
        sub: 'BHCAT001 + Vía Láctea J2000 · jets Blandford–Znajek + 14 clases · Prerenderizado f64 Exacto/Cinematográfico · disco físico continuo y FBM cizallada · captura PNG multi-resolución y paridad sRGB',
        desc: 'Cierre beta: catálogo estelar real y jets relativistas (R14–R15), Prerenderizado CPU f64 con Exacto covariante y Cinematográfico 3D (R16), evolución física del disco Cinematográfico con perfil continuo, estratificación térmica, FBM cizallada, coherencia laminar y path tracing multi-rebote (R17), y captura/exportación PNG multi-resolución con autonumeración, exportación asíncrona y paridad de espacio de color (R18.1/R18.1-fix).',
        badge: 'data-rust.js · 7 ítems',
        accent: '#fb923c'
      });
    }
  }

  if (Array.isArray(site.sections) && !site.sections.some(function (s) { return s.id === 'sec-rust-r14-r18'; })) {
    site.sections.push({
      id: 'sec-rust-r14-r18',
      group: 'rust',
      navLabel: 'Rust R14–R18',
      icon: '🦀',
      accent: '#fb923c',
      kicker: 'RAMA beta · CATÁLOGO ESTELAR + PRERENDERIZADO F64 + CINEMATOGRÁFICO FÍSICO + CAPTURA PNG MULTI-RESOLUCIÓN',
      title: 'Rust-First · R14–R18.1-fix (cierre beta)',
      desc: 'R14–R15: catálogo estelar real .bhcat con Vía Láctea J2000 y jets relativistas Blandford–Znajek con 14 clases astrofísicas. R16: modo Prerenderizado CPU f64 (Exacto covariante y Cinematográfico 3D) con retonemap HDR en vivo. R17: disco Cinematográfico físico continuo sin escalón en 11 M, estratificación vertical, borde orgánico, FBM cizallada sin Worley, coherencia laminar, extinción cromática y path tracing multi-rebote. R18.1 y R18.1-fix: captura/exportación PNG multi-resolución en todos los modos, autonumeración, exportación asíncrona y paridad sRGB/lineal.',
      pills: [
        { label: 'BHCAT001 · 40k estrellas', cls: 'pill-cyan' },
        { label: 'Jets BZ δ^(3+α) + 14 clases', cls: 'pill-green' },
        { label: 'Prerenderizado f64 Exacto + Cinematográfico', cls: 'pill-cyan' },
        { label: 'Disco f_nt continuo + FBM cizallada', cls: 'pill-green' },
        { label: 'Captura PNG Actual→8K', cls: 'pill-cyan' },
        { label: 'Autonumeración _001', cls: 'pill-green' },
        { label: 'Swapchain *Srgb + IEC 61966-2-1', cls: 'pill-green' },
        { label: 'verify-rust.sh 0 warnings', cls: 'pill-dim' }
      ],
      callouts: [
        {
          kind: 'gold',
          title: 'Estado beta: R14–R18.1-fix cerrados (2026-12-18)',
          html: '<strong>R14–R15</strong> catálogo estelar real <code>BHCAT001</code> y jets Blandford–Znajek con 14 presets. <strong>R16</strong> <code>Prerenderizado</code> CPU <code>f64</code> con <code>Exacto</code> covariante y <code>Cinematográfico</code> 3D con <code>retonemap</code> en vivo. <strong>R17</strong> disco <code>Cinematográfico</code> continuo (sin escalón en 11 M), estratificado en temperatura, con turbulencia FBM cizallada sin Worley y path tracing multi-rebote. <strong>R18.1/R18.1-fix</strong> captura/exportación PNG hasta 8K con autonumeración, exportación asíncrona de 1 frame y paridad sRGB/lineal. <code>./verify-rust.sh</code> verde con 0 warnings y <code>wasm32</code> OK.'
        }
      ],
      tabs: [
        { id: 'r14', label: 'R14 · Catálogo .bhcat' },
        { id: 'r15', label: 'R15 · Jets y clases' },
        { id: 'r16', label: 'R16 · Prerenderizado' },
        { id: 'r17', label: 'R17 · Cinematográfico' },
        { id: 'r18', label: 'R18 · Captura PNG' }
      ],
      itemsHeading: '⚙️ Detalle de hitos R14–R18.1-fix',
      items: [
        {
          id: 'rust-r14-bhcat',
          title: 'R14 — Catálogo estelar real BHCAT001 con lente gravitacional y Vía Láctea J2000',
          tag: 'bh-render · shader',
          status: 'verified',
          tab: 'r14',
          source: { file: 'crates/bh-render/src/star_catalog.rs + tools/build_star_catalog.py + assets/shaders/scene.wgsl', lines: 'BHCAT001 cubemap 6×64×64 + PSF', symbols: ['BhCatHeader', 'StarCatalog', 'from_bytes', 'cubemap 6×64×64', 'PSF 1–2 px'] },
          bullets: [
            'Formato binario <code>BHCAT001</code> (<code>BhCatHeader</code> 32 B, <code>StarCell</code> 8 B, <code>StarRecord</code> 32 B) con índice espacial en cubemap <code>6×64×64</code>, parser fail-fast <code>wasm32</code>-safe y catálogo fallback embebido de anclas J2000 + estrellas galácticas.',
            'Conversor offline <code>tools/build_star_catalog.py</code> para HYG v3 / Gaia DR3 CSV y generador determinista; <code>assets/catalog/stars_hyg.bhcat</code> cargado por la app nativa.',
            'Búsqueda 3×3 en GPU con PSF puntual 1–2 px, colorimetría Planck y Vía Láctea J2000 fotográfica con polvo fractal enrojecido y micro-estrellas; buffers <code>star_cells</code>/<code>star_records</code> en <code>pipeline.rs</code>.'
          ]
        },
        {
          id: 'rust-r15-jets-presets',
          title: 'R15 — Jets relativistas Blandford–Znajek y catálogo ampliado de 14 clases',
          tag: 'shader · presets',
          status: 'verified',
          tab: 'r15',
          source: { file: 'assets/shaders/scene.wgsl + crates/bh-frontend-core/src/presets.rs + crates/bh-native/src/app.rs', lines: 'jets BZ + 14 presets', symbols: ['evalRelativisticJet', 'AstrophysicalProfile', 'builtin_astrophysical_presets', 'u_jet_params'] },
          bullets: [
            'Jet bipolar volumétrico <code>evalRelativisticJet</code> con colimación parabólica <em>spine–sheath</em>, turbulencia advectada, potencia Blandford–Znajek <code>∝ Ω<sub>H</sub>²</code> y beaming Doppler <code>I_obs ∝ δ^(3+α)</code>; acoplado al espín y desactivado en <code>a*=0</code>.',
            'Catálogo de 14 presets agrupados por categoría: Sin Disco (lente pura), Cuásar, Blázar, Microcuásar, Megamáser, Sgr A*, M87*, Cyg X-1, límite de Thorne, Kerr retrógrado, NHEK, super-extremal bloqueado por Censura Cósmica, anillos de fotones y laboratorio.',
            '<code>SceneUniforms</code> 240 B con <code>u_jet_params</code>/<code>u_jet_extra</code> y controles en la pestaña Física; regresión GPU de beaming lateral vs polar y sincrotrón GRMHD.'
          ]
        },
        {
          id: 'rust-r16-prerender',
          title: 'R16 — Prerenderizado CPU f64: Exacto covariante y Cinematográfico 3D con retonemap en vivo',
          tag: 'bh-ref-cpu · bh-native',
          status: 'verified',
          tab: 'r16',
          source: { file: 'crates/bh-ref-cpu/src/exact_movie.rs + crates/bh-native/src/app.rs + crates/bh-frontend-core/src/settings.rs', lines: 'PrerenderMode, ExactFrame, Exponer/Exacto y Cinematográfico', symbols: ['ExactMovieConfig', 'ExactSource', 'ExactFrame::retonemap', 'bake_exact_sequence', 'PrerenderProfile'] },
          bullets: [
            'Modo <code>Prerenderizado</code> CPU <code>f64</code> con perfiles <code>Exacto</code> (geodésicas nulas Kerr RK45 covariantes, disco Novikov–Thorne / <code>.bhvol</code>, radiación de retorno opcional) y <code>Cinematográfico</code> (volumen 3D, Doppler <code>g⁴</code>, capas emisivas/absortivas, bloom HDR).',
            '<code>ExactFrame::retonemap</code> regenera <code>rgba8</code> desde <code>hdr_rgb</code> con AgX/ACES, exposición efectiva, contraste, saturación, bloom y RCAS sin re-trazar rayos; conectado en vivo a la pestaña Gráficos.',
            'Render asíncrono con progreso por píxel/frame, cancelación, secuencia reproducible y exportación PNG/CSV; controles de resolución, SPP, RK45, frames, duración y órbita; ventana Ayuda F2.'
          ]
        },
        {
          id: 'rust-r17-cinematic',
          title: 'R17 — Disco Cinematográfico físico: perfil continuo, estratificación, FBM cizallada y path tracing',
          tag: 'bh-ref-cpu · Cinematográfico',
          status: 'verified',
          tab: 'r17',
          source: { file: 'crates/bh-ref-cpu/src/exact_movie.rs', lines: '1160-1665', symbols: ['eval_shared_fluid_macro', 'eval_cinematic_billows', 'sample_cinematic_layers', 'sample_cinematic_density_coarse'] },
          bullets: [
            'Perfil radial continuo <code>f_nt</code> sin escalón en 11 M, turbulencia desde <code>r_in</code> a <code>r_out</code>, estratificación térmica vertical (<code>cool_z</code>/<code>cool_clump</code>) y borde orgánico <code>outer_env</code> con <code>r_out_local</code> dependiente de <code>f_macro</code>.',
            'Campo espiral unificado (<code>twist_k</code>, <code>spiral_twist</code>, <code>phi_flow</code>) y turbulencia FBM cizallada con doble domain warp Kelvin–Helmholtz y 3 octavas (<code>n_macro</code>, <code>n_med</code>, <code>n_wisp</code>), eliminando celdas Worley y huecos en el plano medio.',
            'Coherencia laminar (warp reducido, pesos 0.62/0.24/0.14), extinción cromática RGB, <em>rim lighting</em> y path tracing volumétrico multi-rebote opcional (<code>cinematic_path_bounces 0..=8</code>) con NEE y ruleta rusa; <code>R17.12</code> fue revertido por decisión visual.'
          ]
        },
        {
          id: 'rust-r18-capture',
          title: 'R18.1 — Captura/exportación PNG multi-resolución y autonumeración en todos los modos',
          tag: 'bh-frontend-core · bh-render · bh-native',
          status: 'verified',
          tab: 'r18',
          source: { file: 'crates/bh-frontend-core/src/settings.rs + crates/bh-render/src/pipeline.rs + crates/bh-native/src/app.rs', lines: 'CaptureResolution + capture_frame_rgba8 + next_available_path', symbols: ['CaptureResolution', 'Renderer::capture_frame_rgba8', 'next_available_path', 'request_exact_png_export'] },
          bullets: [
            '<code>CaptureResolution</code> (<code>Current</code>, <code>P1080</code>, <code>P1440</code>, <code>Uhd4K</code>, <code>Uhd8K</code>) con <code>resolve</code>/<code>label</code> y campo <code>#[serde(default)] capture_resolution</code> en <code>Settings</code>.',
            '<code>Renderer::capture_frame_rgba8</code> acota a <code>max_texture_dimension_2d</code>, redimensiona temporalmente HDR/bloom/post a <code>render_scale = 1.0</code> conservando recursos persistentes (Fluid2D, volúmenes GRMHD, LUT Planck, catálogo estelar), fuerza <code>uTemporalAlpha = 0.0</code> y restaura estado e historial FFX.',
            '<code>next_available_path</code> autonumera <code>_001</code>, <code>_002</code>... en capturas GPU, PNG/CSV de Prerenderizado y telemetría; selector <code>Captura:</code> en Simulación, presets 1440p/4K en Res y exportación asíncrona de 1 frame en Prerenderizado con progreso/cancelar sin alterar la vista previa.'
          ]
        },
        {
          id: 'rust-r18-fix-srgb',
          title: 'R18.1-fix — Lectura Rgba16Float y paridad sRGB/lineal de captura con el viewport',
          tag: 'bh-render · color',
          status: 'verified',
          tab: 'r18',
          source: { file: 'crates/bh-render/src/pipeline.rs + crates/bh-native/src/app.rs + crates/bh-native/tests/probe_regression.rs', lines: '83-166, 1030-1130', symbols: ['linear_to_srgb_u8', 'decode_capture_rgba8', 'capture_frame_rgba8', 'capture_srgb_parity_matches_viewport_luminance_and_2x_resolution'] },
          bullets: [
            'Corregido crash de captura sobre superficies HDR <code>Rgba16Float</code> (8 bytes/téxel): <code>capture_frame_rgba8</code> consulta <code>block_copy_size(None)</code> y decodifica <code>Rgba8*</code>, <code>Bgra8*</code> (swizzle), <code>Rgba16Float</code>, <code>Rgba16Unorm</code> y <code>Rgb10a2Unorm</code>.',
            'Paridad de color: <code>compose.wgsl</code> escribe valores lineales; la app prefiere swapchain <code>*Srgb</code> (hardware lineal→sRGB) y los targets lineales aplican <code>linear_to_srgb_u8</code> IEC 61966-2-1 exacto antes de cuantizar a PNG.',
            'Nuevo test GPU <code>capture_srgb_parity_matches_viewport_luminance_and_2x_resolution</code>: luminancia media y p50 <code>&lt; 0.02</code> entre render normal <code>Bgra8UnormSrgb</code> y captura, y captura 2× con <code>|Δ| &lt; 0.03</code>; <code>ComposeUniforms</code> auditado idéntico al viewport.'
          ]
        }
      ]
    });
  }

  if (Array.isArray(changelog)) {
    var r1415 = changelog.find(function (e) { return e.id === 'chg-r14-r15'; });
    if (r1415) r1415.items = ['rust-r14-bhcat', 'rust-r15-jets-presets'];
    if (!changelog.some(function (e) { return e.id === 'chg-r16'; })) {
      changelog.unshift({
        id: 'chg-r16', version: 'R16 — Prerenderizado CPU f64: Exacto y Cinematográfico', date: '2026-12-18', type: 'feat', category: 'Rust · Prerenderizado', impact: 'Modo Prerenderizado con perfiles Exacto (Kerr RK45 covariante) y Cinematográfico 3D, retonemap HDR en vivo y exportación PNG/CSV', title: 'R16 cerrado: Prerenderizado f64 con Exacto covariante y Cinematográfico 3D', what: 'Nuevo modo Prerenderizado CPU f64 en bh-ref-cpu con Exacto (geodésicas nulas Kerr RK45, Novikov–Thorne/.bhvol, radiación de retorno) y Cinematográfico 3D (Doppler g⁴, capas, bloom HDR, path tracing), ExactFrame::retonemap en vivo, progreso por píxel/frame, cancelación, secuencia reproducible y UI/Ayuda F2.', why: 'Ofrecer máxima fidelidad física y artística offline en f64 sin sacrificar la interacción de la vista previa.', items: ['rust-r16-prerender']
      });
    }
    if (!changelog.some(function (e) { return e.id === 'chg-r17'; })) {
      changelog.unshift({
        id: 'chg-r17', version: 'R17 — Disco Cinematográfico físico continuo y path tracing', date: '2026-12-18', type: 'feat', category: 'Rust · Cinematográfico', impact: 'Perfil f_nt continuo sin escalón en 11 M, estratificación térmica vertical, borde orgánico, FBM cizallada sin Worley, coherencia laminar y rebotes 0..=8', title: 'R17 cerrado: Cinematográfico físico, laminar y multi-rebote', what: 'R17 unificó el campo espiral phi_flow, eliminó Worley y huecos del plano medio, introdujo perfil térmico continuo, estratificación vertical, borde orgánico, FBM cizallada con domain warp moderado y path tracing volumétrico opcional con extinción cromática RGB; R17.7–R17.11 afinaron morfología y rendimiento; R17.12 se revirtió.', why: 'Conseguir un medio gaseoso coherente con la cizalladura kepleriana y relieve 3D creíble manteniendo las invariantes físicas y los tests.', items: ['rust-r17-cinematic']
      });
    }
    if (!changelog.some(function (e) { return e.id === 'chg-r18'; })) {
      changelog.unshift({
        id: 'chg-r18', version: 'R18.1 + R18.1-fix — Captura PNG multi-resolución y paridad sRGB', date: '2026-12-18', type: 'feat', category: 'Rust · Captura', impact: 'Captura/exportación PNG Actual/1080p/1440p/4K/8K en todos los modos, autonumeración _001, exportación asíncrona y paridad sRGB/lineal verificada', title: 'R18.1/R18.1-fix cerrados: captura offscreen multi-resolución y color correcto', what: 'CaptureResolution y capture_frame_rgba8 preservan estado de simulación, exportación asíncrona de 1 frame en Prerenderizado, next_available_path y selector Captura. R18.1-fix corrige lectura Rgba16Float, prefiere swapchain *Srgb y aplica linear_to_srgb_u8 IEC 61966-2-1 a formatos lineales; tests unitarios y GPU de paridad luminosa.', why: 'Permitir imágenes finales de alta calidad a cualquier resolución sin artefactos de gamma ni sobrescritura de archivos.', items: ['rust-r18-capture', 'rust-r18-fix-srgb']
      });
    }
  }
})();
