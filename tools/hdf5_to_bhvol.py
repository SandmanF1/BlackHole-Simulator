#!/usr/bin/env python3
"""Conversor offline reproducible HDF5 (HARM3D / Athena++ / BHAC) -> .bhvol (R7.1).

Uso:
    python3 tools/hdf5_to_bhvol.py input.h5 output.bhvol \\
        --spin 0.9 --r-min 1.5 --r-max 36.0 --gamma 1.3333 --temp-scale 14000

Sin dependencias C en el workspace de Rust: genera exactamente la cabecera binaria
BhVolHeader (64 bytes, #[repr(C)]) + vóxeles float16 RGBA [nr, ntheta, nphi, 4].
"""

import argparse
import struct
import sys
import numpy as np

BHVOL_MAGIC = b"BHVOL001"
BHVOL_VERSION = 1
GRID_SPHERICAL_LOG_BL = 0
FLAG_IDEAL_GRMHD = 1 << 0
FLAG_NON_RADIATIVE = 1 << 1
REGIME_IDEAL_NON_RADIATIVE = 0


def first_dataset(h5, candidates):
    for name in candidates:
        if name in h5:
            return np.asarray(h5[name], dtype=np.float64)
    raise KeyError(f"Ninguno de los datasets {candidates} encontrado en el archivo HDF5")


def main():
    parser = argparse.ArgumentParser(description="Convierte snapshot GRMHD HDF5 a .bhvol")
    parser.add_argument("input_h5", help="Archivo HDF5 de entrada (HARM3D/Athena++/BHAC)")
    parser.add_argument("output_bhvol", help="Archivo binario .bhvol de salida")
    parser.add_argument("--spin", type=float, default=0.9, help="Espín Kerr a* en (-1, 1)")
    parser.add_argument("--r-min", type=float, default=1.5, help="Radio mínimo r_g")
    parser.add_argument("--r-max", type=float, default=36.0, help="Radio máximo r_g")
    parser.add_argument("--gamma", type=float, default=4.0 / 3.0, help="Índice adiabático EOS")
    parser.add_argument("--temp-scale", type=float, default=14000.0, help="Escala T_peak en K")
    args = parser.parse_args()

    try:
        import h5py
    except ImportError:
        print("Error: instala h5py (pip install h5py numpy) para convertir snapshots HDF5.", file=sys.stderr)
        sys.exit(1)

    with h5py.File(args.input_h5, "r") as f:
        rho = first_dataset(f, ["rho", "RHO", "prim/rho", "dens"])
        press = first_dataset(f, ["u", "press", "P", "prim/press", "p"])
        omega = f["omega"][:] if "omega" in f else np.zeros_like(rho)
        bmag = f["bmag"][:] if "bmag" in f else np.zeros_like(rho)

    # Esperado: [nr, ntheta, nphi] -> transponer a [nphi, ntheta, nr] para orden Z,Y,X contiguo
    if rho.ndim != 3:
        raise ValueError(f"Se esperaba tensor 3D [nr, ntheta, nphi], recibido shape={rho.shape}")
    nr, nt, np_dim = rho.shape
    rho_max = float(np.nanmax(rho)) if np.nanmax(rho) > 0 else 1.0
    temp = np.divide(press, np.maximum(rho, 1e-12))
    temp_max = float(np.nanmax(temp)) if np.nanmax(temp) > 0 else 1.0
    b_max = float(np.nanmax(bmag)) if np.nanmax(bmag) > 0 else 1.0

    rgba = np.zeros((np_dim, nt, nr, 4), dtype=np.float16)
    rgba[..., 0] = np.clip(np.transpose(rho / rho_max, (2, 1, 0)), 0.0, 1.0).astype(np.float16)
    rgba[..., 1] = np.clip(np.transpose(temp / temp_max, (2, 1, 0)), 0.0, 1.0).astype(np.float16)
    rgba[..., 2] = np.clip(np.transpose(omega, (2, 1, 0)), -65504.0, 65504.0).astype(np.float16)
    rgba[..., 3] = np.clip(np.transpose(bmag / b_max, (2, 1, 0)), 0.0, 1.0).astype(np.float16)

    header = struct.pack(
        "<8sIIIIIIfffffffI",
        BHVOL_MAGIC,
        BHVOL_VERSION,
        GRID_SPHERICAL_LOG_BL,
        FLAG_IDEAL_GRMHD | FLAG_NON_RADIATIVE,
        nr,
        nt,
        np_dim,
        float(args.spin),
        float(args.r_min),
        float(args.r_max),
        float(args.gamma),
        0.0,  # div_b_max (opcional si el snapshot provee B1,B2,B3)
        rho_max,
        float(args.temp_scale),
        REGIME_IDEAL_NON_RADIATIVE,
    )
    assert len(header) == 64

    with open(args.output_bhvol, "wb") as out:
        out.write(header)
        out.write(rgba.tobytes())
    print(f"Escrito {args.output_bhvol}: dims=({nr},{nt},{np_dim}), {64 + rgba.nbytes} bytes")


if __name__ == "__main__":
    main()
