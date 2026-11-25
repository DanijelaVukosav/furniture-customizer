#!/usr/bin/env bash
# Verifies that the two architectural boundaries in docs/architecture.md are actually
# ENFORCED, not merely configured.
#
# Why this exists: a lint rule that has stopped matching is indistinguishable from a
# codebase with no violations -- both are green. This script writes deliberate violations,
# asserts eslint rejects each one, and cleans up. If someone refactors eslint.config.mjs
# and breaks a boundary, CI fails here instead of six months later when the configurator
# has grown forty deep imports.
set -uo pipefail
cd "$(dirname "$0")/.."

V1=src/lib/print-transform/__boundary_check__
V2=src/app/__boundary_check__
cleanup() { rm -rf "$V1" "$V2"; }
trap cleanup EXIT

mkdir -p "$V1" "$V2"
cat > "$V1/violation.ts" <<'EOF'
import * as THREE from "three";
export const m = new THREE.Matrix3();
export const w = window.innerWidth;
EOF
cat > "$V2/violation.ts" <<'EOF'
import { CONFIGURATOR_FEATURE } from "@/features/configurator/index";
export const x = CONFIGURATOR_FEATURE;
EOF

out=$(./node_modules/.bin/eslint "$V1" "$V2" 2>&1)
status=$?

fail=0
expect() {
  if grep -q "$1" <<<"$out"; then
    echo "  ok   $2"
  else
    echo "  FAIL $2"
    fail=1
  fi
}

echo "boundary enforcement check:"
if [ "$status" -eq 0 ]; then
  echo "  FAIL eslint exited 0 on deliberate violations -- the boundaries are NOT enforced"
  fail=1
else
  echo "  ok   eslint rejected the violation fixtures (exit $status)"
fi
expect "Boundary 1" "print-transform rejects a 'three' import"
expect "no-restricted-globals" "print-transform rejects a DOM global"
expect "Boundary 2" "configurator rejects a deep import"

if [ "$fail" -ne 0 ]; then
  echo
  echo "eslint output was:"
  echo "$out"
  exit 1
fi
echo "boundaries enforced."
