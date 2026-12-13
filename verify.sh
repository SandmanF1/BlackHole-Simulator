#!/usr/bin/env bash
# Contrato estricto de verificación: tests + oráculo. Exit ≠ 0 ante cualquier fallo.
set -euo pipefail
cd "$(dirname "$0")"
node tests/run.mjs
node tests/oracle.mjs
