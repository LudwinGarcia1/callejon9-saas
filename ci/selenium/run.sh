#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

mkdir -p "${E2E_OUTPUT:-artifacts/selenium}"
E2E_OUTPUT=$(cd "${E2E_OUTPUT:-artifacts/selenium}" && pwd)
export E2E_OUTPUT
export HOST_UID="$(id -u)" HOST_GID="$(id -g)"
run_id=$(printf '%s' "${BUILD_TAG:-local}" | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9_-' '-')
compose=(docker compose -p "cal28-$run_id-$$" -f ci/selenium/compose.yml)

cleanup() {
    local result=$?
    if (( result != 0 )); then
        "${compose[@]}" logs --no-color db backend frontend browser > "$E2E_OUTPUT/services.log" 2>&1 || true
    fi
    "${compose[@]}" down -v --remove-orphans
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

"${compose[@]}" up -d --wait --wait-timeout 240 db backend frontend browser
"${compose[@]}" run --rm --no-deps runner
