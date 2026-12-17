#!/usr/bin/env python3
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


def first_dataset(h5, candidates):
    for name in candidates:
        if name in h5:
            return np.asarray(h5[name], dtype=np.float64)
    raise KeyError(f"Ninguno de los datasets {candidates} encontrado en el archivo HDF5")


def encode_single_h5(path, args, h5py):
    with h5py.File(path, "r") as f:
        rho = first_dataset(f, ["rho", "RHO", "prim/rho", "dens"])
        press = first_dataset(f, ["u", "press", "P", "prim/press", "p"])
        omega = f["omega"][:] if "omega" in f else np.zeros_like(rho)
        bmag = f["bmag"][:] if "bmag" in f else np.zeros_like(rho)
        t_geom = float(f.attrs.get("Time", f.attrs.get("t", 0.0)))

    if rho.ndim != 3:
        raise ValueError(f"{path}: esperado tensor 3D [nr, ntheta, nphi], recibido {rho.shape}")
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
        float(args.spin),
        float(args.r_min),
        float(args.r_max),
        float(args.gamma),
        0.0,
        rho_max,
        float(args.temp_scale),
        REGIME_IDEAL_NON_RADIATIVE,
    )
    assert len(header) == 64
    return t_geom, header + rgba.tobytes()


def main():
    parser = argparse.ArgumentParser(description="Convierte snapshots GRMHD HDF5 a .bhvol (1D/4D)")
    parser.add_argument("inputs", nargs="+", help="Uno o más archivos HDF5 (en orden temporal)")
    parser.add_argument("-o", "--output", required=True, help="Archivo binario .bhvol de salida")
    parser.add_argument("--spin", type=float, default=0.9, help="Espín Kerr a* en (-1, 1)")
    parser.add_argument("--r-min", type=float, default=1.5, help="Radio mínimo r_g")
    parser.add_argument("--r-max", type=float, default=36.0, help="Radio máximo r_g")
    parser.add_argument("--gamma", type=float, default=4.0 / 3.0, help="Índice adiabático EOS")
    parser.add_argument("--temp-scale", type=float, default=10000.0, help="Escala T_peak en K")
    parser.add_argument("--dt-geom", type=float, default=10.0, help="Paso Δt [M] entre frames si falta atributo Time")
    args = parser.parse_args()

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
