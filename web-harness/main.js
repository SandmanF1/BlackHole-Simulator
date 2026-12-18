// BlackHole Simulator — Relativistic black hole and accretion disk simulator
// Copyright (C) 2026 Favián M. Ramírez E. (SandmanF1)
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program. If not, see <https://www.gnu.org/licenses/>.

const wasmOut = document.getElementById("wasm-out");
const gpuOut = document.getElementById("gpu-out");
const spinInput = document.getElementById("spin");
const spinVal = document.getElementById("spin-val");

async function initWasm() {
  try {
    const resp = await fetch("./bh_web.wasm");
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} — ejecuta ./tools/build-wasm.sh primero`);
    }
    const bytes = await resp.arrayBuffer();
    const mod = await WebAssembly.compile(bytes);
    const imports = {};
    for (const imp of WebAssembly.Module.imports(mod)) {
      if (!imports[imp.module]) imports[imp.module] = {};
      if (imp.kind === "function") imports[imp.module][imp.name] = () => 0;
    }
    const instance = await WebAssembly.instantiate(mod, imports);
    const ex = instance.exports;

    const renderMetrics = () => {
      const a = Number(spinInput.value);
      spinVal.textContent = a.toFixed(3);
      const rPlus = ex.bh_web_kerr_horizon_r(a);
      const rPh = ex.bh_web_kerr_photon_r(a);
      const rIsco = ex.bh_web_kerr_isco_r(a);
      const bCrit = ex.bh_web_b_crit();
      wasmOut.textContent = [
        `Estado: OK (wasm32-unknown-unknown)`,
        `Shaders WGSL embebidos: ${ex.bh_web_shader_count()}`,
        `SceneUniforms #[repr(C)]: ${ex.bh_web_scene_uniforms_size()} bytes`,
        `a* = ${a.toFixed(3)} -> r_+ = ${rPlus.toFixed(5)} M | r_ph = ${rPh.toFixed(5)} M | r_ISCO = ${rIsco.toFixed(5)} M | b_crit(a=0) = ${bCrit.toFixed(5)} M`,
      ].join("\n");
    };

    spinInput.addEventListener("input", renderMetrics);
    renderMetrics();
  } catch (err) {
    wasmOut.textContent = `Error cargando bh_web.wasm: ${err.message}`;
  }
}

// Hecho por Favián M. Ramírez E. - 201810309
async function initWebGpu() {
  if (!navigator.gpu) {
    gpuOut.textContent = "navigator.gpu no disponible en este navegador.";
    return;
  }
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) {
      gpuOut.textContent = "No se encontró adaptador WebGPU.";
      return;
    }
    const device = await adapter.requestDevice();
    const wgslResp = await fetch("../assets/shaders/scene.wgsl");
    if (!wgslResp.ok) {
      throw new Error(`No se pudo cargar ../assets/shaders/scene.wgsl (HTTP ${wgslResp.status})`);
    }
    const wgslCode = await wgslResp.text();
    const module = device.createShaderModule({ label: "bh-scene-webgpu", code: wgslCode });
    const info = await module.getCompilationInfo();
    const errors = info.messages.filter((m) => m.type === "error");
    if (errors.length > 0) {
      gpuOut.textContent = `Errores WGSL:\n${errors.map((e) => `L${e.lineNum}: ${e.message}`).join("\n")}`;
    } else {
      gpuOut.textContent = [
        `Adaptador WebGPU: OK`,
        `Shader ../assets/shaders/scene.wgsl (${wgslCode.length} chars): compilado con 0 errores.`,
      ].join("\n");
    }
  } catch (err) {
    gpuOut.textContent = `Error WebGPU: ${err.message}`;
  }
}

initWasm();
initWebGpu();
