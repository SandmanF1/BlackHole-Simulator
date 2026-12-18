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

"""Conversor offline reproducible de catálogos estelares reales (HYG v3 / Gaia DR3 CSV)
al formato binario indexado en cubemap BHCAT001 (.bhcat) para BlackHole Simulator (hito R14.1).

Ejemplos:
  # Desde catálogo HYG v3 (columnas: ra [horas], dec [grados], mag, ci):
  python3 tools/build_star_catalog.py hygdata_v3.csv -o assets/catalog/stars_hyg.bhcat --max-mag 10.5

  # Desde exportación CSV de Gaia DR3 (columnas: ra [grados], dec [grados], phot_g_mean_mag, bp_rp / teff_gspphot):
  python3 tools/build_star_catalog.py gaia_dr3.csv -o assets/catalog/stars_gaia.bhcat --ra-degrees --max-mag 11.0

  # Generar fixture reproducible de validación sin CSV externo:
  python3 tools/build_star_catalog.py --generate-demo -o /tmp/stars_demo.bhcat
"""

import argparse
import csv
import math
import os
import struct
import sys

BHCAT_MAGIC = b"BHCAT001"
BHCAT_FLAG_REAL_CATALOG = 1 << 0
BHCAT_FLAG_BUILTIN_FALLBACK = 1 << 1
BHCAT_REF_MAG = 2.0


def bv_to_temp_kelvin(bv: float) -> float:
    bv_c = max(-0.4, min(2.5, bv))
    t = 4600.0 * (1.0 / (0.92 * bv_c + 1.7) + 1.0 / (0.92 * bv_c + 0.62))
    return max(1800.0, min(45000.0, t))


def dir_to_cell_index(dx: float, dy: float, dz: float, grid_res: int) -> int:
    ax, ay, az = abs(dx), abs(dy), abs(dz)
    if ax >= ay and ax >= az:
        if dx >= 0.0:
            face, sc, tc, ma = 0, -dz, -dy, ax
        else:
            face, sc, tc, ma = 1, dz, -dy, ax
    elif ay >= ax and ay >= az:
        if dy >= 0.0:
            face, sc, tc, ma = 2, dx, dz, ay
        else:
            face, sc, tc, ma = 3, dx, -dz, ay
    else:
        if dz >= 0.0:
            face, sc, tc, ma = 4, dx, -dy, az
        else:
            face, sc, tc, ma = 5, -dx, -dy, az
    inv = 0.5 / max(ma, 1e-8)
    u = max(0.0, min(1.0, sc * inv + 0.5))
    v = max(0.0, min(1.0, tc * inv + 0.5))
    ix = min(int(math.floor(u * grid_res)), grid_res - 1)
    iy = min(int(math.floor(v * grid_res)), grid_res - 1)
    return (face * grid_res + iy) * grid_res + ix


def write_bhcat(stars, grid_res: int, flags: int, output_path: str):
    n_cells = 6 * grid_res * grid_res
    buckets = [[] for _ in range(n_cells)]
    min_mag = float("inf")
    max_mag = float("-inf")

    for dx, dy, dz, mag, temp_k, flux, bv in stars:
        length = math.sqrt(dx * dx + dy * dy + dz * dz)
        if not math.isfinite(length) or length < 1e-6 or not math.isfinite(mag):
            continue
        nx, ny, nz = dx / length, dy / length, dz / length
        min_mag = min(min_mag, mag)
        max_mag = max(max_mag, mag)
        idx = dir_to_cell_index(nx, ny, nz, grid_res)
        buckets[idx].append((nx, ny, nz, mag, temp_k, flux, bv))

    cells = []
    ordered = []
    for b in buckets:
        b.sort(key=lambda s: s[3])
        cells.append((len(ordered), len(b)))
        ordered.extend(b)

    if not ordered:
        min_mag, max_mag = 0.0, 0.0

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    header = struct.pack(
        "<8sIIffII",
        BHCAT_MAGIC,
        len(ordered),
        grid_res,
        float(min_mag),
        float(max_mag),
        flags,
        0,
    )
    assert len(header) == 32

    with open(output_path, "wb") as out:
        out.write(header)
        for off, cnt in cells:
            out.write(struct.pack("<II", off, cnt))
        for nx, ny, nz, mag, temp_k, flux, bv in ordered:
            out.write(struct.pack("<8f", nx, ny, nz, mag, temp_k, flux, bv, 0.0))

    size_kb = os.path.getsize(output_path) / 1024.0
    print(
        f"Escrito BHCAT001 {output_path}: {len(ordered)} estrellas, cubemap 6x{grid_res}x{grid_res}, "
        f"mag [{min_mag:.2f}, {max_mag:.2f}], {size_kb:.1f} KiB"
    )


# Hecho por Favián M. Ramírez E. - 201810309
def parse_csv_catalog(csv_path: str, max_mag: float, ra_degrees: bool):
    stars = []
    with open(csv_path, "r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            ra_str = row.get("ra") or row.get("RA") or ""
            dec_str = row.get("dec") or row.get("DEC") or ""
            mag_str = row.get("mag") or row.get("phot_g_mean_mag") or row.get("Vmag") or ""
            if not ra_str or not dec_str or not mag_str:
                continue
            try:
                ra_val = float(ra_str)
                dec_deg = float(dec_str)
                mag = float(mag_str)
            except ValueError:
                continue
            if mag > max_mag or not (math.isfinite(ra_val) and math.isfinite(dec_deg) and math.isfinite(mag)):
                continue
            # Excluir el Sol (mag ~ -26.7 en HYG v3)
            if mag < -5.0:
                continue

            ra_rad = math.radians(ra_val) if ra_degrees else ra_val * (math.tau / 24.0)
            dec_rad = math.radians(dec_deg)
            cd = math.cos(dec_rad)
            dx, dy, dz = cd * math.cos(ra_rad), cd * math.sin(ra_rad), math.sin(dec_rad)

            bv_str = row.get("ci") or row.get("B-V") or row.get("bp_rp") or ""
            teff_str = row.get("teff_gspphot") or row.get("teff") or ""
            try:
                bv = float(bv_str) if bv_str else 0.65
            except ValueError:
                bv = 0.65
            try:
                temp_k = float(teff_str) if teff_str else bv_to_temp_kelvin(bv)
            except ValueError:
                temp_k = bv_to_temp_kelvin(bv)
            temp_k = max(1800.0, min(45000.0, temp_k))
            flux = 10.0 ** (-0.4 * (mag - BHCAT_REF_MAG))
            stars.append((dx, dy, dz, mag, temp_k, flux, bv))
    return stars


def main():
    parser = argparse.ArgumentParser(description="Convierte catálogo estelar HYG v3 / Gaia DR3 CSV a BHCAT001 (.bhcat)")
    parser.add_argument("input_csv", nargs="?", help="Archivo CSV de entrada (HYG v3 o Gaia DR3)")
    parser.add_argument("-o", "--output", required=True, help="Archivo binario .bhcat de salida")
    parser.add_argument("--grid-res", type=int, default=64, help="Resolución por cara del cubemap (default 64)")
    parser.add_argument("--max-mag", type=float, default=10.5, help="Magnitud aparente límite superior (default 10.5)")
    parser.add_argument("--ra-degrees", action="store_true", help="Interpretar RA en grados (Gaia DR3) en vez de horas (HYG v3)")
    parser.add_argument("--generate-demo", action="store_true", help="Genera archivo .bhcat de validación reproducible")
    args = parser.parse_args()

    if args.generate_demo:
        demo_anchors = [
            (6.7525, -16.7161, -1.46, 0.00),
            (6.3992, -52.6957, -0.74, 0.15),
            (18.6156, 38.7837, 0.03, 0.00),
            (5.9195, 7.4071, 0.50, 1.85),
            (5.2423, -8.2016, 0.13, -0.03),
            (19.8464, 8.8683, 0.76, 0.22),
        ]
        stars = []
        for ra_h, dec_d, mag, bv in demo_anchors:
            ra_r = ra_h * (math.tau / 24.0)
            dec_r = math.radians(dec_d)
            cd = math.cos(dec_r)
            stars.append((cd * math.cos(ra_r), cd * math.sin(ra_r), math.sin(dec_r), mag, bv_to_temp_kelvin(bv), 10.0 ** (-0.4 * (mag - BHCAT_REF_MAG)), bv))
        write_bhcat(stars, args.grid_res, BHCAT_FLAG_BUILTIN_FALLBACK, args.output)
        return

    if not args.input_csv:
        parser.error("Se requiere un archivo CSV de entrada (o --generate-demo)")

    stars = parse_csv_catalog(args.input_csv, args.max_mag, args.ra_degrees)
    write_bhcat(stars, args.grid_res, BHCAT_FLAG_REAL_CATALOG, args.output)


if __name__ == "__main__":
    main()
