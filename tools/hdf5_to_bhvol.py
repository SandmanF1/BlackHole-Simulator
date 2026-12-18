#!/usr/bin/env python3
# BlackHole Simulator — Relativistic black hole and accretion disk simulator
# Copyright (C) 2026 Favián M. Ramírez E. (SandmanF1)
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU General Public License
# along with this program. If not, see <https://www.gnu.org/licenses/>.

"""Conversor offline reproducible HDF5 (HARM3D / Athena++ / BHAC) -> .bhvol (R7.1 / R7.6).

Soporta:
- Snapshot único (BHVOL001):
    python3 tools/hdf5_to_bhvol.py input.h5 output.bhvol --spin 0.9
- Serie temporal 4D (BHVOL002):
    python3 tools/hdf5_to_bhvol.py dump_000.h5 dump_001.h5 ... -o series.bhvol --dt-geom 10.0

Sin dependencias C en el workspace de Rust.
"""

import argparse
import struct
import sys
import numpy as np

BHVOL_MAGIC = b"BHVOL001"
BHVOL_SEQ_MAGIC = b"BHVOL002"
BHVOL_VERSION = 1
GRID_SPHERICAL_LOG_BL = 0
FLAG_IDEAL_GRMHD = 1 << 0
FLAG_NON_RADIATIVE = 1 << 1
REGIME_IDEAL_NON_RADIATIVE = 0


# Hecho por Favián M. Ramírez E. - 201810309
def first_dataset(h5, candidates):
    for name in candidates:
        if name in h5:
            return np.asarray(h5[name], dtype=np.float64)
    raise KeyError(f"Ninguno de los datasets {candidates} encontrado en el archivo HDF5")


def resample_polar_stretched(arr, h_slope, target_nt):
    """Re-muestrea el eje polar θ desde malla estirada MKS θ(x2)=π x2 + 0.5*(1-h)*sin(2π x2)
    hacia una malla uniforme θ ∈ [0, π] de tamaño target_nt."""
    nr, nt, np_dim = arr.shape
    if abs(h_slope - 1.0) < 1e-4 and nt == target_nt:
        return arr
    x2_src = (np.arange(nt, dtype=np.float64) + 0.5) / nt
    theta_src = np.pi * x2_src + 0.5 * (1.0 - h_slope) * np.sin(2.0 * np.pi * x2_src)
    theta_dst = np.pi * (np.arange(target_nt, dtype=np.float64) + 0.5) / target_nt
    out = np.empty((nr, target_nt, np_dim), dtype=np.float64)
    for ir in range(nr):
        for ip in range(np_dim):
            out[ir, :, ip] = np.interp(theta_dst, theta_src, arr[ir, :, ip])
    return out


def pack_bhvol_arrays(rho, temp, omega, bmag, spin, r_min, r_max, gamma, temp_scale, div_b_max=0.0):
    nr, nt, np_dim = rho.shape
    rho_max = float(np.nanmax(rho)) if np.nanmax(rho) > 0 else 1.0
    temp_max = float(np.nanmax(temp)) if np.nanmax(temp) > 0 else 1.0
    b_max = float(np.nanmax(bmag)) if np.nanmax(bmag) > 0 else 1.0

    rgba = np.zeros((np_dim, nt, nr, 4), dtype=np.float16)
    rgba[..., 0] = np.clip(np.transpose(rho / rho_max, (2, 1, 0)), 0.0, 1.0).astype(np.float16)
    rgba[..., 1] = np.clip(np.transpose(temp / temp_max, (2, 1, 0)), 0.0, 1.0).astype(np.float16)
    rgba[..., 2] = np.clip(np.transpose(omega, (2, 1, 0)), -65504.0, 65504.0).astype(np.float16)
    rgba[..., 3] = np.clip(np.transpose(bmag / b_max, (2, 1, 0)), 0.0, 1.0).astype(np.float16)
    # Fronteras en vacío para evitar fugas ClampToEdge
    rgba[:, 0, :, :] = 0
    rgba[:, -1, :, :] = 0
    rgba[:, :, 0, :] = 0
    rgba[:, :, -1, :] = 0

    header = struct.pack(
        "<8sIIIIIIfffffffI",
        BHVOL_MAGIC,
        BHVOL_VERSION,
        GRID_SPHERICAL_LOG_BL,
        FLAG_IDEAL_GRMHD | FLAG_NON_RADIATIVE,
        nr,
        nt,
        np_dim,
        float(spin),
        float(r_min),
        float(r_max),
        float(gamma),
        float(div_b_max),
        rho_max,
        float(temp_scale),
        REGIME_IDEAL_NON_RADIATIVE,
    )
    assert len(header) == 64
    return header + rgba.tobytes()


def generate_mri_fixture(output_path, dims=(128, 96, 64), spin=0.90, h_slope=0.35):
    """Genera un snapshot GRMHD de alta resolución (128x96x64) con malla polar estirada MKS
    re-muestreada y turbulencia MRI magnetizada para validación reproducible sin archivo externo."""
    nr, nt, np_dim = dims
    r_min, r_max = 1.5, 36.0
    r = np.geomspace(r_min, r_max, nr)[:, None, None]
    x2 = (np.arange(nt, dtype=np.float64) + 0.5) / nt
    th = (np.pi * x2 + 0.5 * (1.0 - h_slope) * np.sin(2.0 * np.pi * x2))[None, :, None]
    phi = np.linspace(0.0, 2.0 * np.pi, np_dim, endpoint=False)[None, None, :]

    sin_th = np.sin(th)
    r_cyl = r * sin_th
    z = r * np.cos(th)
    # Envolvente de toro magnetizado acotado (r_in=4.5, r_peak=9.5, r_out~26 M)
    rad_env = np.clip((r - 4.2) / 3.0, 0.0, 1.0) * np.exp(-((r - 9.8) / 6.5) ** 2)
    vert_env = np.exp(-0.5 * (z / np.maximum(0.28 * r_cyl, 0.5)) ** 2)
    # Filamentos espirales MRI multi-modo (m=1,2,3,5)
    phase1 = phi + 3.2 * np.log(np.maximum(r / 4.0, 1.0))
    mri = (
        1.0
        + 0.35 * np.cos(2.0 * phase1)
        + 0.22 * np.sin(3.0 * phase1 + 1.4 * np.cos(th))
        + 0.15 * np.cos(5.0 * phase1 - 2.0 * np.log(r))
    )
    rho = np.maximum(rad_env * vert_env * np.maximum(mri, 0.15), 0.0)
    rho = np.where((r >= 4.0) & (r <= 28.0), rho, 0.0)
    temp = np.where(rho > 1e-4, np.power(np.maximum(6.0 / np.maximum(r, 3.0), 0.1), 0.75) * (0.7 + 0.3 * mri), 0.0)
    omega = np.broadcast_to(1.0 / (np.power(np.maximum(r, 2.0), 1.5) + spin), rho.shape).copy()
    bmag = np.sqrt(np.maximum(rho, 0.0)) * (0.45 + 0.55 * np.abs(np.sin(2.0 * phase1)))

    # Re-muestrear desde malla polar estirada MKS -> uniforme θ
    rho_u = resample_polar_stretched(rho, h_slope, nt)
    temp_u = resample_polar_stretched(temp, h_slope, nt)
    omega_u = resample_polar_stretched(omega, h_slope, nt)
    bmag_u = resample_polar_stretched(bmag, h_slope, nt)
    blob = pack_bhvol_arrays(rho_u, temp_u, omega_u, bmag_u, spin, r_min, r_max, 4.0 / 3.0, 12000.0, 0.0)
    with open(output_path, "wb") as out:
        out.write(blob)
    print(f"Generado fixture MRI {output_path}: {nr}x{nt}x{np_dim} (h_slope={h_slope}), {len(blob)} bytes")


def encode_single_h5(path, args, h5py):
    with h5py.File(path, "r") as f:
        rho = first_dataset(f, ["rho", "RHO", "prim/rho", "dens"])
        press = first_dataset(f, ["u", "press", "P", "prim/press", "p"])
        omega = f["omega"][:] if "omega" in f else np.zeros_like(rho)
        bmag = f["bmag"][:] if "bmag" in f else np.zeros_like(rho)
        t_geom = float(f.attrs.get("Time", f.attrs.get("t", 0.0)))

    if rho.ndim != 3:
        raise ValueError(f"{path}: esperado tensor 3D [nr, ntheta, nphi], recibido {rho.shape}")
    temp = np.divide(press, np.maximum(rho, 1e-12))
    target_nt = args.target_ntheta if args.target_ntheta > 0 else rho.shape[1]
    if abs(args.polar_stretch - 1.0) > 1e-4 or target_nt != rho.shape[1]:
        rho = resample_polar_stretched(rho, args.polar_stretch, target_nt)
        temp = resample_polar_stretched(temp, args.polar_stretch, target_nt)
        omega = resample_polar_stretched(omega, args.polar_stretch, target_nt)
        bmag = resample_polar_stretched(bmag, args.polar_stretch, target_nt)
    blob = pack_bhvol_arrays(
        rho, temp, omega, bmag, args.spin, args.r_min, args.r_max, args.gamma, args.temp_scale, 0.0
    )
    return t_geom, blob


def main():
    parser = argparse.ArgumentParser(description="Convierte snapshots GRMHD HDF5 a .bhvol (1D/4D)")
    parser.add_argument("inputs", nargs="*", help="Uno o más archivos HDF5 (en orden temporal)")
    parser.add_argument("-o", "--output", required=True, help="Archivo binario .bhvol de salida")
    parser.add_argument("--spin", type=float, default=0.9, help="Espín Kerr a* en (-1, 1)")
    parser.add_argument("--r-min", type=float, default=1.5, help="Radio mínimo r_g")
    parser.add_argument("--r-max", type=float, default=36.0, help="Radio máximo r_g")
    parser.add_argument("--gamma", type=float, default=4.0 / 3.0, help="Índice adiabático EOS")
    parser.add_argument("--temp-scale", type=float, default=10000.0, help="Escala T_peak en K")
    parser.add_argument("--dt-geom", type=float, default=10.0, help="Paso Δt [M] entre frames si falta atributo Time")
    parser.add_argument("--polar-stretch", type=float, default=1.0, help="Parámetro h_slope MKS (<1 concentra θ en el ecuador)")
    parser.add_argument("--target-ntheta", type=int, default=0, help="Resolución θ objetivo tras re-muestreo (0 = conservar)")
    parser.add_argument("--generate-mri-fixture", action="store_true", help="Genera snapshot 128x96x64 MRI con malla polar estirada")
    args = parser.parse_args()

    if args.generate_mri_fixture:
        generate_mri_fixture(args.output, dims=(128, 96, 64), spin=args.spin, h_slope=0.35)
        return
    if not args.inputs:
        parser.error("Se requiere al menos un archivo HDF5 de entrada (o --generate-mri-fixture)")

    try:
        import h5py
    except ImportError:
        print("Error: instala h5py (pip install h5py numpy).", file=sys.stderr)
        sys.exit(1)

    encoded = [encode_single_h5(p, args, h5py) for p in args.inputs]
    if len(encoded) == 1:
        with open(args.output, "wb") as out:
            out.write(encoded[0][1])
        print(f"Escrito BHVOL001 {args.output} ({len(encoded[0][1])} bytes)")
        return

    times = [t if i == 0 or t > encoded[0][0] else encoded[0][0] + i * args.dt_geom for i, (t, _) in enumerate(encoded)]
    dt_geom = (times[1] - times[0]) if len(times) >= 2 and times[1] > times[0] else args.dt_geom
    seq_hdr = struct.pack("<8sIIffII", BHVOL_SEQ_MAGIC, 1, len(encoded), float(dt_geom), float(times[0]), 0, 0)
    assert len(seq_hdr) == 32
    with open(args.output, "wb") as out:
        out.write(seq_hdr)
        for t, buf in zip(times, [b for _, b in encoded]):
            out.write(struct.pack("<fI", float(t), len(buf)))
        for _, buf in encoded:
            out.write(buf)
    print(f"Escrito BHVOL002 {args.output}: {len(encoded)} frames, dt={dt_geom:.2f} M")


if __name__ == "__main__":
    main()
